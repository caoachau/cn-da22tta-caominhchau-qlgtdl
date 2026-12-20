import { z } from 'zod';
import { Router } from 'express';
import { randomUUID } from 'node:crypto';
import { createBookingQueries } from '../bookings/repository.js';
import { fulfillmentPolicyOf } from '../finance/fulfillment-policy.js';
import { openBookingDispute } from '../finance/fulfillment-money.js';
import { key, token, contact } from '../bookings/schemas.js';
import { bookingOf } from '../bookings/models.js';
import { lockCurrentActor, readCurrentActor } from '../auth/transaction.js';
import { authenticate, requireRoles } from '../auth/middleware.js';
import { AppError } from '../shared/errors.js';
import { validate, databaseIdSchema as id, paginationSchema } from '../shared/validation.js';
import { sendSuccess } from '../shared/http.js';
import { recoveryMethod, recoveryQuery } from './recovery.js';
import { digest, json, timestamp } from '../services/models.js';
import { expireRequestProposals, proposalMethods, proposalQuoteInput, proposalSendInput, proposalDecision, changeRequestInput } from './proposals.js';

const text = max => z.string().trim().min(1).max(max);
export const requestInput = z.strictObject({ householdId: id, kind: z.enum(['SERVICE_INQUIRY','PRIVATE_SCHEDULE']), serviceId: id.optional(), message: text(4000), contact,
  preferences: z.strictObject({ preferredFrom: z.iso.date().optional(), preferredTo: z.iso.date().optional(), participants: z.number().int().min(1).max(1000).optional(), notes: z.string().trim().max(2000).optional() }).default({}),
  idempotencyKey: key }).refine(i => (i.kind === 'SERVICE_INQUIRY') === Boolean(i.serviceId) && (!i.preferences.preferredTo || !i.preferences.preferredFrom || i.preferences.preferredTo >= i.preferences.preferredFrom));
export const requestCommand = z.strictObject({ expectedToken: token, idempotencyKey: key });
export const requestReply = requestCommand.extend({ reply: text(4000), decision: z.enum(['ANSWERED','DECLINED']) });
const requestFilters = {
  needsReply:z.enum(['true']).optional(),excludeCancellation:z.literal('true').optional(),q:text(100).optional(),
  status:z.enum(['OPEN','PROPOSED','ANSWERED','ACCEPTED','DECLINED','WITHDRAWN','EXPIRED','CLOSED']).optional(),
  from:z.iso.date().optional(),to:z.iso.date().optional(),
};
const validRange=input=>(!input.from&&!input.to)||(input.from&&input.to&&input.from<=input.to&&
  Date.parse(input.to)-Date.parse(input.from)<93*86400000);
const hostRequestList = paginationSchema.extend(requestFilters).refine(validRange);
export const complaintInput = z.strictObject({ householdId: id, bookingId: id.optional(), subject: text(200), description: text(4000), idempotencyKey: key });
export const complaintCommand = requestCommand.extend({ status: z.enum(['IN_REVIEW','RESOLVED','REJECTED']), resolutionNote: text(2000) });
const parse = (schema, value) => { const r = schema.safeParse(value); if (!r.success) throw new AppError('INVALID_REQUEST'); return r.data; };
const requestOf = r => {
  const data = { id: String(r.id), householdId: String(r.household_id), kind: r.request_kind, bookingId: r.booking_id ? String(r.booking_id) : null, serviceId: r.service_id ? String(r.service_id) : null,
    message: r.message, preferences: json(r.preferences), contact: json(r.contact_snapshot), status: r.status,
    waitingOn:r.status==='PROPOSED'?'CUSTOMER':r.status==='OPEN'?'HOUSEHOLD':null,
    reply: r.reply, repliedAt: timestamp(r.replied_at), createdAt: timestamp(r.created_at), closedAt: timestamp(r.closed_at), closedReason: r.closed_reason };
  return { ...data, token: digest(data) };
};
const complaintOf = r => { const data = { id: String(r.id), householdId: String(r.household_id), bookingId: r.booking_id ? String(r.booking_id) : null,
  subject: r.subject, description: r.description, status: r.status, resolutionNote: r.resolution_note, resolvedAt: timestamp(r.resolved_at), createdAt: timestamp(r.created_at) }; return { ...data, token: digest(data) }; };
