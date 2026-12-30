import { createHash } from 'node:crypto';
import { AppError } from '../shared/errors.js';
import { assertRoles } from '../auth/policies.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { databaseIdSchema } from '../shared/validation.js';
import { archiveSchema, imageReferenceSchema, imageOrderSchema } from './schemas.js';
import { contentKinds } from './repository.js';
import { MAX_IMAGES, AVATAR_POSITION, galleryRows, imageOf, mediaToken } from './images.js';
import { normalizeImage, validObjectKey } from './storage.js';
import { productPrice, stockView } from './product-inventory.js';
import { createProductService } from './products.js';
import { moderationAction,moderationTypes } from './moderation.js';
import { digest,json } from '../services/models.js';

const parse = (schema, input) => { const result = schema.safeParse(input); if (!result.success) throw new AppError('INVALID_REQUEST'); return result.data; };
const match = (revision, input) => {
  if (!revision || String(revision.id) !== input.revisionId || revision.version !== input.version) throw new AppError('STALE_VERSION');
};
const requestId = value => { if (typeof value !== 'string' || !value || value.length > 100) throw new AppError('INVALID_REQUEST'); };
const presentation = rows => {
  const avatar = rows.find(row => row.sort_order === AVATAR_POSITION);
  return {images:galleryRows(rows).map(imageOf), ...(avatar ? {avatar:imageOf(avatar)} : {})};
};
function moderationView(kind,row,event){
  const hidden=json(event?.after_data)?.hidden===true;
  const state={kind,id:String(row.id),householdId:String(row.household_id),visibility:row.visibility,
    publishedRevisionId:row.published_revision_id?String(row.published_revision_id):null,
    archivedAt:row.archived_at?.toISOString()??null,hiddenByAdmin:hidden,reason:event?.reason??null};
  return {...state,token:digest({...state,eventId:event?.id?String(event.id):null})};
}

