import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { isActiveAccount } from '../auth/policies.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { revisionReferenceSchema } from '../households/schemas.js';
import { AppError } from '../shared/errors.js';
import { databaseIdSchema, paginationSchema, vndAmountSchema } from '../shared/validation.js';

import { inventoryInput, inventoryUpdate, isProductQuantity, pickupPlaceId, productPurchaseState,
  productPrice, productUnit, stockView, updateStock } from './product-inventory.js';

export const productInventoryUpdate=inventoryUpdate;
const text = max => z.string().trim().min(1).max(max);
const fields = z.strictObject({
  categoryId: databaseIdSchema.optional(),
  referencePriceVnd: vndAmountSchema.optional(),
  priceUnit: text(60).optional(),
  availability: z.enum(['IN_STOCK','ASK','SEASONAL','OUT_OF_STOCK']).optional(),
  pricingMode: z.enum(['FIXED','REFERENCE','CONTACT']).optional(),
  fixedPriceVnd: vndAmountSchema.refine(price=>price>0).optional(),
  saleUnit: productUnit.optional(),
  pickupPlaceId: pickupPlaceId.optional(),
  pickup: text(300).optional(),
});
export const productProfile = z.strictObject({
  title:text(200).min(3), body:text(20000).min(20), details:fields.default({}), inventory:inventoryInput.extend({expectedPhysicalMinor:inventoryInput.shape.physicalMinor.optional()}).optional(),
}).refine(({details,inventory})=>{
  if(details.pricingMode==='FIXED'){
    return Boolean(details.fixedPriceVnd&&details.saleUnit&&!details.referencePriceVnd&&!details.pickup&&
      (!inventory||(inventory.unit===details.saleUnit&&isProductQuantity(inventory.unit,inventory.physicalMinor))));
  }
  return !details.fixedPriceVnd&&!details.saleUnit&&!inventory&&
    (details.pricingMode!=='REFERENCE'||Boolean(details.referencePriceVnd&&details.priceUnit))&&
    (details.pricingMode!=='CONTACT'||details.referencePriceVnd===undefined);
});
export const productSave = productProfile.safeExtend(revisionReferenceSchema.shape);
export const productQuery = paginationSchema.extend({householdId: databaseIdSchema.optional()});
export const publicProductQuery = productQuery.extend({q: text(100).optional()});
export const productReviewQuery = productQuery.extend({status: z.enum(['PENDING', 'APPROVED', 'REJECTED']).default('PENDING')});
const state = z.strictObject({
  supplyStatus: z.enum(['AVAILABLE', 'COMING_SOON', 'OUT_OF_SEASON', 'DISCONTINUED']),
  visibility: z.enum(['VISIBLE', 'HIDDEN']),
});
export const productStatus = state.extend({expectedState: state, reason: text(2000)});

const iso = time => time?.toISOString() ?? null;
const revisionOf = row => row ? {
  revisionId: String(row.id), version: row.version, title: row.title, body: row.body,
  details: typeof row.details === 'string' ? JSON.parse(row.details) : row.details,
  status: row.status, submittedAt: iso(row.submitted_at), reviewedAt: iso(row.reviewed_at),
  reviewNote: row.review_note, createdAt: iso(row.created_at),
} : null;
const productOf = row => ({
  id: String(row.id), householdId: String(row.household_id), code: row.code,
  supplyStatus: row.supply_status, visibility: row.visibility, archivedAt: iso(row.archived_at),
  publishedRevisionId: row.published_revision_id ? String(row.published_revision_id) : null,
});
async function publicView(tx,row){
  const {pickup,...purchase}=await productPurchaseState(tx,row);
  return {...publicProductOf(row),...purchase,pickupInfo:pickup};
}
const page = (items, total, {page, pageSize}) => ({items, total, page, pageSize});
const publicProductOf = row => ({
  ...productOf(row), title: row.title, body: row.body,
  referencePriceVnd: row.reference_price_vnd == null ? null : Number(row.reference_price_vnd),
  availability: row.availability ?? null, pickup: row.pickup ?? null,
  categoryName: row.category_name ?? null, contactPhone: row.contact_phone ?? null,
  priceUnit: row.price_unit, publishedAt: iso(row.reviewed_at),
  householdTitle: row.household_title, locality: row.locality,
});