export function createCustomerRequestService({ database, serviceService, cooperation=null, fulfillmentEnabled=false }) {
  const transaction = work => database.transaction(async c => {
    const execute = (sql, values = []) => c.execute({sql,timeout:10000},values);
    const rows = async (sql, values = []) => (await execute(sql, values))[0];
    const first = async (sql, values = []) => (await rows(sql,values))[0] ?? null;
    const insert = async (table, values) => { const columns = Object.keys(values); const [r] = await execute(`INSERT INTO ${table} (${columns.join(',')}) VALUES (${columns.map(()=>'?').join(',')})`,Object.values(values));return String(r.insertId); };
    return work({ ...createBookingQueries(c), execute, rows, first, insert });
  });
  async function actorContext(tx, auth, householdId, { acquire = false, customerId } = {}) {
    const found = await tx.householdTarget(householdId);
    if (!found) throw new AppError('NOT_FOUND');
    const { actor, users } = await lockCurrentActor(tx, auth, ['CUSTOMER','HOUSEHOLD'],[String(found.owner_user_id),...(customerId?[String(customerId)]:[])]);
    const household = await tx.household(householdId,true), at = (await tx.databaseNow()).now_at;
    if (!household || String(household.owner_user_id)!==String(found.owner_user_id)) throw new AppError('STALE_VERSION');
    const owner = String(actor.id) === String(household.owner_user_id);
    if (acquire) {
      const host = users.get(String(found.owner_user_id));
      if (owner) throw new AppError('FORBIDDEN');
      if (household.archived_at || household.approval_status!=='APPROVED' || household.visibility!=='VISIBLE' || !household.published_revision_id || host?.status!=='ACTIVE' || host?.disabled_at || host?.role!=='HOUSEHOLD') throw new AppError('NOT_FOUND');
      const revision=await tx.revision(household.published_revision_id);if(revision?.status!=='APPROVED')throw new AppError('NOT_FOUND');
    }
    return {actor,users,household,at,owner};
  }
  async function replay(tx, actor, action, body) {
    const found = await tx.idempotency(actor.id,action,body.idempotencyKey);
    if (!found) return null;
    if (found.request_hash.toLowerCase()!==digest(body)) throw new AppError('IDEMPOTENCY_CONFLICT');
    return json(found.response_body);
  }
  async function notify(tx, userId, eventKey, title, body, navigation) {
    await tx.execute('INSERT INTO notifications (user_id,event_key,event_type,title,body,navigation) VALUES (?,?,?,?,?,?)',[userId,eventKey,'CUSTOMER_REQUEST',title,body,JSON.stringify(navigation)]);
    tx.changeUser(userId, 'exchanges', 'notifications', ...(navigation.screen==='booking' ? ['bookings'] : []));
  }
  const readExchange = (tx, actorId, requestId, read) => tx.execute(
    `UPDATE notifications SET read_at=${read ? 'COALESCE(read_at, UTC_TIMESTAMP(6))' : 'NULL'} WHERE user_id=? AND event_type='CUSTOMER_REQUEST' AND event_key=?`,
    [actorId, `request:${requestId}:OPEN`],
  );
  async function audit(tx,state,entityType,entityId,action,requestId,after) {
    await tx.event({householdId:state.household.id,actor:state.actor,entityType,entityId,action,requestId,after});
  }
  async function requestContext(tx,auth,requestId) {
    const found=await tx.first('SELECT household_id,customer_user_id,booking_id FROM schedule_requests WHERE id=?',[requestId]);
    if(!found)throw new AppError('NOT_FOUND');
    const state=await actorContext(tx,auth,String(found.household_id),{customerId:found.customer_user_id});
    if(found.booking_id)await tx.booking(found.booking_id,state.household.id);
    const row=await tx.first('SELECT * FROM schedule_requests WHERE id=? FOR UPDATE',[requestId]);
    if(!state.owner&&String(row.customer_user_id)!==String(state.actor.id))throw new AppError('FORBIDDEN');
    return {...state,row};
  }
  function view(state) {
    const open=state.row.status==='OPEN',kind=state.row.request_kind;
    const allowedActions=[];
    if(open&&['SERVICE_INQUIRY','PRIVATE_SCHEDULE'].includes(kind))allowedActions.push(state.owner?'reply':'withdraw');
    if(open&&kind==='BOOKING_CHANGE'&&state.owner)allowedActions.push('reply');
    if(['PRIVATE_SCHEDULE','BOOKING_CHANGE'].includes(kind)&&['OPEN','ANSWERED','PROPOSED'].includes(state.row.status)) {
      if(state.owner)allowedActions.push('propose');else if(!allowedActions.includes('withdraw'))allowedActions.push('withdraw');
    }
    return {request:requestOf(state.row),allowedActions};
  }
  return {
    recover:recoveryMethod(transaction),
    ...proposalMethods({transaction,actorContext,requestContext,requestOf,replay,notify,audit,cooperation}),
    async expireHolds() {
      const targets=await transaction(tx=>tx.rows("SELECT DISTINCT r.id,r.household_id,r.customer_user_id,r.booking_id,h.owner_user_id FROM schedule_requests r JOIN booking_proposals p ON p.request_id=r.id JOIN households h ON h.id=r.household_id WHERE p.status='SENT' AND p.expires_at<=UTC_TIMESTAMP(6) ORDER BY r.id LIMIT 100"));
      let expired=0;
      for(const target of targets)await transaction(async tx=>{
        const ids=[...new Set([target.owner_user_id,target.customer_user_id].filter(Boolean).map(String))].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
        for(const id of ids)await tx.findUserById(id,true);
        const household=await tx.household(target.household_id,true);
        if(target.booking_id)await tx.booking(target.booking_id,target.household_id);
        const row=await tx.first('SELECT * FROM schedule_requests WHERE id=? FOR UPDATE',[target.id]),at=(await tx.databaseNow()).now_at;
        const before=row.status;await expireRequestProposals(tx,{row,at,household});
        if(before!==row.status)expired++;
      });
      return {expired};
    },
    async create(auth,input,correlationId) {
      input=parse(requestInput,input);
      return transaction(async tx=>{
        const state=await actorContext(tx,auth,input.householdId,{acquire:true}),action='CUSTOMER_REQUEST_CREATE';
        const previous=await replay(tx,state.actor,action,input);if(previous)return previous;
        if(input.serviceId){const s=(await serviceService.publicDetail(input.serviceId)).service;if(s.householdId!==input.householdId)throw new AppError('INVALID_REQUEST');}
        const count=await tx.first("SELECT COUNT(*) total FROM schedule_requests WHERE customer_user_id=? AND status IN ('OPEN','PROPOSED') AND request_kind IN ('PRIVATE_SCHEDULE','SERVICE_INQUIRY')",[state.actor.id]);
        if(Number(count.total)>=20)throw new AppError('RATE_LIMITED');
        const requestId=await tx.insert('schedule_requests',{household_id:input.householdId,customer_user_id:state.actor.id,created_by:state.actor.id,request_code:`RQ-${randomUUID()}`,request_kind:input.kind,
          service_id:input.serviceId??null,message:input.message,preferences:JSON.stringify(input.preferences),contact_snapshot:JSON.stringify(input.contact)});
        const result=view({...state,row:await tx.first('SELECT * FROM schedule_requests WHERE id=?',[requestId])});
        await audit(tx,state,'SCHEDULE_REQUEST',requestId,'CUSTOMER_REQUEST_CREATED',correlationId,{kind:input.kind});
        await notify(tx,state.household.owner_user_id,`request:${requestId}:OPEN`,'Có yêu cầu từ khách','Yêu cầu này chưa giữ chỗ. Mở yêu cầu để phản hồi.',{screen:'request',requestId,audience:'host'});
        await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),result,state.at,201);return result;
      });
    },
    async list(auth,input,{host=false}={}) {
      input=parse(z.strictObject({page:z.number().int().min(1).max(100000).default(1),pageSize:z.number().int().min(1).max(100).default(20),...(host?requestFilters:{})}).refine(validRange),input);
      return transaction(async tx=>{
        const actor=await readCurrentActor(tx,auth,host?['HOUSEHOLD']:['CUSTOMER','HOUSEHOLD']);
        let column='customer_user_id',value=actor.id;
        if(host){const h=await tx.ownedHousehold(actor.id);if(!h)throw new AppError('FORBIDDEN');column='household_id';value=h.id;}
        const needsReply=host&&input.needsReply==='true';
        const cond=[`r.${column}=?`],args=[value];
        if(needsReply) cond.push("r.status='OPEN'");
        if(needsReply||input.excludeCancellation==='true') cond.push("r.request_kind<>'BOOKING_CANCEL'");
        if(host&&input.status){cond.push('r.status=?');args.push(input.status);}
        if(host&&input.from){
          cond.push('r.created_at>=? AND r.created_at<?');
          args.push(new Date(input.from+'T00:00:00+07:00'),new Date(Date.parse(input.to+'T00:00:00+07:00')+86400000));
        }
        if(host&&input.q){
          const match='%'+input.q.replace(/[!%_]/g,c=>'!'+c)+'%';
          cond.push("(r.message LIKE ? ESCAPE '!' OR r.request_code LIKE ? ESCAPE '!' OR JSON_UNQUOTE(JSON_EXTRACT(r.contact_snapshot,'$.name')) LIKE ? ESCAPE '!')");
          args.push(match,match,match);
        }
        const where=cond.join(' AND ');
        const count=await tx.first(`SELECT COUNT(*) total FROM schedule_requests r WHERE ${where}`,args);
        const preview = host
          ? ", EXISTS (SELECT 1 FROM notifications n WHERE n.user_id=? AND n.event_key=CONCAT('request:', r.id, ':OPEN') AND n.read_at IS NULL) unread"
          : `, (SELECT p.expires_at FROM booking_proposals p WHERE p.request_id=r.id AND p.status='SENT' ORDER BY p.version DESC LIMIT 1) proposal_expires_at`;
        const result=await tx.rows(`SELECT r.*${preview} FROM schedule_requests r WHERE ${where}
          ORDER BY ${needsReply?'r.id ASC':host?"(r.status='OPEN' AND r.request_kind<>'BOOKING_CANCEL') DESC,r.id DESC":'r.id DESC'} LIMIT ${input.pageSize} OFFSET ${(input.page-1)*input.pageSize}`,
          host?[actor.id,...args]:args);
        return {items:result.map(row=>({...requestOf(row),...(host?{unread:Boolean(row.unread)}:{proposalExpiresAt:timestamp(row.proposal_expires_at)})})),total:Number(count.total),page:input.page,pageSize:input.pageSize};
      });
    },
    async get(auth,requestId) {parse(id,requestId);return transaction(async tx=>{const state=await requestContext(tx,auth,requestId);await expireRequestProposals(tx,state);state.row=await tx.first('SELECT * FROM schedule_requests WHERE id=?',[requestId]);return view(state);});},
    async unreadCount(auth) {
      return transaction(async tx => {
        const {actor} = await lockCurrentActor(tx,auth,['HOUSEHOLD']);
        const row = await tx.first("SELECT COUNT(*) total FROM notifications WHERE user_id=? AND event_type='CUSTOMER_REQUEST' AND event_key LIKE 'request:%:OPEN' AND read_at IS NULL",[actor.id]);
        return {unreadCount:Number(row.total)};
      });
    },
    async setRead(auth,requestId,read) {
      return transaction(async tx => {
        const state = await requestContext(tx,auth,requestId);
        if (!state.owner || state.actor.role !== 'HOUSEHOLD') throw new AppError('FORBIDDEN');
        await readExchange(tx,state.actor.id,requestId,read);
        return {read};
      });
    },
    async act(auth,requestId,action,input,correlationId) {
      parse(id,requestId);input=parse(action==='reply'?requestReply:requestCommand,input);
      return transaction(async tx=>{
        const state=await requestContext(tx,auth,requestId),command=`CUSTOMER_REQUEST_${action.toUpperCase()}_${requestId}`;
        const previous=await replay(tx,state.actor,command,input);if(previous)return previous;
        if(!view(state).allowedActions.includes(action))throw new AppError('INVALID_STATE');
        if(action==='reply'&&state.row.request_kind==='BOOKING_CHANGE'&&input.decision!=='DECLINED')throw new AppError('INVALID_REQUEST');
        if(requestOf(state.row).token!==input.expectedToken)throw new AppError('STALE_VERSION');
        if(action==='reply')await tx.execute('UPDATE schedule_requests SET status=?,reply=?,replied_by=?,replied_at=?,closed_at=?,closed_by=?,closed_reason=? WHERE id=?',
          [input.decision,input.reply,state.actor.id,state.at,state.at,state.actor.id,input.decision==='DECLINED'?input.reply:null,requestId]);
        else await tx.execute("UPDATE schedule_requests SET status='WITHDRAWN',closed_at=?,closed_by=?,closed_reason=? WHERE id=?",[state.at,state.actor.id,'Khách rút yêu cầu',requestId]);
        const result=view({...state,row:await tx.first('SELECT * FROM schedule_requests WHERE id=?',[requestId])});
        if (action==='reply') await readExchange(tx,state.actor.id,requestId,true);
        await audit(tx,state,'SCHEDULE_REQUEST',requestId,`CUSTOMER_REQUEST_${action.toUpperCase()}`,correlationId,{status:result.request.status});
        await notify(tx,state.owner?state.row.customer_user_id:state.household.owner_user_id,`request:${requestId}:${result.request.status}`,
          state.owner?'Hộ đã phản hồi yêu cầu':'Khách đã rút yêu cầu','Mở yêu cầu để xem nội dung. Phản hồi trao đổi không phải xác nhận booking.',{screen:'request',requestId,audience:state.owner?'customer':'host'});
        await tx.saveIdempotency(state.actor.id,command,input.idempotencyKey,digest(input),result,state.at);return result;
      });
    },
    async createComplaint(auth,input,correlationId) {
      input=parse(complaintInput,input);
      return transaction(async tx=>{
        const state=await actorContext(tx,auth,input.householdId,{acquire:!input.bookingId}),action='CUSTOMER_COMPLAINT_CREATE';
        if(state.owner)throw new AppError('FORBIDDEN');
        const previous=await replay(tx,state.actor,action,input);if(previous)return previous;
        let booking;
        if(input.bookingId){booking=await tx.booking(input.bookingId,input.householdId);if(!booking||String(booking.customer_user_id)!==String(state.actor.id))throw new AppError('FORBIDDEN');}
        const active=await tx.first("SELECT COUNT(*) total FROM complaints WHERE reported_by=? AND status IN ('OPEN','IN_REVIEW')",[state.actor.id]);
        if(Number(active.total)>=20)throw new AppError('RATE_LIMITED');
        const financial=fulfillmentEnabled&&fulfillmentPolicyOf(booking)&&booking.status!=='PENDING';
        const complaintId=financial?await openBookingDispute(tx,booking,{actorId:state.actor.id,kind:'OTHER',subject:input.subject,
          description:input.description,requestedResolution:'Khách đề nghị Admin xác minh nội dung phản ánh'}):
          await tx.insert('complaints',{household_id:input.householdId,booking_id:input.bookingId??null,reported_by:state.actor.id,subject:input.subject,description:input.description});
        if(financial){
          tx.changeUser(state.household.owner_user_id,'bookings','exchanges');
          tx.changeUser(state.actor.id,'bookings','exchanges');
          tx.changeAdmin('bookings','exchanges');
        }
        const result={complaint:complaintOf(await tx.first('SELECT * FROM complaints WHERE id=?',[complaintId]))};
        await audit(tx,state,'COMPLAINT',complaintId,'COMPLAINT_CREATED',correlationId,{bookingId:input.bookingId??null});
        await tx.saveIdempotency(state.actor.id,action,input.idempotencyKey,digest(input),result,state.at,201);return result;
      });
    },
    async complaints(auth,input,{admin=false}={}) {
      input=parse(z.strictObject({page:z.number().int().min(1).max(100000).default(1),pageSize:z.number().int().min(1).max(100).default(20)}),input);
      return transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,admin?['ADMIN']:['CUSTOMER','HOUSEHOLD']);
        const where=admin?'':'WHERE reported_by=?',values=admin?[]:[actor.id];
        const count=await tx.first(`SELECT COUNT(*) total FROM complaints ${where}`,values);
        const rows=await tx.rows(`SELECT * FROM complaints ${where} ORDER BY id DESC LIMIT ${input.pageSize} OFFSET ${(input.page-1)*input.pageSize}`,values);
        return {items:rows.map(complaintOf),total:Number(count.total),...input};
      });
    },
    async complaint(auth,complaintId,{admin=false}={}) {
      parse(id,complaintId);return transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,admin?['ADMIN']:['CUSTOMER','HOUSEHOLD']);
        const row=await tx.first('SELECT * FROM complaints WHERE id=?',[complaintId]);
        if(!row||(!admin&&String(row.reported_by)!==String(actor.id)))throw new AppError('NOT_FOUND');return {complaint:complaintOf(row)};
      });
    },
    async resolveComplaint(auth,complaintId,input,correlationId) {
      parse(id,complaintId);input=parse(complaintCommand,input);
      return transaction(async tx=>{
        const {actor}=await lockCurrentActor(tx,auth,['ADMIN']),action=`COMPLAINT_RESOLVE_${complaintId}`,at=(await tx.databaseNow()).now_at;
        const previous=await replay(tx,actor,action,input);if(previous)return previous;
        const row=await tx.first('SELECT * FROM complaints WHERE id=? FOR UPDATE',[complaintId]);if(!row)throw new AppError('NOT_FOUND');
        if(fulfillmentEnabled&&await tx.disputeByComplaint(complaintId))throw new AppError('BOOKING_DISPUTED');
        if(complaintOf(row).token!==input.expectedToken)throw new AppError('STALE_VERSION');
        if(!['OPEN','IN_REVIEW'].includes(row.status)||row.status===input.status)throw new AppError('INVALID_STATE');
        await tx.execute('UPDATE complaints SET status=?,handled_by=?,resolution_note=?,resolved_at=? WHERE id=?',[input.status,actor.id,input.resolutionNote,input.status==='IN_REVIEW'?null:at,complaintId]);
        const result={complaint:complaintOf(await tx.first('SELECT * FROM complaints WHERE id=?',[complaintId]))};
        await tx.event({householdId:row.household_id,actor,entityType:'COMPLAINT',entityId:complaintId,action:'COMPLAINT_UPDATED',requestId:correlationId,after:{status:input.status}});
        await notify(tx,row.reported_by,`complaint:${complaintId}:${input.status}`,'Phản ánh đã có cập nhật','Mở phản ánh để xem kết quả xử lý.',{screen:'complaint',complaintId});
        await tx.saveIdempotency(actor.id,action,input.idempotencyKey,digest(input),result,at);return result;
      });
    },
  };
}