export function createContentService({ repository, storage }) {
  async function context(tx, auth, kind, resourceId) {
    if (!Object.hasOwn(contentKinds, kind)) throw new AppError('INVALID_REQUEST');
    const { actor } = await lockCurrentActor(tx, auth, [kind === 'households' ? 'CUSTOMER' : 'HOUSEHOLD']);
    const found = await tx.ownedHousehold(actor.id);
    if (!found) throw new AppError('NOT_FOUND');
    const household = await tx.household(found.id, true);
    if (!household || String(household.owner_user_id) !== actor.id) throw new AppError('FORBIDDEN');
    const rootId = kind === 'households' ? String(household.id) : parse(databaseIdSchema, resourceId);
    const root = await tx.contentRoot(kind, rootId, household.id);
    if (!root) throw new AppError('FORBIDDEN');
    return { actor, household, root };
  }
  async function snapshot(tx, revision) {
    const rows = await tx.revisionImages(revision.id);
    return { revisionId: String(revision.id), version: revision.version, status: revision.status, ...presentation(rows), mediaToken: mediaToken(rows) };
  }
  async function editable(tx, auth, kind, resourceId, input, locked) {
    const state = locked ?? await context(tx, auth, kind, resourceId);
    if (state.household.archived_at || state.root.archived_at || state.root.supply_status === 'RETIRED') throw new AppError('INVALID_STATE');
    if (kind !== 'households' && state.household.approval_status !== 'APPROVED') throw new AppError('HOUSEHOLD_NOT_APPROVED');
    const revision = await tx.contentRevision(kind, state.root.id);
    match(revision, input);
    if (revision.status !== 'DRAFT') throw new AppError('INVALID_STATE');
    const rows = await tx.revisionImages(revision.id);
    if (mediaToken(rows) !== input.expectedToken) throw new AppError('STALE_VERSION');
    return { ...state, revision, rows };
  }
  async function event(tx, state, action, correlation, before, after, reason = null) {
    await tx.event({ householdId: state.household.id, actor: state.actor, entityType: state.revision ? 'CONTENT_REVISION' : contentKinds[state.kind].type,
      entityId: state.revision?.id ?? state.root.id, action, requestId: correlation, before, after, reason });
  }
  return {
    products: createProductService(repository, context),
    async moderationList(auth,kind,input){
      assertRoles(auth,['ADMIN']);
      return repository.transaction(async tx=>{
        await readCurrentActor(tx,auth,['ADMIN']);
        const {rows,total}=await tx.moderationPage(kind,input);
        const items=await Promise.all(rows.map(async row=>({...moderationView(kind,row,{id:row.moderation_id,after_data:row.after_data,reason:row.reason}),
          revisionId:String(row.revision_id),title:row.title,body:row.body,householdTitle:row.household_title,profileStatus:row.status,
          ...(kind==='products'?{sale:{...productPrice(json(row.details)??{}),
            unitLabel:json(row.details)?.priceUnit??null,availability:json(row.details)?.availability??null,
            referencePriceVnd:json(row.details)?.referencePriceVnd??null,
            supplyStatus:row.supply_status,availableMinor:(await stockView(tx,row.id))?.availableMinor??0}}:{})})));
        return {items,total,page:input.page,pageSize:input.pageSize};
      });
    },
    async moderate(auth,kind,id,input,correlation){
      assertRoles(auth,['ADMIN']);requestId(correlation);
      const target=await repository.read(tx=>tx.moderationTarget(kind,id));
      if(!target)throw new AppError('NOT_FOUND');
      return repository.transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN'],[String(target.owner_user_id)]);
        await tx.household(target.household_id,true);
        const root=await tx.moderationTarget(kind,id,true);
        if(!root||String(root.owner_user_id)!==String(target.owner_user_id))throw new AppError('STALE_VERSION');
        const entityType=moderationTypes[kind],previous=await tx.contentModeration(entityType,id),current=moderationView(kind,root,previous);
        if(current.token!==input.expectedToken)throw new AppError('STALE_VERSION');
        if(current.hiddenByAdmin===input.hidden)return {content:current,changed:false};
        const previousVisibility=input.hidden?root.visibility:json(previous?.after_data)?.previousVisibility;
        const visibility=input.hidden?'HIDDEN':previousVisibility==='VISIBLE'?'VISIBLE':'HIDDEN';
        await tx.setModeratedVisibility(kind,id,visibility);
        await tx.event({householdId:root.household_id,actor,entityType,entityId:id,action:moderationAction,requestId:correlation,reason:input.reason,
          before:{visibility:root.visibility,hidden:current.hiddenByAdmin},after:{visibility,hidden:input.hidden,previousVisibility}});
        await tx.notifyModeration(root.owner_user_id,kind,id,input.hidden,input.reason,correlation);
        return {content:moderationView(kind,await tx.moderationTarget(kind,id),await tx.contentModeration(entityType,id)),changed:true};
      });
    },
    async adminImages(auth, revisionId) {
      parse(databaseIdSchema, revisionId);
      return repository.transaction(async tx => {
        await lockCurrentActor(tx, auth, ['ADMIN']);
        const revision = await tx.adminRevision(revisionId);
        if (!revision) throw new AppError('NOT_FOUND');
        return snapshot(tx, revision);
      });
    },
    async list(auth, kind, resourceId, revisionId) {
      if (revisionId !== undefined) parse(databaseIdSchema, revisionId);
      return repository.transaction(async tx => {
        const { root } = await context(tx, auth, kind, resourceId);
        const revision = await tx.contentRevision(kind, root.id, revisionId);
        if (!revision) throw new AppError('NOT_FOUND');
        return snapshot(tx, revision);
      });
    },
    async publicImages(kind, resourceId) {
      parse(databaseIdSchema, resourceId);
      return repository.read(async tx => {
        const root = await tx.publicContent(kind, resourceId);
        if (!root) throw new AppError('NOT_FOUND');
        return presentation(await tx.revisionImages(root.published_revision_id));
      });
    },
    async upload(auth, kind, resourceId, input, bytes, correlation) {
      input = parse(imageReferenceSchema, input); requestId(correlation);
      await repository.transaction(async tx => {
        const state = await editable(tx, auth, kind, resourceId, input);
        if (galleryRows(state.rows).length >= MAX_IMAGES) throw new AppError('IMAGE_LIMIT');
      });
      const normalized = await normalizeImage(bytes);
      const file = await storage.put(normalized);
      try {
        return await repository.transaction(async tx => {
          const state = await editable(tx, auth, kind, resourceId, input);
          const count = galleryRows(state.rows).length;
          if (count >= MAX_IMAGES) throw new AppError('IMAGE_LIMIT');
          await tx.addImage(state.revision.id, state.actor.id, file, count, !count);
          await event(tx, state, 'IMAGE_UPLOADED', correlation, null, { objectKey: file.key, revisionId: String(state.revision.id) });
          return snapshot(tx, state.revision);
        });
      } catch (error) {
        try { await storage.remove(file); } catch { /* preserve transaction error */ }
        throw error;
      }
    },
    async uploadBatch(auth, kind, resourceId, input, bytes, correlation) {
      requestId(correlation);
      const {sizes,cover,avatar,batchKey} = input;
      if ((avatar && kind !== 'households') || !Buffer.isBuffer(bytes) ||
          sizes.reduce((sum,size) => sum + size, 0) !== bytes.length) throw new AppError('INVALID_REQUEST');
      const galleryCount = sizes.length - Number(Boolean(avatar));
      const check = state => {
        const count = galleryRows(state.rows).length;
        if (count + galleryCount > MAX_IMAGES) throw new AppError('IMAGE_LIMIT');
        return count;
      };
      const action = 'CONTENT_IMAGE_BATCH';
      const hash = batchKey ? createHash('sha256').update(JSON.stringify([kind,resourceId,input.revisionId,sizes,cover,avatar])).update(bytes).digest('hex') : null;
      const replay = async (tx, state) => {
        if (!batchKey) return null;
        const saved = await tx.idempotency(state.actor.id,action,batchKey);
        if (!saved) return null;
        if (saved.request_hash.toLowerCase() !== hash) throw new AppError('IDEMPOTENCY_CONFLICT');
        const revision = await tx.contentRevision(kind,state.root.id);
        match(revision,input);
        return snapshot(tx,revision);
      };
      const already = await repository.transaction(async tx => {
        const locked = await context(tx,auth,kind,resourceId);
        const prior = await replay(tx,locked);
        if (prior) return prior;
        check(await editable(tx,auth,kind,resourceId,input,locked));
        return null;
      });
      if (already) return already;
      const stored = [];
      try {
        let offset = 0;
        for (const size of sizes) {
          const normalized = await normalizeImage(bytes.subarray(offset, offset + size));
          stored.push(await storage.put(normalized));
          offset += size;
        }
        const result = await repository.transaction(async tx => {
          const locked = await context(tx,auth,kind,resourceId);
          const prior = await replay(tx,locked);
          if (prior) return {data:prior,replayed:true};
          const state = await editable(tx, auth, kind, resourceId, input,locked);
          const count = check(state);
          const avatarFile = avatar ? stored[0] : null;
          const previousAvatar = state.rows.find(row => row.sort_order === AVATAR_POSITION);
          if (avatarFile && previousAvatar) await tx.removeImage(state.revision.id, previousAvatar.id);
          if (cover && count) await tx.clearCover(state.revision.id);
          const gallery = avatar ? stored.slice(1) : stored;
          await tx.addImages(state.revision.id, state.actor.id, [
            ...(avatarFile ? [{file:avatarFile,position:AVATAR_POSITION,cover:false}] : []),
            ...gallery.map((file,index) => ({file,position:count+index,cover:cover ? index + 1 === cover : !count && index === 0})),
          ]);
          await event(tx, state, 'IMAGE_BATCH_UPLOADED', correlation, null, {count:stored.length, revisionId:String(state.revision.id)});
          const data = await snapshot(tx,state.revision);
          if (batchKey) await tx.saveIdempotency(state.actor.id,action,batchKey,hash,{revisionId:input.revisionId},new Date(),201);
          return {data,replayed:false};
        });
        if (result.replayed) await Promise.allSettled(stored.map(file => storage.remove(file)));
        return result.data;
      } catch (error) {
        await Promise.allSettled(stored.map(file => storage.remove(file)));
        throw error;
      }
    },
    async order(auth, kind, resourceId, input, correlation) {
      input = parse(imageOrderSchema, input); requestId(correlation);
      return repository.transaction(async tx => {
        const state = await editable(tx, auth, kind, resourceId, input);
        const gallery = galleryRows(state.rows);
        if (input.imageIds.length !== gallery.length || input.imageIds.some(id => !gallery.some(row => String(row.id) === id))) throw new AppError('INVALID_REQUEST');
        await tx.arrangeImages(state.revision.id, input.imageIds, input.coverImageId);
        await event(tx, state, 'IMAGES_REORDERED', correlation, { imageIds: gallery.map(row => String(row.id)) }, { imageIds: input.imageIds, coverImageId: input.coverImageId });
        return snapshot(tx, state.revision);
      });
    },
    async remove(auth, kind, resourceId, imageId, input, correlation) {
      parse(databaseIdSchema, imageId); input = parse(imageReferenceSchema, input); requestId(correlation);
      return repository.transaction(async tx => {
        const state = await editable(tx, auth, kind, resourceId, input);
        const removed = state.rows.find(row => String(row.id) === imageId);
        if (!removed) throw new AppError('NOT_FOUND');
        await tx.removeImage(state.revision.id, imageId);
        if (removed.sort_order !== AVATAR_POSITION) {
          const remaining = galleryRows(state.rows).filter(row => String(row.id) !== imageId);
          const cover = remaining.find(row => row.is_cover) ?? remaining[0];
          await tx.arrangeImages(state.revision.id, remaining.map(row => String(row.id)), cover ? String(cover.id) : null);
        }
        await event(tx, state, 'IMAGE_REMOVED', correlation, { imageId }, null);
        // Files used by old publications/history remain immutable and available.
        return snapshot(tx, state.revision);
      });
    },
    async archive(auth, kind, resourceId, input, archived, correlation) {
      input = parse(archiveSchema, input); requestId(correlation);
      return repository.transaction(async tx => {
        const state = await context(tx, auth, kind, resourceId);
        const revision = await tx.contentRevision(kind, state.root.id); match(revision, input);
        if (!archived && kind !== 'households' && state.household.archived_at) throw new AppError('INVALID_STATE');
        const changed = Boolean(state.root.archived_at) !== archived;
        if (changed) {
          await tx.setArchived(kind, state.root.id, archived);
          await event(tx, { ...state, kind }, archived ? 'CONTENT_ARCHIVED' : 'CONTENT_RESTORED', correlation,
            { archived: !archived }, { archived }, input.reason);
        }
        const root = await tx.contentRoot(kind, state.root.id, state.household.id);
        return { id: String(root.id), archivedAt: root.archived_at ? new Date(root.archived_at).toISOString() : null, changed };
      });
    },
    async commitments(auth, kind, resourceId) {
      return repository.transaction(async tx => {
        const state = await context(tx, auth, kind, resourceId);
        const items = await tx.commitments(kind, state.household.id, state.root.id);
        return {items: items.map(row => ({
          bookingId: String(row.id), guestName: row.contact_name, status: row.status,
          startsAt: row.starts_at.toISOString(), endsAt: row.ends_at.toISOString(),
        }))};
      });
    },
    async discard(auth, kind, resourceId, input, correlation) {
      input = parse(archiveSchema, input); requestId(correlation);
      if (kind === 'households') throw new AppError('INVALID_STATE');
      try {
        return await repository.transaction(async tx => {
          const state = await context(tx, auth, kind, resourceId);
          const revision = await tx.contentRevision(kind, state.root.id); match(revision, input);
          if ((await tx.commitments(kind, state.household.id, state.root.id)).length)
            throw new AppError('CALENDAR_COMMITMENT_CONFLICT');
          if (state.root.published_revision_id || !await tx.discard(kind, state.root.id))
            throw new AppError('CONTENT_DELETE_UNAVAILABLE');
          await event(tx, { ...state, kind }, 'CONTENT_DISCARDED', correlation, { revisionId: input.revisionId }, null, input.reason);
          return { id: String(state.root.id), deleted: true };
        });
      } catch (error) {
        if (error.code === 'ER_ROW_IS_REFERENCED_2') throw new AppError('CONTENT_DELETE_UNAVAILABLE');
        throw error;
      }
    },
    async file(key, auth) {
      if (!validObjectKey(key)) throw new AppError('NOT_FOUND');
      const file = await repository.read(async tx => {
        const references = await tx.imageReferences(key);
        for (const row of references) {
          if (auth) {
            assertRoles(auth, ['CUSTOMER', 'ADMIN']);
            if (auth.user.role === 'ADMIN' || String(row.owner_user_id) === auth.user.id) return row;
          }
          const kind = Object.keys(contentKinds).find(key => contentKinds[key].type === row.content_type);
          if (!kind) continue;
          const rootId = row[contentKinds[kind].column];
          const root = await tx.publicContent(kind, String(rootId));
          if (root && String(root.published_revision_id) === String(row.revision_id)) return row;
        }
        throw new AppError('NOT_FOUND');
      });
      return storage.get(key, file.storage_provider);
    },
  };
}
