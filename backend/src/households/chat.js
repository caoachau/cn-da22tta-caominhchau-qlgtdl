import { createHash } from 'node:crypto';
import express, { Router } from 'express';
import { z } from 'zod';
import { createAuthQueries } from '../auth/repository.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { AppError } from '../shared/errors.js';
import { sendSuccess } from '../shared/http.js';
import { databaseIdSchema as id, paginationSchema, validate } from '../shared/validation.js';
import { markChange, userAudience } from '../shared/realtime.js';
import { normalizeImage } from '../content/storage.js';
import { MAX_UPLOAD_BYTES } from '../content/images.js';
import { iso } from '../calendar/models.js';

const participants = ['CUSTOMER','HOUSEHOLD'];
const key = z.string().regex(/^[a-f0-9]{32}$/);
const target = z.strictObject({ kind: z.enum(['HOUSEHOLD','ROOM','SERVICE','BOOKING','REQUEST']), id });
const conversationParams = z.strictObject({ threadId: id });
const search = paginationSchema.extend({
  q:z.string().trim().min(1).max(100).optional(),
  unreadOnly:z.enum(['true','false']).optional(),
});
const sendText = z.strictObject({key, text: z.string().trim().min(1).max(4000)});
const threadBase = "FROM chat_threads t JOIN households h ON h.id=t.household_id JOIN users u ON u.id=t.customer_user_id JOIN users owner ON owner.id=h.owner_user_id";
const titleExpression = "COALESCE(profile.title,owner.display_name)";
const peerScope = '(t.customer_user_id=? OR (h.owner_user_id=? AND ?=1))';
const readCursor = 'CASE WHEN t.customer_user_id=? THEN t.customer_read_id ELSE t.host_read_id END';

function queries(connection) {
  const execute = (sql, args = []) => connection.execute({sql,timeout:10000}, args);
  const rows = async (sql, args) => (await execute(sql,args))[0];
  return {...createAuthQueries(connection), execute, rows,
    first: async (sql,args) => (await rows(sql,args))[0] ?? null,
    changed: (...ids) => ids.forEach(value => markChange(connection,userAudience(value),'chat')),
  };
}

const messageOf = row => ({
  id: String(row.id), senderId: String(row.sender_user_id), text: row.body,
  hasImage: row.object_key !== null, createdAt: iso(row.created_at),
});
const threadOf = (row, actor) => ({
  id: String(row.id), householdId: String(row.household_id),
  perspective: String(row.customer_user_id) === String(actor.id) ? 'CUSTOMER' : 'HOUSEHOLD',
  counterpart: String(row.customer_user_id) === String(actor.id) ? row.household_name : row.customer_name,
  context: {kind: row.context_kind, id: String(row.context_id), title: row.context_title},
  unreadCount: Number(row.unread_count ?? 0),
  lastMessage: row.last_message_id === '0' || !row.last_at ? null : {
    text: row.last_text, hasImage: Boolean(row.last_image), createdAt: iso(row.last_at),
  },
});
const threadDetails = "t.*, h.owner_user_id, u.display_name AS customer_name, " + titleExpression + " AS household_name, owner.status AS host_status, owner.role AS host_role, owner.disabled_at AS host_disabled, u.status AS customer_status, u.disabled_at AS customer_disabled";
const profileJoin = ' LEFT JOIN content_revisions profile ON profile.id=h.published_revision_id ';
const scopeValues = actor => [actor.id, actor.id, Number(actor.role === 'HOUSEHOLD')];

async function lookup(tx, actor, threadId, lock = false) {
  if (lock) {
    // Authorize before taking the row lock, then re-evaluate under the lock.
    await lookup(tx, actor, threadId);
  }
  const row = await tx.first('SELECT '+threadDetails+' '+threadBase+profileJoin+
    ' WHERE t.id=? AND '+peerScope+(lock?' FOR UPDATE OF t':''), [threadId,...scopeValues(actor)]);
  if (!row) throw new AppError('NOT_FOUND');
  return row;
}

