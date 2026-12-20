import mysql from 'mysql2/promise';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {digest} from '../backend/src/services/models.js';
import {LOCAL_TEST_URL,testDatabaseOptions,isTestSchema} from '../backend/test/support/config.js';
const out=join(process.argv[2],'evidence'), mediaCache=new URL('./task2-public-media/',import.meta.url);
await mkdir(mediaCache,{recursive:true});
const db=await mysql.createConnection(testDatabaseOptions({NODE_ENV:'test',TEST_DATABASE_URL:LOCAL_TEST_URL}));
const select=async(sql,params=[]) => (await db.execute(sql,params))[0];
const dump=(name,data)=>writeFile(join(out,name),JSON.stringify(data,null,2)+'\n');
const safeNumber=v=>Number(v??0);
const api='http://127.0.0.1:5097/api/v1';
const aggregate={};
const registry=JSON.parse(await readFile(new URL('../frontend/mobile-app/tourism_ui/assets/vietnam-addresses.json',import.meta.url),'utf8'));
const values=registry.provinces.flatMap(province=>province.wards);
const provinceCount=registry.provinces.length;
const localities={provinceCount,wardCount:values.length,metadataKeys:Object.keys(registry).filter(k=>k!=='provinces'), metadata:Object.fromEntries(Object.entries(registry).filter(([k,v])=>k!=='provinces'&&typeof v==='string')),uniqueProvinceCodes:new Set(registry.provinces.map(x=>x.code)).size,uniqueWardCodes:new Set(values.map(x=>x[0])).size};
try{
 const candidates=await select("SELECT TABLE_SCHEMA AS name FROM information_schema.TABLES WHERE TABLE_NAME='users' AND TABLE_SCHEMA LIKE 'ctp_test_%'");
 const matches=[];
 for(const {name} of candidates){
   if(isTestSchema(name)&&Number((await select('SELECT COUNT(*) n FROM '+mysql.escapeId(name)+'.users WHERE email=?',['khach1.nepdemo@example.invalid']))[0].n)===1)matches.push(name);
 }
 if(matches.length!==1)throw Error('Isolated NepQuality demo is not uniquely identifiable');
 await db.changeUser({database:matches[0]});
 await db.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
 const bucket=async(sql,args=[])=> (await select(sql,args)).map(x=>({...x,n:Number(x.n)}));
 aggregate.clock=(await select("SELECT DATE_FORMAT(UTC_TIMESTAMP(),'%Y-%m-%dT%H:%i:%sZ') AS utc"))[0].utc;
 aggregate.administrativeAsset=localities;
 aggregate.users=await bucket("SELECT role,status,CASE WHEN email LIKE '%.nepdemo@example.invalid' THEN 'NEPQUALITY' WHEN email LIKE '%@example.invalid' THEN 'ISOLATED_HARNESS_OR_PROBE' ELSE 'OTHER_SYNTHETIC_UNKNOWN' END origin,COUNT(*) n FROM users GROUP BY role,status,origin ORDER BY role,status,origin");
 aggregate.households=await bucket("SELECT approval_status approval,visibility,archived_at IS NOT NULL archived,COUNT(*) n FROM households GROUP BY 1,2,3");
 aggregate.catalogCategories=await bucket("SELECT kind,code,name,is_active active,COUNT(*) n FROM categories GROUP BY 1,2,3,4");
 aggregate.revisions=await bucket("SELECT content_type contentType,status,schema_version schemaVersion,COUNT(*) n FROM content_revisions GROUP BY 1,2,3 ORDER BY 1,2,3");
 aggregate.offers=await bucket("SELECT pricing_type pricing,participation_mode participation,COALESCE(terms->>'$.meal_mode','NO_MEAL') mealMode,is_active active,COUNT(*) n FROM service_offers GROUP BY 1,2,3,4 ORDER BY 1,2,3");
 aggregate.mealItems=await select("SELECT COUNT(*) AS offers,SUM(COALESCE(JSON_LENGTH(addons,'$.items'),0)) AS menuEntries,SUM(JSON_LENGTH(JSON_EXTRACT(addons,'$.items[*].name'))) AS namedEntries FROM service_offers WHERE terms->>'$.meal_mode'='MENU'");
 aggregate.serviceProfile=await bucket("SELECT CASE WHEN EXISTS(SELECT 1 FROM service_offers o WHERE o.service_id=s.id AND o.is_active AND o.terms->>'$.meal_mode' IN ('MENU','HOST_CHOICE')) THEN 'MEALS' WHEN EXISTS(SELECT 1 FROM service_offers o WHERE o.service_id=s.id AND o.is_active AND o.pricing_type='FIXED_PACKAGE') THEN 'FIXED_PACKAGE' WHEN cat.code LIKE 'NEP_SHOW_%' THEN 'GENERIC_CATEGORY_NON_MEAL' ELSE 'OTHER' END uiBasis,CASE WHEN r.title LIKE '%(demo)' THEN 'NEPQUALITY' ELSE 'ISOLATED_PROBE' END origin,COUNT(*) n FROM services s LEFT JOIN content_revisions r ON r.id=s.published_revision_id LEFT JOIN categories cat ON cat.id=s.category_id GROUP BY 1,2");
 aggregate.slots=await bucket("SELECT sales_status sales,readiness_status readiness,visibility,archived_at IS NOT NULL archived,starts_at>UTC_TIMESTAMP() isFuture,COUNT(*) n FROM service_slots GROUP BY 1,2,3,4,5");
 aggregate.slotWindows=(await select("SELECT DATE_FORMAT(MIN(starts_at),'%Y-%m-%dT%H:%i:%sZ') firstUtc,DATE_FORMAT(MAX(ends_at),'%Y-%m-%dT%H:%i:%sZ') lastUtc,SUM(starts_at BETWEEN UTC_TIMESTAMP() AND TIMESTAMPADD(DAY,30,UTC_TIMESTAMP())) startsIn30Days,SUM(starts_at>TIMESTAMPADD(DAY,30,UTC_TIMESTAMP())) startsBeyond30Days FROM service_slots"))[0];
 aggregate.bookingStates=await bucket("SELECT source,status,SUM(status='PENDING' AND hold_expires_at<=UTC_TIMESTAMP()) staleHold,COUNT(*) n FROM bookings GROUP BY 1,2 ORDER BY 1,2");
 aggregate.seedBookingMatches=[];
 const key=(...parts)=>createHash('sha256').update(parts.join(':')).digest('hex').slice(0,32);
 const seedHouseholds=await select("SELECT h.id FROM households h JOIN users u ON u.id=h.owner_user_id WHERE u.email LIKE '%.nepdemo@example.invalid' ORDER BY h.id");
 const guests=await select("SELECT id FROM users WHERE email IN ('khach1.nepdemo@example.invalid','khach2.nepdemo@example.invalid','khach3.nepdemo@example.invalid') ORDER BY email");
 const seedCodes=[];
 for(const [idx,{id}] of seedHouseholds.entries()){
   for(const [shift,scenario] of ['Gói giỏ phòng + ăn + trải nghiệm','Gói trọn nhóm'].entries()){
     const bookingCode='BK-'+digest({customerId:String(guests[(idx+shift)%guests.length].id),key:key(id,scenario)}).slice(0,32);
     const [found]=await select("SELECT id,source,status FROM bookings WHERE household_id=? AND booking_code=?",[id,bookingCode]);
     if(found)seedCodes.push(String(found.id));
     aggregate.seedBookingMatches.push({household:'HOUSEHOLD-'+String(idx+1).padStart(2,'0'),scenario,matched:Boolean(found),
       ...(found?{source:found.source,status:found.status}:{})});
   }
 }
 if(seedCodes.length){
   const markers=seedCodes.map(()=>'?').join(',');
   aggregate.additionalBookings=await bucket("SELECT source,status,COUNT(*) n FROM bookings WHERE id NOT IN ("+markers+") GROUP BY source,status",seedCodes);
 }
 aggregate.openCancellation=(await select("SELECT COUNT(DISTINCT booking_id) n FROM schedule_requests WHERE request_kind='BOOKING_CANCEL' AND status='OPEN'"))[0];
 aggregate.itemKinds=await bucket("SELECT kind,pricing_type pricing,outcome,COUNT(*) n FROM booking_items GROUP BY 1,2,3");
 aggregate.financeEntries=await bucket('SELECT entry_type entryType,SUM(amount_vnd) vnd,COUNT(*) n FROM financial_entries GROUP BY 1');
 aggregate.receipts=await bucket('SELECT source,provider,disposition,COUNT(*) n FROM payment_receipts GROUP BY 1,2,3 ORDER BY 1,2,3');
 aggregate.claims=await bucket('SELECT purpose,COUNT(*) n FROM payment_claims GROUP BY purpose');
 aggregate.cooperation=await bucket('SELECT operation_status operation,IF(payout_verified_at IS NULL,0,1) payoutVerified,COUNT(*) n FROM cooperation_profiles GROUP BY 1,2');
 aggregate.geo=[];
 aggregate.entityList=[];
 const roots={'HOUSEHOLD':['households','household_profile_id'],'PLACE':['places','place_id'],'ROOM':['rooms','room_id'],'SERVICE':['services','service_id'],'PRODUCT':['local_products','product_id'],'ARTICLE':['cultural_articles','article_id']};
 for(const [kind,[table,revisionKey]] of Object.entries(roots)){
   const rows=await select("SELECT t.id, r.id AS revisionId,r.title,COALESCE(CHAR_LENGTH(TRIM(r.body)),0) AS descriptionLength,COALESCE(JSON_KEYS(r.details),JSON_ARRAY()) AS detailKeys,"+
     "(JSON_TYPE(r.details->'$.address')='STRING' AND CHAR_LENGTH(TRIM(r.details->>'$.address'))>0) AS hasAddress,"+
     "(JSON_TYPE(r.details->'$.locality')='STRING' AND CHAR_LENGTH(TRIM(r.details->>'$.locality'))>0) AS hasLocality,"+
     "(JSON_TYPE(r.details->'$.latitude') IN ('DOUBLE','INTEGER','DECIMAL') AND JSON_TYPE(r.details->'$.longitude') IN ('DOUBLE','INTEGER','DECIMAL')) AS hasGeo,"+
     "(JSON_TYPE(r.details->'$.coordinates.latitude') IN ('DOUBLE','INTEGER','DECIMAL') AND JSON_TYPE(r.details->'$.coordinates.longitude') IN ('DOUBLE','INTEGER','DECIMAL')) AS hasNestedGeo,(COALESCE(JSON_TYPE(r.details->'$.map_url')='STRING' OR JSON_TYPE(r.details->'$.mapUrl')='STRING',0) AND CHAR_LENGTH(TRIM(COALESCE(r.details->>'$.map_url',r.details->>'$.mapUrl','')))>0) AS hasMapUrl,"+
     "(SELECT COUNT(*) FROM revision_media m WHERE m.revision_id=r.id AND m.sort_order<>12) AS mediaCount "+
     "FROM "+table+" t LEFT JOIN content_revisions r ON r.id=t.published_revision_id ORDER BY t.id");
   const aliases=new Map();
   for(const [idx,row] of rows.entries()){
     const alias=kind+'-'+String(idx+1).padStart(2,'0');
     aliases.set(String(row.id),alias);
     const demo=typeof row.title==='string'&&row.title.endsWith('(demo)');
     aggregate.entityList.push({kind,alias,origin:demo?'NEPQUALITY':'ISOLATED_PROBE',...(demo?{title:row.title}:{}),published:row.revisionId!==null,
       descriptionLength:Number(row.descriptionLength),detailKeys:row.detailKeys,hasAddress:Boolean(Number(row.hasAddress)),hasLocality:Boolean(Number(row.hasLocality)),
       hasCoordinates:Boolean(Number(row.hasGeo))||Boolean(Number(row.hasNestedGeo)),hasMapUrl:Boolean(Number(row.hasMapUrl)),publishedMediaRows:Number(row.mediaCount)});
   }
   const collisions=await bucket("SELECT COUNT(*) n FROM "+table+" t JOIN content_revisions r ON r.id=t.published_revision_id GROUP BY LOWER(TRIM(r.title)) HAVING COUNT(*)>1");
   aggregate.geo.push({kind,duplicateTitleClusters:collisions.map(x=>x.n)});
 }
 aggregate.placesPerHousehold=(await select('SELECT COUNT(p.id) places,SUM(p.published_revision_id IS NOT NULL) hasPublished FROM households h LEFT JOIN places p ON p.household_id=h.id AND p.archived_at IS NULL GROUP BY h.id ORDER BY h.id')).map((row,index)=>({household:'HOUSEHOLD-'+String(index+1).padStart(2,'0'),places:Number(row.places),published:safeNumber(row.hasPublished)}));
 aggregate.integrity=(await select("SELECT "+
    "(SELECT COUNT(*) FROM rooms x LEFT JOIN places p ON p.id=x.place_id AND p.household_id=x.household_id WHERE x.place_id IS NOT NULL AND p.id IS NULL) badRoomVenue,"+
    "(SELECT COUNT(*) FROM services x LEFT JOIN places p ON p.id=x.default_place_id AND p.household_id=x.household_id WHERE x.default_place_id IS NOT NULL AND p.id IS NULL) badServiceVenue,"+
    "(SELECT COUNT(*) FROM service_slots x LEFT JOIN places p ON p.id=x.place_id AND p.household_id=x.household_id WHERE x.place_id IS NOT NULL AND p.id IS NULL) badSlotVenue,"+
    "(SELECT COUNT(*) FROM bookings x LEFT JOIN reservation_sets rs ON rs.id=x.current_reservation_set_id AND rs.booking_id=x.id WHERE x.current_reservation_set_id IS NOT NULL AND rs.id IS NULL) badCurrentSet,"+
    "(SELECT COUNT(*) FROM services s WHERE NOT EXISTS(SELECT 1 FROM service_offers o WHERE o.service_id=s.id AND o.household_id=s.household_id AND o.is_active)) noActiveOffer,"+
    "(SELECT COUNT(*) FROM services s WHERE s.published_revision_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM service_slots x JOIN slot_offers so ON so.slot_id=x.id AND so.is_enabled JOIN service_offers o ON o.id=so.offer_id AND o.is_active WHERE x.service_id=s.id AND x.archived_at IS NULL AND x.visibility='PUBLIC' AND x.sales_status='OPEN' AND x.readiness_status='CONFIRMED' AND x.starts_at BETWEEN UTC_TIMESTAMP() AND TIMESTAMPADD(DAY,30,UTC_TIMESTAMP()))) noOpenIn30Days,"+
    "(SELECT COUNT(*) FROM service_slots x JOIN services s ON s.id=x.service_id WHERE TIMESTAMPDIFF(MINUTE,x.starts_at,x.ends_at)<>s.default_duration_minutes) slotDifferentFromServiceDefault,"+
    "(SELECT COUNT(*) FROM rooms WHERE nightly_price_vnd<=0) zeroRoomPrice,"+
    "(SELECT COUNT(*) FROM service_offers WHERE unit_price_vnd<=0 AND COALESCE(terms->>'$.meal_mode','')<>'MENU') zeroNonMenuOffer,"+
    "(SELECT COUNT(*) FROM service_offers WHERE unit_price_vnd=0 AND terms->>'$.meal_mode'='MENU') zeroMenuBasePrice"))[0];
 aggregate.priceRanges=(await select("SELECT (SELECT MIN(nightly_price_vnd) FROM rooms) minRoom,(SELECT MAX(nightly_price_vnd) FROM rooms) maxRoom,(SELECT MIN(unit_price_vnd) FROM service_offers WHERE unit_price_vnd>0) minPositiveOffer,(SELECT MAX(unit_price_vnd) FROM service_offers) maxOffer,(SELECT MIN(reference_price_vnd) FROM local_products) minProduct,(SELECT MAX(reference_price_vnd) FROM local_products) maxProduct"))[0];
 aggregate.mediaRows=await bucket("SELECT r.content_type kind,r.status,m.storage_provider provider,m.mime_type mime,SUM(m.size_bytes) bytes,COUNT(*) n,COUNT(DISTINCT m.object_key) uniqueObjectKeys FROM revision_media m JOIN content_revisions r ON r.id=m.revision_id GROUP BY 1,2,3,4 ORDER BY 1,2,3,4");
 const uploads=await select("SELECT m.object_key,r.content_type kind,m.mime_type mimeType,m.size_bytes storedBytes,m.sort_order sortOrder,m.is_cover isCover,r.status revisionStatus FROM revision_media m JOIN content_revisions r ON r.id=m.revision_id ORDER BY m.id");
 await db.rollback();
 const byMedia=[];
 for(const [idx,row] of uploads.entries()){
   const {object_key,...safe}=row;
   const alias='upload-'+String(idx+1).padStart(3,'0');
   const resp=await fetch(api+'/media/'+encodeURIComponent(object_key),{redirect:'error',signal:AbortSignal.timeout(5000)}).catch(()=>null);
   let health={httpStatus:resp?.status??null};
   if(resp?.ok){
     const bytes=Buffer.from(await resp.arrayBuffer());
     const digest=createHash('sha256').update(bytes).digest('hex');
     await writeFile(new URL(digest,mediaCache),bytes);
     health={...health,sha256:digest,actualBytes:bytes.length};
   }
   byMedia.push({alias,...safe,...health});
 }
 const publicCatalog={};
 for(const route of ['households','places','rooms','services','products','home-banners','articles', 'households/1/reviews']){
   const resp=await fetch(api+'/public/'+route,{signal:AbortSignal.timeout(6000)});
   const json=await resp.json().catch(()=>null);
   const data=json?.data;
   publicCatalog[route]={http:resp.status,total:data?.total??null,countInResponse:data?.items?.length??(Array.isArray(data)?data.length:null)};
 }
 aggregate.publicCatalog=publicCatalog;
 await dump('inventory.json',aggregate);
 await dump('media-demo-network.json',byMedia);
 await dump('sample-sanitized.json',{label:'Mẫu chiếu từ dữ liệu tổng hợp, bí danh theo loại và thứ tự PK; không thể dùng để ghi dữ liệu',catalog:aggregate.entityList.filter(x=>x.origin==='NEPQUALITY').filter((row,i,all)=>all.findIndex(x=>x.kind===row.kind)===i),bookingStateAndItemExamples:{buckets:aggregate.bookingStates,items:aggregate.itemKinds},priceRanges:aggregate.priceRanges,cooperation:aggregate.cooperation});
 console.log(JSON.stringify({clock:aggregate.clock,localities,states:aggregate.bookingStates,quality:aggregate.integrity,publicCatalog,mediaHttp:byMedia.reduce((all,row)=>(all[row.httpStatus]=(all[row.httpStatus]??0)+1,all),{})},null,2));
}finally{await db.rollback();await db.end();}
