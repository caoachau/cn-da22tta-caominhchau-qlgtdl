import { z } from 'zod';
import { databaseIdSchema as id, paginationSchema } from './validation.js';

export const ownedListingSchema = paginationSchema.extend({
  q:z.string().trim().min(1).max(100).optional(),
  state:z.enum(['ACTIVE','PAUSED','REVIEW','ARCHIVED','HIDDEN']).optional(),
  categoryId:id.optional(),
});

const revisionColumns = {rooms:'room_id',services:'service_id',local_products:'product_id'};
export function ownedListingControls(table,alias,query) {
  const revisionColumn=revisionColumns[table];
  if (!revisionColumn) throw new TypeError('Unknown owned catalog type');
  const revision='(SELECT cr.id FROM content_revisions cr WHERE cr.'+revisionColumn+'='+alias+'.id ORDER BY cr.version DESC LIMIT 1)';
  const clauses=[],values=[];
  if (query.q) {
    const match='%'+query.q.replace(/[!%_]/g,c=>'!'+c)+'%';
    clauses.push("EXISTS (SELECT 1 FROM content_revisions search_profile WHERE search_profile.id="+revision+" AND search_profile.title LIKE ? ESCAPE '!')");
    values.push(match);
  }
  if (query.categoryId && table!=='rooms') {
    clauses.push(alias+'.category_id=?');
    values.push(query.categoryId);
  }
  if (query.state==='ARCHIVED') clauses.push(alias+'.archived_at IS NOT NULL');
  if (query.state && query.state!=='ARCHIVED') clauses.push(alias+'.archived_at IS NULL');
  if (query.state==='ACTIVE') clauses.push(alias+".supply_status='AVAILABLE' AND "+alias+".visibility='VISIBLE'");
  if (query.state==='PAUSED') clauses.push(alias+".supply_status<>'AVAILABLE'");
  if (query.state==='HIDDEN') clauses.push(alias+".visibility='HIDDEN'");
  if (query.state==='REVIEW') clauses.push("EXISTS (SELECT 1 FROM content_revisions active_review WHERE active_review.id="+revision+" AND active_review.status='PENDING')");
  const cover="(SELECT m.object_key FROM revision_media m WHERE m.revision_id="+revision+" AND m.sort_order<>12 ORDER BY m.is_cover DESC,m.sort_order,m.id LIMIT 1)";
  return {clauses,values,cover};
}
