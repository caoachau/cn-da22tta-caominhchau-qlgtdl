import { randomUUID } from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { createAuthQueries } from '../auth/repository.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { AppError } from '../shared/errors.js';
import { sendSuccess } from '../shared/http.js';
import { validate, databaseIdSchema as id, paginationSchema } from '../shared/validation.js';
import { markChange, userAudience } from '../shared/realtime.js';
import { digest, timestamp } from '../services/models.js';

const root='/households/me/articles';
const adminRoot='/admin/article-submissions';
const kind=z.enum(['CULTURE','PLACE_STORY','PRODUCT_ORIGIN','EXPERIENCE_GUIDE']);
const text=max=>z.string().trim().min(1).max(max);
const content=z.strictObject({kind,title:text(200),body:text(20000)});
const token=z.string().regex(/^[a-f0-9]{64}$/);
const params=z.strictObject({articleId:id});
const writable=z.strictObject({expectedToken:token});
const review=z.strictObject({decision:z.enum(['APPROVED','REJECTED']),note:text(2000).optional()})
  .refine(input=>input.decision!=='REJECTED'||input.note);
const latest="JOIN content_revisions r ON r.id=(SELECT cr.id FROM content_revisions cr WHERE cr.article_id=a.id ORDER BY cr.version DESC LIMIT 1)";
const columns="a.id article_id,a.household_id,a.content_kind,a.published_revision_id,a.archived_at,a.visibility,r.id revision_id,r.version,r.title,r.body,r.status,r.submitted_at,r.review_note";

function queries(connection) {
  const execute=(sql,values=[])=>connection.execute({sql,timeout:10000},values);
  const rows=async(sql,values)=>(await execute(sql,values))[0];
  return {...createAuthQueries(connection),execute,rows,first:async(sql,values)=>(await rows(sql,values))[0]??null,
    changed:(id,...topics)=>markChange(connection,userAudience(id),...topics),
    publishedChanged:()=>markChange(connection,'public','catalog')};
}
function articleOf(row) {
  const article={id:String(row.article_id),kind:row.content_kind,title:row.title,body:row.body,status:row.status,
    revisionId:String(row.revision_id),version:row.version,reviewNote:row.review_note,submittedAt:timestamp(row.submitted_at),
    publishedRevisionId:row.published_revision_id==null?null:String(row.published_revision_id),
    archivedAt:timestamp(row.archived_at)};
  return {...article,token:digest(article)};
}
async function load(tx,household,id,lock=false) {
  const article=await tx.first('SELECT '+columns+' FROM cultural_articles a '+latest+' WHERE a.household_id=? AND a.id=?'+(lock?' FOR UPDATE':''),[household,id]);
  if (!article) throw new AppError('NOT_FOUND');
  return articleOf(article);
}
async function addRevision(tx,actor,id,version,body) {
  await tx.execute("INSERT INTO content_revisions (content_type,article_id,version,title,body,details,schema_version,submitted_by) VALUES ('ARTICLE',?,?,?,?,JSON_OBJECT(),1,?)",
    [id,version,body.title,body.body,actor.id]);
}