async function contextFor(tx, actor, input) {
  if (input.kind === 'BOOKING' || input.kind === 'REQUEST') {
    const booking = input.kind === 'BOOKING';
    const table = booking ? 'bookings' : 'schedule_requests';
    const title = booking ? "CONCAT('Đơn DC-', LPAD(x.id,GREATEST(6,CHAR_LENGTH(x.id)),'0'))" : "CONCAT('Yêu cầu #',x.id)";
    const row = await tx.first('SELECT x.household_id,x.customer_user_id,h.owner_user_id,'+title+' AS title FROM '+table+
      ' x JOIN households h ON h.id=x.household_id WHERE x.id=? AND x.customer_user_id IS NOT NULL AND (x.customer_user_id=? OR (h.owner_user_id=? AND ?=1))',
    [input.id,...scopeValues(actor)]);
    if (!row) throw new AppError('NOT_FOUND');
    return row;
  }
  const household = input.kind === 'HOUSEHOLD';
  const table = input.kind === 'ROOM' ? 'rooms' : 'services';
  const resource = household ? '' : ' JOIN '+table+" x ON x.household_id=h.id JOIN content_revisions cr ON cr.id=x.published_revision_id AND cr.status='APPROVED'";
  const row = await tx.first('SELECT h.id AS household_id,h.owner_user_id,'+(household?'profile.title':'cr.title')+' AS title FROM households h JOIN content_revisions profile ON profile.id=h.published_revision_id JOIN users owner ON owner.id=h.owner_user_id'+resource+
    " WHERE h.approval_status='APPROVED' AND profile.status='APPROVED' AND h.archived_at IS NULL AND h.visibility='VISIBLE' AND owner.role='HOUSEHOLD' AND owner.status='ACTIVE' AND owner.disabled_at IS NULL AND "+
    (household?'h.id=?':"x.id=? AND x.archived_at IS NULL AND x.visibility='VISIBLE' AND x.supply_status='AVAILABLE'"),[input.id]);
  if (!row) throw new AppError('NOT_FOUND');
  if (String(row.owner_user_id) === String(actor.id)) throw new AppError('FORBIDDEN');
  return {...row,customer_user_id:actor.id};
}

function assertMaySend(row) {
  if (row.host_role !== 'HOUSEHOLD' || row.host_status !== 'ACTIVE' || row.host_disabled ||
      row.customer_status !== 'ACTIVE' || row.customer_disabled) throw new AppError('FORBIDDEN');
}

