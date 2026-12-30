import { ownedListingControls } from '../shared/owned-listing.js';
import { createCatalogQueries } from '../catalog/repository.js';
import { markChange, userAudience } from '../shared/realtime.js';
import { createIdempotencyQueries } from '../shared/idempotency.js';
import { publishedOfferMatchSql } from '../services/repository.js';
import { moderationAction } from './moderation.js';
import { createProductInventoryQueries } from './product-inventory.js';
import { AppError } from '../shared/errors.js';

export const contentKinds = Object.freeze({
  households: { table: 'households', column: 'household_profile_id', type: 'HOUSEHOLD' },
  places: { table: 'places', column: 'place_id', type: 'PLACE' },
  rooms: { table: 'rooms', column: 'room_id', type: 'ROOM' },
  services: { table: 'services', column: 'service_id', type: 'SERVICE' },
  products: { table: 'local_products', column: 'product_id', type: 'PRODUCT' },
});
const definition = kind => { const item = contentKinds[kind]; if (!item) throw new TypeError('Unknown content kind'); return item; };
const moderationDefinition=kind=>kind==='articles'?{table:'cultural_articles',column:'article_id',type:'ARTICLE'}:definition(kind);
export function createContentQueries(connection,{productOrders=true}={}) {
  const execute = (sql, values = []) => connection.execute({ sql, timeout: 10000 }, values);
  const first = async (sql, values) => (await execute(sql, values))[0][0] ?? null;
  const rows = async (sql, values) => (await execute(sql, values))[0];
  return {
    ...createProductInventoryQueries(execute,rows,first),
    ...(!productOrders?{productStock:async()=>null,saveProductStock:async()=>{throw new AppError('NOT_FOUND');}}:{}),
    ...createCatalogQueries(connection),
    ...createIdempotencyQueries(connection),
    async moderationTarget(kind,id,lock=false){
      const {table}=moderationDefinition(kind);
      const household=kind==='households'?'t.id':'t.household_id';
      return first(`SELECT t.id,t.visibility,t.published_revision_id,t.archived_at,h.id household_id,h.owner_user_id
        FROM ${table} t JOIN households h ON h.id=${household} WHERE t.id=?${lock?' FOR UPDATE':''}`,[id]);
    },
    async moderationPage(kind,input){
      const {table,column,type}=moderationDefinition(kind),household=kind==='households'?'t.id':'t.household_id';
      const joins=`FROM ${table} t JOIN households h ON h.id=${household}
        JOIN users u ON u.id=h.owner_user_id
        LEFT JOIN content_revisions hp ON hp.id=h.published_revision_id
        JOIN content_revisions r ON r.id=COALESCE(t.published_revision_id,(SELECT cr.id FROM content_revisions cr WHERE cr.${column}=t.id ORDER BY cr.version DESC LIMIT 1))
        LEFT JOIN activity_events m ON m.id=(SELECT ev.id FROM activity_events ev WHERE ev.entity_type=? AND ev.entity_id=t.id AND ev.actor_type='ADMIN'
          AND JSON_UNQUOTE(JSON_EXTRACT(ev.after_data,'$.action'))=? ORDER BY ev.id DESC LIMIT 1)`;
      const conditions=['1=1'],values=[type,moderationAction];
      if(input.householdId){conditions.push('h.id=?');values.push(input.householdId);}
      if(input.q){conditions.push("(r.title LIKE ? ESCAPE '!' OR COALESCE(hp.title,u.display_name) LIKE ? ESCAPE '!')");const pattern='%'+input.q.replace(/[!%_]/g,c=>'!'+c)+'%';values.push(pattern,pattern);}
      const where=`WHERE ${conditions.join(' AND ')}`;
      const [[count]]=await execute(`SELECT COUNT(*) total ${joins} ${where}`,values);
      const [rows]=await execute(`SELECT t.id,t.visibility,t.published_revision_id,t.archived_at,h.id household_id,
        r.id revision_id,r.title,r.body,r.status,COALESCE(hp.title,u.display_name) household_title,
        ${kind==='products'?'r.details,t.supply_status,':''}
        m.id moderation_id,m.after_data,m.reason ${joins} ${where} ORDER BY t.id DESC LIMIT ${input.pageSize} OFFSET ${(input.page-1)*input.pageSize}`,values);
      return {rows,total:Number(count.total)};
    },
    async setModeratedVisibility(kind,id,visibility){
      const {table}=moderationDefinition(kind);
      await execute(`UPDATE ${table} SET visibility=? WHERE id=?`,[visibility,id]);
      markChange(connection,'public','catalog','availability');
      markChange(connection,'admin','profiles');
    },
    async notifyModeration(ownerId,kind,id,hidden,reason,requestId){
      const navigation={screen:'household',resourceKind:kind,resourceId:String(id)};
      await execute('INSERT INTO notifications (user_id,event_key,event_type,title,body,navigation) VALUES (?,?,?,?,?,?)',
        [ownerId,`moderation:${requestId}`,'CONTENT_REVIEW',hidden?'Admin đã tạm ẩn nội dung':'Admin đã gỡ hạn chế nội dung',reason,JSON.stringify(navigation)]);
      markChange(connection,userAudience(ownerId),'profiles','notifications');
    },
    productAvailabilityChanged: ownerId=>{
      markChange(connection,'public','catalog');
      markChange(connection,userAudience(ownerId),'profiles');
      markChange(connection,'admin','profiles');
    },
    productReviewed: ownerId => markChange(connection, userAudience(ownerId), 'profiles'),
    adminRevision: revisionId => first("SELECT * FROM content_revisions WHERE id=? AND content_type IN ('HOUSEHOLD','PLACE','ROOM','SERVICE','PRODUCT') AND submitted_at IS NOT NULL AND status<>'DRAFT'", [revisionId]),
    contentRoot(kind, resourceId, householdId) {
      const { table } = definition(kind);
      return first(`SELECT * FROM ${table} WHERE id=? AND ${kind === 'households' ? 'id' : 'household_id'}=? FOR UPDATE`, [resourceId, householdId]);
    },
    contentRevision(kind, resourceId, revisionId) {
      const { column, type } = definition(kind);
      return first(`SELECT * FROM content_revisions WHERE ${column}=? AND content_type=? ${revisionId ? 'AND id=?' : 'ORDER BY version DESC LIMIT 1'} FOR UPDATE`,
        revisionId ? [resourceId, type, revisionId] : [resourceId, type]);
    },
    async setArchived(kind, resourceId, archived) {
      const { table } = definition(kind);
      await execute(`UPDATE ${table} SET archived_at=${archived ? 'UTC_TIMESTAMP(6)' : 'NULL'}${kind === 'households' ? ',updated_at=UTC_TIMESTAMP(6)' : ''} WHERE id=?`, [resourceId]);
    },
    async commitments(kind, householdId, resourceId) {
      const target = {
        rooms: 'i.room_id',
        services: 'i.service_id',
        places: "JSON_UNQUOTE(JSON_EXTRACT(i.snapshot, '$.arrival.placeId'))",
      }[kind];
      if (!target) return [];
      return (await execute(`SELECT DISTINCT b.id, b.contact_name, b.status, i.starts_at, i.ends_at
        FROM bookings b JOIN booking_items i ON i.reservation_set_id=b.current_reservation_set_id
        WHERE b.household_id=? AND ${target}=? AND i.released_at IS NULL
          AND (b.status='CONFIRMED' OR (b.status='PENDING' AND b.hold_expires_at>UTC_TIMESTAMP(6)))
        ORDER BY i.starts_at,b.id LIMIT 20`, [householdId, resourceId]))[0];
    },
    async discard(kind, resourceId) {
      const { table, column } = definition(kind);
      const prior = await first(`SELECT id FROM content_revisions WHERE ${column}=?
        AND (status<>'DRAFT' OR submitted_at IS NOT NULL) LIMIT 1`, [resourceId]);
      if (prior) return false;
      await execute(`DELETE m FROM revision_media m JOIN content_revisions r ON r.id=m.revision_id
        WHERE r.${column}=?`, [resourceId]);
      await execute(`DELETE FROM content_revisions WHERE ${column}=?`, [resourceId]);
      if (kind === 'services') await execute('DELETE FROM service_offers WHERE service_id=?', [resourceId]);
      if (kind === 'products'&&productOrders) await execute('DELETE FROM product_inventory WHERE product_id=?', [resourceId]);
      await execute(`DELETE FROM ${table} WHERE id=?`, [resourceId]);
      return true;
    },
    publicContent(kind, resourceId) {
      const { table, column, type } = definition(kind);
      const isHousehold = kind === 'households';
      let joins = isHousehold ? '' : 'JOIN households h ON h.id=t.household_id';
      let extra = isHousehold ? '' : `AND t.archived_at IS NULL AND t.visibility='VISIBLE' AND ${kind === 'services' ? "t.supply_status IN ('AVAILABLE','PAUSED','RETIRED')" : "t.supply_status='AVAILABLE'"}`;
      if (kind === 'rooms' || kind === 'services') {
        joins += ` JOIN places p ON p.id=t.${kind === 'rooms' ? 'place_id' : 'default_place_id'} AND p.household_id=h.id
          JOIN content_revisions pr ON pr.id=p.published_revision_id AND pr.place_id=p.id AND pr.status='APPROVED'`;
        extra += " AND p.archived_at IS NULL AND p.visibility='VISIBLE' AND p.supply_status='AVAILABLE'";
      }
      if (kind === 'services') {
        joins += " JOIN categories c ON c.id=t.category_id AND c.kind='SERVICE' AND c.is_active=1";
        extra += ` AND (t.supply_status<>'AVAILABLE' OR EXISTS (SELECT 1 FROM service_offers o WHERE o.service_id=t.id AND o.household_id=h.id AND o.is_active=1
          AND ${publishedOfferMatchSql}))`;
      }
      if (kind === 'products') {
        extra = "AND t.archived_at IS NULL AND t.visibility='VISIBLE'";
        joins += ' LEFT JOIN categories pc ON pc.id=t.category_id';
        extra += ' AND (t.category_id IS NULL OR pc.is_active=1)';
      }
      const root = isHousehold ? 'h' : 't';
      return first(`SELECT ${root}.* FROM ${table} ${root} ${joins}
        JOIN users u ON u.id=h.owner_user_id
        JOIN content_revisions hr ON hr.id=h.published_revision_id AND hr.household_profile_id=h.id AND hr.status='APPROVED'
        JOIN content_revisions cr ON cr.id=${root}.published_revision_id AND cr.${column}=${root}.id AND cr.content_type=? AND cr.status='APPROVED'
        WHERE ${root}.id=? AND h.archived_at IS NULL AND h.approval_status='APPROVED' AND h.visibility='VISIBLE'
          AND u.status='ACTIVE' AND u.disabled_at IS NULL AND u.role='HOUSEHOLD' ${extra}`, [type, resourceId]);
    },
    async imageReferences(key) {
      return (await execute(`SELECT m.*,cr.content_type,cr.household_profile_id,cr.place_id,cr.room_id,cr.service_id,cr.product_id,
        h.owner_user_id FROM revision_media m JOIN content_revisions cr ON cr.id=m.revision_id
        LEFT JOIN rooms r ON r.id=cr.room_id LEFT JOIN services s ON s.id=cr.service_id
        LEFT JOIN places p ON p.id=cr.place_id
        LEFT JOIN local_products lp ON lp.id=cr.product_id
        JOIN households h ON h.id=COALESCE(cr.household_profile_id,p.household_id,r.household_id,s.household_id,lp.household_id)
        WHERE m.object_key=? AND cr.content_type IN ('HOUSEHOLD','PLACE','ROOM','SERVICE','PRODUCT')`, [key]))[0];
    },
    async createProduct(householdId, code) {
      await execute('INSERT INTO local_products (household_id,code) VALUES (?,?)', [householdId, code]);
      return first('SELECT * FROM local_products WHERE id=LAST_INSERT_ID()');
    },
    async productRevision(productId, version, input, actorId) {
      await execute(`INSERT INTO content_revisions
        (content_type,product_id,version,title,body,details,schema_version,submitted_by) VALUES ('PRODUCT',?,?,?,?,?,1,?)`,
      [productId, version, input.title, input.body, JSON.stringify(input.details), actorId]);
      return this.contentRevision('products', productId);
    },
    async setProductStatus(id, input) {
      await execute('UPDATE local_products SET supply_status=?,visibility=? WHERE id=?', [input.supplyStatus, input.visibility, id]);
      markChange(connection,'public','catalog');
    },
    async publishProduct(id, revisionId, details) {
      await execute('UPDATE local_products SET published_revision_id=?,category_id=?,reference_price_vnd=?,price_unit=? WHERE id=?',
        [revisionId, details.categoryId ?? null, details.referencePriceVnd ?? null, details.priceUnit ?? null, id]);
      markChange(connection,'public','catalog');markChange(connection,'admin','profiles');
      return first('SELECT * FROM local_products WHERE id=?', [id]);
    },
    productReviewTarget: revisionId => first(`SELECT p.id,p.household_id,h.owner_user_id FROM local_products p
      JOIN households h ON h.id=p.household_id JOIN content_revisions r ON r.product_id=p.id
      WHERE r.id=? AND r.submitted_at IS NOT NULL`, [revisionId]),
    async productHistory(id, input) {
      const [{ total }] = (await execute('SELECT COUNT(*) total FROM content_revisions WHERE product_id=?', [id]))[0];
      const [rows] = await execute(`SELECT * FROM content_revisions WHERE product_id=? ORDER BY version DESC
        LIMIT ${input.pageSize} OFFSET ${(input.page - 1) * input.pageSize}`, [id]);
      return {rows, total: Number(total)};
    },
    async productsPage(mode, input, householdId, lock=false) {
      const scoped = householdId ?? input.householdId;
      const where = scoped ? ['p.household_id=?'] : [];
      const args = scoped ? [scoped] : [];
      let from = 'FROM local_products p';
      let columns = 'p.*';
      if (mode === 'owned') {
        const {clauses,values,cover}=ownedListingControls('local_products','p',input);
        where.push(...clauses);
        args.push(...values);
        columns+=`,${cover} cover_key`;
      }
      if (mode === 'review') {
        columns = 'r.*,p.household_id';
        from += ' JOIN content_revisions r ON r.product_id=p.id JOIN households h ON h.id=p.household_id';
        where.push('r.status=? AND r.submitted_at IS NOT NULL AND p.archived_at IS NULL AND h.archived_at IS NULL');
        args.push(input.status);
      }
      if (mode === 'public') {
        const locality = "JSON_UNQUOTE(JSON_EXTRACT(hr.details,'$.locality')) COLLATE utf8mb4_0900_ai_ci";
        columns = `p.*,r.title,r.body,r.details,r.reviewed_at,hr.title household_title,
          pc.name category_name, JSON_UNQUOTE(JSON_EXTRACT(hr.details,'$.contact_phone')) contact_phone,
          JSON_UNQUOTE(JSON_EXTRACT(r.details,'$.availability')) availability,
          COALESCE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(r.details,'$.pickup')),''),JSON_UNQUOTE(JSON_EXTRACT(hr.details,'$.address'))) pickup,
          JSON_UNQUOTE(JSON_EXTRACT(hr.details,'$.address')) household_address,
          (SELECT cp.operation_status FROM cooperation_profiles cp WHERE cp.household_id=h.id) operation_status,${locality} locality`;
        from += ` JOIN content_revisions r ON r.id=p.published_revision_id AND r.status='APPROVED'
          JOIN households h ON h.id=p.household_id JOIN users u ON u.id=h.owner_user_id
          JOIN content_revisions hr ON hr.id=h.published_revision_id AND hr.status='APPROVED'
          LEFT JOIN categories pc ON pc.id=p.category_id`;
        where.push("p.supply_status IN ('AVAILABLE','COMING_SOON','OUT_OF_SEASON','DISCONTINUED') AND p.visibility='VISIBLE' AND p.archived_at IS NULL",
          "h.approval_status='APPROVED' AND h.visibility='VISIBLE' AND h.archived_at IS NULL",
          "u.status='ACTIVE' AND u.disabled_at IS NULL AND u.role='HOUSEHOLD'",
          '(p.category_id IS NULL OR pc.is_active=1)');
        if (input.id) { where.push('p.id=?'); args.push(input.id); }
        if (input.q) {
          const pattern = `%${input.q.replace(/[!%_]/g, char => `!${char}`)}%`;
          where.push(`(r.title LIKE ? ESCAPE '!' OR r.body LIKE ? ESCAPE '!' OR hr.title LIKE ? ESCAPE '!' OR ${locality} LIKE ? ESCAPE '!')`);
          args.push(pattern, pattern, pattern, pattern);
        }
      }
      const filter = where.length ? `WHERE ${where.join(' AND ')}` : '';
      const [{ total }] = (await execute(`SELECT COUNT(*) total ${from} ${filter}`, args))[0];
      const order = mode === 'review' ? 'r.submitted_at DESC,r.id DESC' : 'p.id DESC';
      const [rows] = await execute(`SELECT ${columns} ${from} ${filter} ORDER BY ${order} LIMIT ${input.pageSize} OFFSET ${(input.page - 1) * input.pageSize}${lock?' FOR UPDATE':''}`, args);
      return {rows, total: Number(total)};
    },
  };
}
export function createContentRepository(database,features) {
  return { read: work => database.withConnection(c => work(createContentQueries(c,features))), transaction: work => database.transaction(c => work(createContentQueries(c,features))) };
}