export function createCustomerRequestRouter(service,authService) {
  const router=Router(),auth=authenticate(authService),customer=requireRoles('CUSTOMER','HOUSEHOLD'),host=requireRoles('HOUSEHOLD'),admin=requireRoles('ADMIN');
  const cache=(_req,res,next)=>{res.set('Cache-Control','no-store');next();};
  const params=z.strictObject({id});
  router.get('/households/me/schedule-requests/unread-count',cache,auth,host,async(_req,res)=>sendSuccess(res,await service.unreadCount(res.locals.auth)));
  router.put('/households/me/schedule-requests/:id/read-state',cache,auth,host,validate({params,body:z.strictObject({read:z.boolean()})}),async(_req,res)=>sendSuccess(res,await service.setRead(res.locals.auth,res.locals.validated.params.id,res.locals.validated.body.read)));
  router.get('/me/operations/:key',cache,auth,customer,validate({params:z.strictObject({key}),query:recoveryQuery}),async(_req,res)=>sendSuccess(res,await service.recover(res.locals.auth,res.locals.validated.params.key,res.locals.validated.query)));
  for(const [base,guard,isHost]of [['/schedule-requests',customer,false],['/households/me/schedule-requests',host,true]]) {
    router.get(base,cache,auth,guard,validate({query:isHost?hostRequestList:paginationSchema}),async(_req,res)=>sendSuccess(res,await service.list(res.locals.auth,res.locals.validated.query,{host:isHost})));
    router.get(`${base}/:id`,cache,auth,guard,validate({params}),async(_req,res)=>sendSuccess(res,await service.get(res.locals.auth,res.locals.validated.params.id)));
  }
  router.post('/schedule-requests',cache,auth,customer,validate({body:requestInput}),async(_req,res)=>sendSuccess(res,await service.create(res.locals.auth,res.locals.validated.body,res.locals.requestId),{status:201}));
  router.post('/schedule-requests/:id/withdraw',cache,auth,customer,validate({params,body:requestCommand}),async(_req,res)=>sendSuccess(res,await service.withdrawRequest(res.locals.auth,res.locals.validated.params.id,res.locals.validated.body,res.locals.requestId)));
  router.post('/bookings/:id/change-requests',cache,auth,customer,validate({params,body:changeRequestInput}),async(_req,res)=>sendSuccess(res,await service.createChangeRequest(res.locals.auth,res.locals.validated.params.id,res.locals.validated.body,res.locals.requestId),{status:201}));
  router.post('/households/me/bookings/:id/change-requests',cache,auth,host,validate({params,body:changeRequestInput}),async(_req,res)=>sendSuccess(res,await service.createChangeRequest(res.locals.auth,res.locals.validated.params.id,res.locals.validated.body,res.locals.requestId,{host:true}),{status:201}));
  for(const [base,guard]of [['/schedule-requests',customer],['/households/me/schedule-requests',host]])router.get(`${base}/:id/proposals`,cache,auth,guard,validate({params}),async(_req,res)=>sendSuccess(res,await service.proposals(res.locals.auth,res.locals.validated.params.id)));
  router.post('/households/me/schedule-requests/:id/proposals/quote',cache,auth,host,validate({params,body:proposalQuoteInput}),async(_req,res)=>sendSuccess(res,await service.quoteProposal(res.locals.auth,res.locals.validated.params.id,res.locals.validated.body)));
  router.post('/households/me/schedule-requests/:id/proposals',cache,auth,host,validate({params,body:proposalSendInput}),async(_req,res)=>sendSuccess(res,await service.sendProposal(res.locals.auth,res.locals.validated.params.id,res.locals.validated.body,res.locals.requestId),{status:201}));
  for(const decision of ['accept','reject'])router.post(`/booking-proposals/:id/${decision}`,cache,auth,customer,validate({params,body:proposalDecision}),async(_req,res)=>sendSuccess(res,await service.decideProposal(res.locals.auth,res.locals.validated.params.id,decision,res.locals.validated.body,res.locals.requestId)));
  for(const [action,base,guard,schema]of [['reply','/households/me/schedule-requests',host,requestReply]]) {
    router.post(`${base}/:id/${action}`,cache,auth,guard,validate({params,body:schema}),async(_req,res)=>sendSuccess(res,await service.act(res.locals.auth,res.locals.validated.params.id,action,res.locals.validated.body,res.locals.requestId)));
  }
  for(const [base,guard,isAdmin]of [['/complaints',customer,false],['/admin/complaints',admin,true]]) {
    router.get(base,cache,auth,guard,validate({query:paginationSchema}),async(_req,res)=>sendSuccess(res,await service.complaints(res.locals.auth,res.locals.validated.query,{admin:isAdmin})));
    router.get(`${base}/:id`,cache,auth,guard,validate({params}),async(_req,res)=>sendSuccess(res,await service.complaint(res.locals.auth,res.locals.validated.params.id,{admin:isAdmin})));
  }
  router.post('/complaints',cache,auth,customer,validate({body:complaintInput}),async(_req,res)=>sendSuccess(res,await service.createComplaint(res.locals.auth,res.locals.validated.body,res.locals.requestId),{status:201}));
  router.post('/admin/complaints/:id/resolve',cache,auth,admin,validate({params,body:complaintCommand}),async(_req,res)=>sendSuccess(res,await service.resolveComplaint(res.locals.auth,res.locals.validated.params.id,res.locals.validated.body,res.locals.requestId)));
  return router;
}