export function createChatRouter({database, storage}, authService) {
  const router = Router();
  const transaction = work => database.transaction(c=>work(queries(c)));
  router.use('/chat', authenticate(authService), requireRoles(...participants), (_req,res,next)=>{
    res.set('Cache-Control','private, no-store'); next();
  });
  // Separate handlers retain the validated actor for their own transaction.
  const handler = (work, {write=false,status=200}={}) => async (req,res)=>{
    const data = await transaction(async tx=>{
      const actor = write ? (await lockCurrentActor(tx,res.locals.auth,participants)).actor :
        await readCurrentActor(tx,res.locals.auth,participants);
      return work(tx,actor,res.locals.validated ?? {},req);
    });
    sendSuccess(res,data,{status});
  };

  router.get('/chat/unread-count', handler(async (tx,actor)=>{
    const row = await tx.first('SELECT COUNT(*) total '+threadBase+' JOIN chat_messages m ON m.thread_id=t.id WHERE '+peerScope+
      ' AND m.id>('+readCursor+') AND m.sender_user_id<>?', [...scopeValues(actor),actor.id,actor.id]);
    return {unreadCount:Number(row.total)};
  }));

  router.get('/chat/threads', validate({query:search}), handler(async (tx,actor,{query})=>{
    const where = [peerScope,'t.last_message_id>0'];
    const args = scopeValues(actor);
    if (query.q) {
      const term = '%'+query.q.replace(/[!%_]/g, value=>'!'+value)+'%';
      where.push("(u.display_name LIKE ? ESCAPE '!' OR "+titleExpression+" LIKE ? ESCAPE '!' OR t.context_title LIKE ? ESCAPE '!' OR lastm.body LIKE ? ESCAPE '!')");
      args.push(term,term,term,term);
    }
    if (query.unreadOnly === 'true') {
      where.push('EXISTS (SELECT 1 FROM chat_messages m WHERE m.thread_id=t.id AND m.id>('+readCursor+') AND m.sender_user_id<>?)');
      args.push(actor.id, actor.id);
    }
    const selection = threadBase+profileJoin+' JOIN chat_messages lastm ON lastm.id=t.last_message_id WHERE '+where.join(' AND ');
    const count = await tx.first('SELECT COUNT(*) total '+selection,args);
    const threads = await tx.rows('SELECT '+threadDetails+',lastm.body AS last_text,lastm.object_key AS last_image,lastm.created_at AS last_at,'+
      '(SELECT COUNT(*) FROM chat_messages m WHERE m.thread_id=t.id AND m.id>('+readCursor+') AND m.sender_user_id<>?) AS unread_count '+
      selection+' ORDER BY t.last_message_id DESC LIMIT '+query.pageSize+' OFFSET '+(query.page-1)*query.pageSize,[actor.id,actor.id,...args]);
    return {items:threads.map(row=>threadOf(row,actor)),total:Number(count.total),page:query.page,pageSize:query.pageSize};
  }));

  router.post('/chat/threads', validate({body:target}), handler(async (tx,actor,{body})=>{
    const context = await contextFor(tx,actor,body);
    await tx.execute('INSERT INTO chat_threads (household_id,customer_user_id,context_kind,context_id,context_title) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE id=LAST_INSERT_ID(id)',
      [context.household_id,context.customer_user_id,body.kind,body.id,context.title]);
    const {id:threadId} = await tx.first('SELECT CAST(LAST_INSERT_ID() AS CHAR) id');
    return {thread:threadOf(await lookup(tx,actor,threadId),actor)};
  },{write:true}));

  router.get('/chat/threads/:threadId', validate({params:conversationParams,query:z.strictObject({before:id.optional()})}),
    handler(async (tx,actor,{params,query})=>{
      const thread = await lookup(tx,actor,params.threadId);
      const rows = await tx.rows('SELECT id,sender_user_id,body,object_key,created_at FROM chat_messages WHERE thread_id=?'+
        (query.before?' AND id<?':'')+' ORDER BY id DESC LIMIT 31', [thread.id,...(query.before?[query.before]:[])]);
      return {thread:threadOf(thread,actor),messages:rows.slice(0,30).reverse().map(messageOf),hasOlder:rows.length>30};
    }));

  router.post('/chat/threads/:threadId/read', validate({params:conversationParams,body:z.strictObject({through:id})}),
    handler(async (tx,actor,{params,body})=>{
      const thread = await lookup(tx,actor,params.threadId,true);
      if (!await tx.first('SELECT id FROM chat_messages WHERE thread_id=? AND id=?',[thread.id,body.through])) throw new AppError('NOT_FOUND');
      const field = String(thread.customer_user_id) === String(actor.id) ? 'customer_read_id' : 'host_read_id';
      if (BigInt(thread[field]) < BigInt(body.through)) {
        await tx.execute('UPDATE chat_threads SET '+field+'=? WHERE id=?',[body.through,thread.id]);
        tx.changed(actor.id);
      }
      return {read:true};
    },{write:true}));

  async function writeMessage(tx, actor, threadId, clientKey, hash, text, file) {
    const thread = await lookup(tx,actor,threadId,true);
    const previous = await tx.first('SELECT * FROM chat_messages WHERE thread_id=? AND sender_user_id=? AND client_key=?',[thread.id,actor.id,clientKey]);
    if (previous) {
      if (previous.payload_hash !== hash) throw new AppError('IDEMPOTENCY_CONFLICT');
      return { message:messageOf(previous), replayed:true };
    }
    assertMaySend(thread);
    await tx.execute('INSERT INTO chat_messages (thread_id,sender_user_id,client_key,payload_hash,body,object_key,storage_provider) VALUES (?,?,?,?,?,?,?)',
      [thread.id,actor.id,clientKey,hash,text,file?.key??null,file?.provider??null]);
    const saved = await tx.first('SELECT * FROM chat_messages WHERE id=LAST_INSERT_ID()');
    await tx.execute('UPDATE chat_threads SET last_message_id=? WHERE id=?',[saved.id,thread.id]);
    tx.changed(thread.owner_user_id,thread.customer_user_id);
    return {message:messageOf(saved),replayed:false};
  }

  router.post('/chat/threads/:threadId/messages', validate({params:conversationParams,body:sendText}),
    handler((tx,actor,{params,body})=>writeMessage(tx,actor,params.threadId,body.key,
      createHash('sha256').update('text:').update(body.text).digest('hex'),body.text,null),{write:true,status:201}));

  router.post('/chat/threads/:threadId/images', validate({params:conversationParams,query:z.strictObject({key})}),
    express.raw({type:'application/octet-stream',limit:MAX_UPLOAD_BYTES}), async (req,res)=>{
      if (!req.is('application/octet-stream')) throw new AppError('UNSUPPORTED_MEDIA_TYPE');
      const {params,query} = res.locals.validated;
      await transaction(async tx=>{
        const actor = await readCurrentActor(tx,res.locals.auth,participants);
        assertMaySend(await lookup(tx,actor,params.threadId));
      });
      const normalized = await normalizeImage(req.body);
      const hash = createHash('sha256').update('image:').update(req.body).digest('hex');
      const file = await storage.put(normalized);
      let result;
      try {
        result = await transaction(async tx=>{
          const {actor} = await lockCurrentActor(tx,res.locals.auth,participants);
          return writeMessage(tx,actor,params.threadId,query.key,hash,null,file);
        });
      } catch (error) {
        // An unknown commit result must not remove a potentially referenced image.
        if (error instanceof AppError) await storage.remove(file).catch(()=>{});
        throw error;
      }
      if (result.replayed) await storage.remove(file).catch(()=>{});
      sendSuccess(res,result,{status:201});
    });

  router.get('/chat/threads/:threadId/images/:messageId', validate({params:conversationParams.extend({messageId:id})}),
    async (_req,res)=>{
      const {threadId,messageId} = res.locals.validated.params;
      const file = await transaction(async tx=>{
        const actor = await readCurrentActor(tx,res.locals.auth,participants);
        await lookup(tx,actor,threadId);
        const found = await tx.first('SELECT object_key,storage_provider FROM chat_messages WHERE thread_id=? AND id=? AND object_key IS NOT NULL',[threadId,messageId]);
        if (!found) throw new AppError('NOT_FOUND');
        return found;
      });
      res.type('image/webp').send(await storage.get(file.object_key,file.storage_provider));
    });
  return router;
}