export function createProductService(repository, context) {
  async function owner(tx, auth) {
    const {actor} = await lockCurrentActor(tx, auth, ['HOUSEHOLD']);
    const found = await tx.ownedHousehold(actor.id);
    const household = found && await tx.household(found.id, true);
    if (!household || String(household.owner_user_id) !== actor.id) throw new AppError('FORBIDDEN');
    return {actor, household};
  }
  function writable({household, root}) {
    if (household.approval_status !== 'APPROVED' || household.archived_at) throw new AppError('HOUSEHOLD_NOT_APPROVED');
    if (root?.archived_at) throw new AppError('INVALID_STATE');
  }
  async function checkCategory(tx, details) {
    if (!details.categoryId) return;
    const row = await tx.category(details.categoryId, true);
    if (row?.kind !== 'PRODUCT' || !row.is_active) throw new AppError('INVALID_REQUEST');
  }
  async function view(tx, row, revision) {
    return {
      product: productOf(row),
      inventory: await stockView(tx,row.id,true),
      profile: revisionOf(revision ?? await tx.contentRevision('products', row.id)),
      publishedProfile: row.published_revision_id ? revisionOf(await tx.contentRevision('products', row.id, row.published_revision_id)) : null,
    };
  }
  function match(revision, expected) {
    if (!revision || String(revision.id) !== expected.revisionId || revision.version !== expected.version) throw new AppError('STALE_VERSION');
  }
  const record = (tx, state, action, requestId, reason, revision) => tx.event({
    householdId: state.household.id, actor: state.actor, action, requestId, reason,
    entityType: revision ? 'CONTENT_REVISION' : 'PRODUCT', entityId: revision?.id ?? state.root.id,
    review: action === 'PRODUCT_REVIEWED',
  });
  return {
    list: (auth, query) => repository.transaction(async tx => {
      const {household} = await owner(tx, auth);
      const {rows, total} = await tx.productsPage('owned', query, household.id);
      const items = [];
      for (const row of rows) items.push({...await view(tx, row),coverUrl:row.cover_key?`/media/${row.cover_key}`:null});
      return page(items, total, query);
    }),
    detail: (auth, id) => repository.transaction(async tx => view(tx, (await context(tx, auth, 'products', id)).root)),
    create: (auth, input, requestId) => repository.transaction(async tx => {
      const state = await owner(tx, auth);
      writable(state);
      await checkCategory(tx, input.details);
      const root = await tx.createProduct(state.household.id, `PD-${randomBytes(12).toString('hex').toUpperCase()}`);
      const revision = await tx.productRevision(root.id, 1, input, state.actor.id);
      if(input.inventory)await updateStock(tx,root,input.inventory);
      await record(tx, {...state, root}, 'PRODUCT_CREATED', requestId);
      return view(tx, root, revision);
    }),
    save: (auth, id, input, requestId) => repository.transaction(async tx => {
      const state = await context(tx, auth, 'products', id);
      writable(state);
      const previous = await tx.contentRevision('products', id);
      match(previous, input);
      if (previous.status === 'PENDING' || previous.version === 4294967295) throw new AppError('INVALID_STATE');
      await checkCategory(tx, input.details);
      const revision = await tx.productRevision(id, previous.version + 1, input, state.actor.id);
      await tx.copyRevisionImages(previous.id, revision.id);
      if(input.inventory)await updateStock(tx,state.root,input.inventory);
      await record(tx, state, 'PRODUCT_PROFILE_SAVED', requestId);
      return view(tx, state.root, revision);
    }),
    submit: (auth, id, input, requestId) => repository.transaction(async tx => {
      const state = await context(tx, auth, 'products', id);
      writable(state);
      const revision = await tx.contentRevision('products', id);
      match(revision, input);
      if(revision.status==='APPROVED'&&String(state.root.published_revision_id)===String(revision.id))return view(tx,state.root,revision);
      if (!['DRAFT','PENDING'].includes(revision.status)) throw new AppError('INVALID_STATE');
      await checkCategory(tx, revisionOf(revision).details);
      if(revision.status==='DRAFT')await tx.submit(revision.id);
      await tx.review(revision.id,state.actor.id,'APPROVED','Chủ hộ tự công khai sản phẩm');
      state.root=await tx.publishProduct(id,revision.id,revisionOf(revision).details);
      await record(tx, state, 'PRODUCT_OWNER_PUBLISHED', requestId, null, revision);
      return view(tx, state.root);
    }),
    inventory: (auth, id, input, requestId) => repository.transaction(async tx => {
      const state=await context(tx,auth,'products',id);
      writable(state);
      const published=state.root.published_revision_id;
      const profile=revisionOf(await tx.contentRevision('products',id,published??undefined));
      const price=productPrice(profile?.details??{});
      if(price.pricingMode!=='FIXED'||price.saleUnit!==input.unit)throw new AppError('INVALID_STATE');
      await updateStock(tx,state.root,input);
      await record(tx,state,'PRODUCT_STOCK_UPDATED',requestId);
      tx.productAvailabilityChanged(state.household.owner_user_id);
      return view(tx,state.root);
    }),
    status: (auth, id, input, requestId) => repository.transaction(async tx => {
      const state = await context(tx, auth, 'products', id);
      writable(state);
      if (state.root.supply_status !== input.expectedState.supplyStatus ||
          state.root.visibility !== input.expectedState.visibility) throw new AppError('STALE_VERSION');
      if(input.visibility==='VISIBLE')await tx.assertContentCanShow('PRODUCT',id);
      await tx.setProductStatus(id, input);
      await record(tx, state, 'PRODUCT_STATUS_CHANGED', requestId, input.reason);
      return view(tx, await tx.contentRoot('products', id, state.household.id));
    }),
    history: (auth, id, query) => repository.transaction(async tx => {
      await context(tx, auth, 'products', id);
      const {rows, total} = await tx.productHistory(id, query);
      return page(rows.map(revisionOf), total, query);
    }),
    submissions: (auth, query) => repository.transaction(async tx => {
      await readCurrentActor(tx, auth, ['ADMIN']);
      const {rows, total} = await tx.productsPage('review', query);
      return page(rows.map(row => ({
        revisionId: String(row.id), productId: String(row.product_id), householdId: String(row.household_id),
        version: row.version, title: row.title, status: row.status, submittedAt: iso(row.submitted_at), reviewedAt: iso(row.reviewed_at),
      })), total, query);
    }),
    async review(auth, revisionId, input, requestId) {
      if (auth.user.role !== 'ADMIN') throw new AppError('FORBIDDEN');
      const target = await repository.read(tx => tx.productReviewTarget(revisionId));
      if (!target) throw new AppError('NOT_FOUND');
      return repository.transaction(async tx => {
        const {actor, users} = await lockCurrentActor(tx, auth, ['ADMIN'], [String(target.owner_user_id)]);
        const household = await tx.household(target.household_id, true);
        const root = await tx.contentRoot('products', target.id, target.household_id);
        if (!household || !root || String(household.owner_user_id) !== String(target.owner_user_id)) throw new AppError('NOT_FOUND');
        if (!input) return view(tx, root, await tx.contentRevision('products', root.id, revisionId));
        writable({household, root});
        const latest = await tx.contentRevision('products', root.id);
        match(latest, {revisionId, version: input.version});
        if(latest.status==='APPROVED'&&input.decision==='APPROVED'&&String(latest.reviewed_by)===String(target.owner_user_id)&&String(root.published_revision_id)===String(latest.id))return view(tx,root,latest);
        if (latest.status !== 'PENDING') throw new AppError('INVALID_STATE');
        const reason = input.reason ?? 'Sản phẩm đáp ứng yêu cầu công khai';
        let updated = root;
        if (input.decision === 'APPROVED') {
          const owner = users.get(String(target.owner_user_id));
          if (!isActiveAccount(owner) || owner.role !== 'HOUSEHOLD') throw new AppError('INVALID_STATE');
          await checkCategory(tx, revisionOf(latest).details);
        }
        await tx.review(latest.id, actor.id, input.decision, reason);
        if (input.decision === 'APPROVED') updated = await tx.publishProduct(root.id, latest.id, revisionOf(latest).details);
        await record(tx, {actor, household, root}, 'PRODUCT_REVIEWED', requestId, reason, latest);
        tx.productReviewed(household.owner_user_id);
        return view(tx, updated);
      });
    },
    publicList: query => repository.read(async tx => {
      const {rows, total} = await tx.productsPage('public', query);
      return page(await Promise.all(rows.map(row=>publicView(tx,row))), total, query);
    }),
    publicDetail: id => repository.read(async tx => {
      const {rows: [row]} = await tx.productsPage('public', {id, page: 1, pageSize: 1});
      if (!row) throw new AppError('NOT_FOUND');
      return {product: await publicView(tx,row)};
    }),
  };
}