export function createArticleRouter(database,authService) {
  const router=Router();
  router.use(root,authenticate(authService),requireRoles('HOUSEHOLD'));
  router.use(adminRoot,authenticate(authService),requireRoles('ADMIN'));
  const handler=(work,{write=false,status=200,admin=false}={})=>async(_req,res)=>{
    const result=await database.transaction(async connection=>{
      const tx=queries(connection),roles=[admin?'ADMIN':'HOUSEHOLD'];
      const actor=write?(await lockCurrentActor(tx,res.locals.auth,roles)).actor:await readCurrentActor(tx,res.locals.auth,roles);
      const household=admin?null:await tx.first('SELECT id FROM households WHERE owner_user_id=?'+(write?' FOR UPDATE':''),[actor.id]);
      if (!admin&&!household) throw new AppError('FORBIDDEN');
      return work(tx,actor,household?.id,res.locals.validated??{});
    });
    sendSuccess(res,result,{status});
  };

  router.get(root,validate({query:paginationSchema}),handler(async(tx,_actor,household,{query})=>{
    const where=' FROM cultural_articles a '+latest+' WHERE a.household_id=? ORDER BY a.id DESC';
    const count=await tx.first('SELECT COUNT(*) total FROM cultural_articles WHERE household_id=?',[household]);
    const rows=await tx.rows('SELECT '+columns+where+' LIMIT '+query.pageSize+' OFFSET '+(query.page-1)*query.pageSize,[household]);
    return {items:rows.map(articleOf),total:Number(count.total),page:query.page,pageSize:query.pageSize};
  }));
  router.get(root+'/:articleId',validate({params}),handler(async(tx,_actor,household,{params})=>({article:await load(tx,household,params.articleId)})));
  router.post(root,validate({body:content}),handler(async(tx,actor,household,{body})=>{
    await tx.execute('INSERT INTO cultural_articles (household_id,author_user_id,slug,content_kind) VALUES (?,?,?,?)',[household,actor.id,'bai-viet-'+randomUUID(),body.kind]);
    const {id}=await tx.first('SELECT CAST(LAST_INSERT_ID() AS CHAR) id');
    await addRevision(tx,actor,id,1,body);
    return {article:await load(tx,household,id)};
  },{write:true,status:201}));
  router.patch(root+'/:articleId',validate({params,body:content.extend({expectedToken:token})}),handler(async(tx,actor,household,{params,body})=>{
    const article=await load(tx,household,params.articleId,true);
    if (article.token!==body.expectedToken) throw new AppError('STALE_VERSION');
    if (article.archivedAt||article.status==='PENDING') throw new AppError('INVALID_STATE');
    if (article.publishedRevisionId!==null&&article.kind!==body.kind) throw new AppError('INVALID_STATE');
    await tx.execute('UPDATE cultural_articles SET content_kind=? WHERE id=? AND household_id=?',[body.kind,article.id,household]);
    if (article.status==='DRAFT') {
      await tx.execute('UPDATE content_revisions SET title=?,body=? WHERE id=?',[body.title,body.body,article.revisionId]);
    } else {
      await addRevision(tx,actor,article.id,article.version+1,body);
    }
    return {article:await load(tx,household,article.id)};
  },{write:true}));
  router.post(root+'/:articleId/submit',validate({params,body:writable}),handler(async(tx,_actor,household,{params,body})=>{
    const article=await load(tx,household,params.articleId,true);
    if (article.token!==body.expectedToken) throw new AppError('STALE_VERSION');
    if (article.archivedAt||article.status!=='DRAFT') throw new AppError('INVALID_STATE');
    if (article.body.trim().length<20) throw new AppError('INVALID_REQUEST');
    await tx.execute("UPDATE content_revisions SET status='PENDING',submitted_at=UTC_TIMESTAMP(6) WHERE id=?",[article.revisionId]);
    return {article:await load(tx,household,article.id)};
  },{write:true}));
  router.get(adminRoot,validate({query:paginationSchema}),handler(async(tx,_actor,_household,{query})=>{
    const where=" FROM cultural_articles a JOIN content_revisions r ON r.article_id=a.id WHERE r.status='PENDING'";
    const count=await tx.first('SELECT COUNT(*) total'+where);
    const rows=await tx.rows('SELECT '+columns+where+' ORDER BY r.submitted_at,r.id LIMIT '+query.pageSize+' OFFSET '+(query.page-1)*query.pageSize);
    return {items:rows.map(articleOf),total:Number(count.total),page:query.page,pageSize:query.pageSize};
  },{admin:true}));
  router.post(adminRoot+'/:revisionId/review',validate({params:z.strictObject({revisionId:id}),body:review}),handler(async(tx,actor,_household,{params,body})=>{
    const target=await tx.first('SELECT h.id,h.owner_user_id,a.id article_id FROM content_revisions r JOIN cultural_articles a ON a.id=r.article_id JOIN households h ON h.id=a.household_id WHERE r.id=?',[params.revisionId]);
    if (!target) throw new AppError('NOT_FOUND');
    await tx.first('SELECT id FROM households WHERE id=? FOR UPDATE',[target.id]);
    const article=await load(tx,target.id,target.article_id,true);
    if (article.revisionId!==params.revisionId||article.status!=='PENDING') throw new AppError('STALE_VERSION');
    await tx.execute('UPDATE content_revisions SET status=?,review_note=?,reviewed_by=?,reviewed_at=UTC_TIMESTAMP(6) WHERE id=?',
      [body.decision,body.note??null,actor.id,article.revisionId]);
    if (body.decision==='APPROVED') {
      await tx.execute('UPDATE cultural_articles SET published_revision_id=? WHERE id=?',[article.revisionId,article.id]);
      tx.publishedChanged();
    }
    await tx.execute("INSERT INTO notifications (user_id,event_key,event_type,title,body,navigation) VALUES (?,?,?,?,?,?)",
      [target.owner_user_id,'article:'+article.revisionId+':'+body.decision,'CONTENT_REVIEW',
        body.decision==='APPROVED'?'Bài viết đã được duyệt':'Bài viết cần chỉnh sửa',article.title,
        JSON.stringify({screen:'article',articleId:article.id})]);
    tx.changed(target.owner_user_id,'articles','notifications');
    return {article:await load(tx,target.id,article.id)};
  },{admin:true,write:true}));
  const publicQuery = paginationSchema.extend({q: z.string().trim().min(1).max(100).optional()});
  const published = (detail = false) => async(_req,res)=>{
    const {params,query}=res.locals.validated;
    res.set('Cache-Control','no-store');
    const data=await database.transaction(async connection=>{
      const tx=queries(connection);
      let where=" FROM cultural_articles a JOIN content_revisions r ON r.id=a.published_revision_id AND r.status='APPROVED' JOIN households h ON h.id=a.household_id JOIN users u ON u.id=h.owner_user_id JOIN content_revisions hp ON hp.id=h.published_revision_id AND hp.status='APPROVED' WHERE a.archived_at IS NULL AND a.visibility='VISIBLE' AND h.archived_at IS NULL AND h.approval_status='APPROVED' AND h.visibility='VISIBLE' AND u.role='HOUSEHOLD' AND u.status='ACTIVE' AND u.disabled_at IS NULL";
      const values = [];
      if (params?.householdId) {
        where += ' AND a.household_id=?';
        values.push(params.householdId);
      }
      if (params?.articleId) {
        where += ' AND a.id=?';
        values.push(params.articleId);
      }
      if (query?.q) {
        const word = '%'+query.q.replace(/[!%_]/g, character => '!'+character)+'%';
        where += " AND (r.title LIKE ? ESCAPE '!' OR r.body LIKE ? ESCAPE '!' OR hp.title LIKE ? ESCAPE '!' OR JSON_UNQUOTE(JSON_EXTRACT(hp.details,'$.locality')) COLLATE utf8mb4_0900_ai_ci LIKE ? ESCAPE '!')";
        values.push(word, word, word, word);
      }
      const fields = 'SELECT a.id,a.household_id,a.content_kind,r.title,r.body,r.reviewed_at,hp.title household_title';
      const article = row => ({
        id:String(row.id), householdId:String(row.household_id), householdTitle:row.household_title,
        kind:row.content_kind, title:row.title, body:row.body, publishedAt:timestamp(row.reviewed_at),
      });
      if (detail) {
        const row = await tx.first(fields+where,values);
        if (!row) throw new AppError('NOT_FOUND');
        return {article:article(row)};
      }
      const count = await tx.first('SELECT COUNT(*) total'+where,values);
      const rows = await tx.rows(fields+where+' ORDER BY r.reviewed_at DESC,a.id DESC LIMIT '+query.pageSize+' OFFSET '+(query.page-1)*query.pageSize,values);
      return {items:rows.map(article),total:Number(count.total),page:query.page,pageSize:query.pageSize};
    });
    sendSuccess(res,data);
  };
  router.get('/public/articles',validate({query:publicQuery}),published());
  router.get('/public/articles/:articleId',validate({params}),published(true));
  router.get('/public/households/:householdId/articles',validate({
    params:z.strictObject({householdId:id}),query:paginationSchema,
  }),published());
  return router;
}
