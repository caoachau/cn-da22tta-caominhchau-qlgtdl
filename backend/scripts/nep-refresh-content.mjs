import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { AVATAR_POSITION } from '../src/content/images.js';
import { encodeOffer, snapshotOf } from '../src/services/models.js';
import { offerConfigSchema, serviceProfileSchema } from '../src/services/schemas.js';
import { encodeProfile, encodeTerms } from '../src/rooms/models.js';
import { roomCreateSchema } from '../src/rooms/schemas.js';

export const dataset = 'NEP27';
export const startDay = '2026-12-29';
export const endDay = '2027-02-28';
export const endExclusive = '2027-03-01';
const demoNotice = 'Nội dung minh họa dùng để trình diễn Nếp. Địa điểm, liên hệ và hình ảnh chưa được xác minh là cơ sở kinh doanh.';
const source = new URL('../../task2-data-implementation/data-prepared.json', import.meta.url);
export const data = JSON.parse(await readFile(source, 'utf8'));
const addPlace = (household,code,title,body) => {
  const original = data.places.find(place=>place.household===household);
  data.places.push({ ...original,code,publicState:'APPROVED',
    payloadDraft:{ ...original.payloadDraft,title,body } });
};
addPlace('H03','H03-P03','Hiên phân loại trái theo mùa',
  'Bàn nhỏ dưới mái che dùng để xếp và so sánh trái theo độ chín. Nhóm có thể rửa tay trước khi chạm vào mẫu.');
addPlace('H05','H05-P03','Góc nghỉ ở Sân Lúa',
  'Khách tập trung dưới mái hiên trước khi đi quanh sân. Có chỗ ngồi cho người cần nghỉ giữa chặng.');
for (const [household,code,place,title,maxGuests,price,body] of [
  ['H03','H03-R03','H03-P01','Phòng đôi cạnh giàn cây',2,425000,'Phòng hai người có cửa sổ nhìn ra lối vườn và một bàn nhỏ để đặt đồ.'],
  ['H05','H05-R03','H05-P01','Phòng gia đình bên sân',4,690000,'Phòng cho gia đình có hai chỗ ngủ, lối vào từ sân và góc để hành lý riêng.'],
]) {
  const original = data.rooms.find(room=>room.household===household) ?? data.rooms[0];
  if (!data.rooms.some(room=>room.code===code)) data.rooms.push({
    ...original,household,code,place,payloadDraft:{ ...original.payloadDraft,title,body,maxGuests,nightlyPriceVnd:price },
  });
}
for (const [household,code,title,price,unit,photo,body] of [
  ['H03','H03-PR04','Mật ong lọ nhỏ',125000,'lọ',903,'Mật ong đóng lọ nhỏ để khách dễ mang về. Hỏi hộ về ngày đóng lọ và nguồn mật của từng mẻ.'],
  ['H05','H05-PR04','Dừa xiêm ướp mát',30000,'trái',902,'Dừa chặt tại chỗ khi khách ghé sân. Hỏi trước nếu nhóm muốn chuẩn bị nhiều trái.'],
  ['H08','H08-PR04','Giỏ trái cây theo mùa',95000,'giỏ',901,'Giỏ nhỏ gồm vài loại trái đang có. Thành phần và cân nặng thay đổi theo đợt, hỏi hộ trước khi ghé.'],
]) {
  data.products.push({household,code,publicState:'APPROVED',categoryCode:'N2_LOCAL_FOOD',photo,
    payloadDraft:{title,body,details:{referencePriceVnd:price,priceUnit:unit}}});
}
const photoSources = JSON.parse(await readFile(new URL('../../showcase/photo-sources.json', import.meta.url), 'utf8'));
const photoRoots = [
  new URL('../../.cache/nep-showcase/2026-12-28/attributed-assets/', import.meta.url),
  new URL('../../.cache/tra-vinh-diverse-photos/', import.meta.url),
];
const pools = {
  household: [2, 5, 6, 158, 159, 164, 25, 3, 93],
  place: [158, 3, 6, 5, 25, 2, 93, 159, 164],
  room: [165, 166, 167, 168, 127, 44, 164],
  dining: [155, 151, 55, 129, 147, 148, 65, 46, 59],
  garden: [25, 158, 159, 2, 5, 3],
  craft: [103, 108, 74, 68, 70],
  bike: [157],
  river: [3, 93, 5, 6],
  product: [68, 70, 74, 103, 108, 901, 902, 903],
  article: [2, 5, 6, 158, 159, 25, 3, 93, 157, 103, 108],
};
export const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
export const cleanTitle = value => value.replace(/\s*\((?:demo|test|mô phỏng)\)\s*$/iu, '').trim();
const cleanBody = value => value
  .replace(/\n*\s*Nội dung mô phỏng Nếp\. dùng cho trình diễn\./giu, '')
  .replace(/\n[^\n]*(?:nguồn ảnh|giấy phép)\s*:[^\n]*/giu, '').trim();
const prose = body => [cleanBody(body), demoNotice].filter(Boolean).join('\n\n');
const prefix = code => `${dataset}-${code}`;
const keyOf = code => `${code.toLowerCase()}@nep-refresh.example.invalid`;
export const demoAccounts = [
  ...data.households.map(h => ({ code: h.code, role: h.publicState === 'APPROVED' ? 'HOUSEHOLD' : 'CUSTOMER', name: cleanTitle(h.payloadDraft.title) })),
  ...[
    'Nguyễn Minh Anh', 'Trần Quốc Huy', 'Lê Hoàng Nam', 'Phạm Ngọc Hà',
    'Nguyễn Thảo Vy', 'Võ Minh Tuấn', 'Trần Thanh Mai', 'Lê Gia Bảo',
    'Đặng Bảo Ngân', 'Phan Anh Khoa', 'Hồ Hà Linh', 'Lý Bảo Châu',
    'Dương Khánh An', 'Trương Gia Hân', 'Vương Ngọc Nhi', 'Mai Thanh Tùng',
  ].map((name, i) => ({ code: `G${i + 1}`, role: 'CUSTOMER', name })),
].map(row => ({ ...row, email: keyOf(row.code) }));

function photoKey(digest) {
  return [digest.slice(0,8), digest.slice(8,12), digest.slice(12,16), digest.slice(16,20), digest.slice(20,32)].join('-') + '.webp';
}

export async function preparePhotos(mediaDir) {
  const prepared = new Map();
  await mkdir(mediaDir, { recursive: true });
  for (const number of new Set(Object.values(pools).flat())) {
    const attribution = photoSources[number];
    assert(attribution?.author && attribution.license && attribution.url);
    let original;
    for (const root of photoRoots) {
      original = await readFile(new URL(number + '.jpg', root)).catch(error => {
        if (error.code !== 'ENOENT') throw error;
      });
      if (original) break;
    }
    if (!original) continue;
    const bytes = await sharp(original).rotate().resize(1152, 880, { fit:'inside', withoutEnlargement:true })
      .webp({ quality:79 }).toBuffer();
    const digest = sha256(bytes);
    const key = photoKey(digest);
    const file = join(mediaDir, key);
    try { await writeFile(file, bytes, { flag:'wx' }); }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      assert.equal(sha256(await readFile(file)), digest, 'Media name collision');
    }
    prepared.set(number, {
      key, size:bytes.length, digest, subject:attribution.title, author:attribution.author,
      license:attribution.license, licenseUrl:attribution.licenseUrl, source:attribution.url,
    });
  }
  for (const [pool, ids] of Object.entries(pools)) {
    assert(ids.some(id => prepared.has(id)), 'No local licensed photo for ' + pool);
  }
  return prepared;
}

function photoGroup(section, item) {
  if (section === 'products') return /thủ công|đan|lót|khung|sợi/i.test(item.payloadDraft.title) ? 'craft' : 'product';
  if (section !== 'services') return { households:'household', places:'place', rooms:'room', articles:'article' }[section];
  if (item.plannedGroup === 'DINING') return 'dining';
  const title = item.payloadDraft.title;
  if (/xe đạp|đạp xe/i.test(title)) return 'bike';
  if (/dệt|đan|thủ công|gói bánh|làm bánh/i.test(title)) return 'craft';
  if (/sông|bến|biển|xuồng/i.test(title)) return 'river';
  return 'garden';
}

export function days() {
  const values = [];
  for (let date = Date.parse(startDay); date <= Date.parse(endDay); date += 86400000) {
    values.push(new Date(date).toISOString().slice(0, 10));
  }
  return values;
}

function exactProfile({ title, body, details, ...rest }, overrides) {
  return { ...rest, title:cleanTitle(title), body:prose(body), details, ...overrides };
}

export async function seedContent(db, options) {
  const { rows, first, insert, execute } = db;
  const { admin, passwords, photos } = options;
  const ids = new Map();
  const usedPhotos = new Map();
  const photoCursors = new Map();
  const timestamp = new Date();
  const status = x => x === 'APPROVED' ? 'VISIBLE' : 'HIDDEN';

  async function account(a) {
    let existing = await first('SELECT id,role FROM users WHERE email=? FOR UPDATE', [a.email]);
    if (!existing) {
      assert(passwords[a.email]?.passwordHash, 'Missing password hash');
      existing = { id:await insert('users', { email:a.email, display_name:a.name, role:a.role,
        password_hash:passwords[a.email].passwordHash, updated_at:timestamp }) };
    } else {
      assert(passwords[a.email]?.reused, 'Account was not provisioned by this dataset');
      assert.equal(existing.role, a.role, 'Existing demo account role changed');
    }
    ids.set(a.code, { owner:existing.id });
  }

  async function category(kind, code, name) {
    const current = await first('SELECT id,kind,is_active FROM categories WHERE code=? AND kind=?', [code,kind]);
    if (current) {
      assert.equal(Number(current.is_active), 1, 'Catalog category inactive: ' + code);
      return current.id;
    }
    return insert('categories', { kind, code, name, is_active:1 });
  }
  const categories = new Map();
  for (const { payloadDraft } of data.categories) {
    const { kind,code,name } = payloadDraft;
    categories.set(code, await category(kind, code, name));
  }
  const dining = await category('SERVICE','CUISINE','Ẩm thực và đặt món');
  const rental = await category('SERVICE','EQUIPMENT_RENTAL','Thuê phương tiện và dụng cụ');

  async function newRoot(table, code, fields, match = 'code') {
    const previous = await first('SELECT * FROM ?? WHERE ??=? FOR UPDATE', [table,match,prefix(code)]);
    if (previous) {
      for (const k of ['owner_user_id','household_id','author_user_id'].filter(k => fields[k] != null)) {
        assert.equal(String(previous[k]), String(fields[k]), 'Demo owner mismatch: ' + code);
      }
      return { id:String(previous.id), fresh:false };
    }
    return { id:await insert(table, { ...fields, [match]:prefix(code) }), fresh:true };
  }

  function pick(pool, count) {
    const choices = pools[pool].filter(number => photos.has(number));
    const cursor = photoCursors.get(pool) ?? 0;
    photoCursors.set(pool, cursor+1);
    return Array.from({length:Math.min(count,choices.length)}, (_, i) => photos.get(choices[(cursor+i)%choices.length]));
  }

  async function gallery(revisionId, owner, section, item) {
    const sourceGroup = photoGroup(section,item);
    const pictureRows = item.photo && photos.has(item.photo)
      ? [photos.get(item.photo)] : pick(sourceGroup, section === 'households' ? 4 : 1);
    for (const [i, photo] of pictureRows.entries()) {
      const isAvatar = section === 'households' && pictureRows.length > 1 && i === pictureRows.length - 1;
      await insert('revision_media', {
        revision_id:revisionId, storage_provider:'local', object_key:photo.key, mime_type:'image/webp',
        size_bytes:photo.size, uploaded_by:owner, sort_order:isAvatar ? AVATAR_POSITION : i, is_cover:i===0 ? 1 : 0,
        caption:`Ảnh minh họa · ${photo.author} · ${photo.license} · ${photo.source}`.slice(0,500),
      });
      usedPhotos.set(photo.key, photo);
    }
  }

  async function revision(table, field, type, root, owner, title, body, details, state, section, item) {
    if (!root.fresh) return;
    const published = state === 'APPROVED';
    const review = published ? { reviewed_by:admin, reviewed_at:timestamp, review_note:'Nhập bộ dữ liệu trình diễn NEP27. Hồ sơ hư cấu, ảnh minh họa.' } : {};
    const revisionId = await insert('content_revisions', {
      content_type:type, [field]:root.id, version:1, title, body, details:JSON.stringify({ ...details, dataset }),
      schema_version:1, status:state, submitted_by:owner, submitted_at:state === 'DRAFT' ? null : timestamp, ...review,
    });
    await gallery(revisionId,owner,section,item);
    if (published) await execute('UPDATE ?? SET published_revision_id=? WHERE id=?', [table,revisionId,root.id]);
  }

  for (const a of demoAccounts) await account(a);
  for (const h of data.households) {
    const owner = ids.get(h.code).owner;
    const input = h.payloadDraft;
    const root = await newRoot('households',h.code,{
      owner_user_id:owner, approval_status:h.publicState, visibility:status(h.publicState),updated_at:timestamp,
    });
    const details = {
      address:'Hồ sơ minh họa theo khu vực', locality:input.details.locality,
      introduction_sections:[
        ...input.details.introductionSections,
        { heading:'Giờ đón khách', text:'Theo từng khung giờ. Nhận phòng theo giờ ghi trên hạng mục lưu trú.' },
      ],
    };
    await revision('households','household_profile_id','HOUSEHOLD',root,owner,cleanTitle(input.title),prose(input.body),details,h.publicState,'households',h);
    ids.set(h.code,{id:root.id,owner});
  }

  for (const p of data.places) {
    const house = ids.get(p.household);
    const input = p.payloadDraft;
    const root = await newRoot('places',p.code,{
      household_id:house.id, supply_status:'AVAILABLE', visibility:status(p.publicState),
    });
    await revision('places','place_id','PLACE',root,house.owner,cleanTitle(input.title),prose(input.body),
      { address:'Điểm hẹn minh họa theo khu vực', locality:input.details.locality, directions:'Vị trí chính xác chưa xác minh.' },
      p.publicState,'places',p);
    ids.set(p.code,{id:root.id});
  }
  for (const r of data.rooms) {
    const house = ids.get(r.household);
    const profile = roomCreateSchema.parse(exactProfile(r.payloadDraft,{placeId:ids.get(r.place).id}));
    const term = encodeTerms(profile.terms);
    const root = await newRoot('rooms',r.code,{
      household_id:house.id, place_id:profile.placeId, max_guests:profile.maxGuests, nightly_price_vnd:r.payloadDraft.nightlyPriceVnd,
      check_in_time:profile.checkInTime, check_out_time:profile.checkOutTime, terms:JSON.stringify(term),
      supply_status:'AVAILABLE',visibility:status(r.publicState),
    });
    await revision('rooms','room_id','ROOM',root,house.owner,profile.title,profile.body,
      { ...encodeProfile(profile), nightly_price_snapshot_vnd:r.payloadDraft.nightlyPriceVnd },r.publicState,'rooms',r);
  }

  const rentals = [
    ['H03','Xe đạp tham quan đường làng Cù Lao',45000],
    ['H05','Xe đạp đi dọc bờ ruộng',50000],
    ['H08','Xe đạp dạo bến nhỏ',40000],
  ].flatMap(([household,title,price], i) => {
    const place = data.places.find(entry => entry.household===household && entry.publicState==='APPROVED');
    if (!place) return [];
    return [{
      code:`${household}-XE${i+1}`, household, place:place.code, categoryCode:'EQUIPMENT_RENTAL',
      plannedGroup:'SUPPORT', publicState:'APPROVED', salesTarget:'OPEN',
      payloadDraft:{title,body:'Hộ giao xe tại sân, hướng dẫn chỉnh yên và thử phanh. Trả xe tại điểm đã nhận trước giờ kết thúc.',defaultDurationMinutes:60,
        details:{participationConditions:['Khách biết đi xe đạp. Đi chậm ở đường làng và dừng khi trời mưa lớn.']}},
      rentalPrice:price,
    }];
  });
  const scheduled = [];
  const menus = new Map(data.menu.map(row => [row.offer + ':' + row.payloadDraft.key,row]));
  for (const s of [...data.services,...rentals]) {
    const house = ids.get(s.household);
    const isDining = s.plannedGroup === 'DINING';
    const categoryId = s.rentalPrice ? rental : isDining ? dining : categories.get(s.categoryCode);
    const profile = serviceProfileSchema.parse(exactProfile(s.payloadDraft,{
      defaultPlaceId:ids.get(s.place).id, categoryId,
      details:{...s.payloadDraft.details, serviceGroup:isDining?'MEAL':'ACTIVITY'},
    }));
    const open = s.publicState === 'APPROVED' && s.salesTarget === 'OPEN';
    const root = await newRoot('services',s.code,{
      household_id:house.id, category_id:categoryId, default_place_id:profile.defaultPlaceId,
      default_duration_minutes:profile.defaultDurationMinutes, supply_status:open?'AVAILABLE':'PAUSED', visibility:status(s.publicState),
    });
    if (root.fresh) {
      const prepared = s.rentalPrice ? [{
        code:s.code+'-P',payloadDraft:{name:'Thuê theo giờ',participationMode:'SHARED',pricingType:'PER_UNIT',
          unitLabel:'xe',minParticipants:1,maxParticipants:6,maxUnits:6,participantsPerUnit:1,
          unitPriceVnd:s.rentalPrice,rentalPeriod:'HOUR',terms:{scopeDescription:'Nhận và trả xe tại sân. Giá tính cho mỗi xe trong một giờ.'}},
      }] : data.offers.filter(o => o.service === s.code);
      assert(prepared.length, 'Missing offer for ' + s.code);
      for (const o of prepared) {
        const x = o.payloadDraft;
        const addons = (x.addons ?? []).map(dish => {
          const desc = menus.get(o.code+':'+dish.key)?.description;
          const photo = /canh/i.test(dish.name) ? photos.get(55) : /kho/i.test(dish.name) ? photos.get(129) :
            /bánh.*chuối/i.test(dish.name) ? photos.get(70) : null;
          const illustration = x.mealMode === 'MENU' ? photo : null;
          if (illustration) usedPhotos.set(illustration.key,illustration);
          return { ...dish,...(desc && {description:desc.slice(0,500)}),
            ...(illustration && { photoKey:illustration.key, note:'Ảnh minh họa' }) };
        });
        const cfg = offerConfigSchema.parse({
          ...x, addons, ...(isDining && !x.mealMode && !addons.length && {mealMode:'HOST_CHOICE'}),
        });
        await insert('service_offers',{
          service_id:root.id,household_id:house.id,name:cfg.name,participation_mode:cfg.participationMode,
          pricing_type:cfg.pricingType,unit_price_vnd:cfg.unitPriceVnd,unit_label:cfg.unitLabel,
          min_participants:cfg.minParticipants,max_participants:cfg.maxParticipants,max_units:cfg.maxUnits,
          participants_per_unit:cfg.participantsPerUnit,is_active:Number(cfg.isActive),...encodeOffer(cfg),
        });
      }
      const live = await rows('SELECT * FROM service_offers WHERE service_id=? ORDER BY id',[root.id]);
      await revision('services','service_id','SERVICE',root,house.owner,profile.title,profile.body,
        { category_id:categoryId, default_place_id:profile.defaultPlaceId,default_duration_minutes:profile.defaultDurationMinutes,
          service_group:profile.details.serviceGroup,participation_conditions:profile.details.participationConditions,
          preparation_notes:profile.details.preparationNotes,offers_snapshot:live.map(snapshotOf) },
        s.publicState,'services',s);
    }
    if (open) scheduled.push({ id:root.id, kind:s.plannedGroup, ownsDedicatedFleet:Boolean(s.rentalPrice) });
  }
  for (const p of data.products) {
    const house = ids.get(p.household);
    const input = p.payloadDraft;
    const categoryId = categories.get(p.categoryCode);
    const price = input.details.referencePriceVnd;
    const unit = input.details.priceUnit;
    const root = await newRoot('local_products',p.code,{
      household_id:house.id,category_id:categoryId,category_kind:'PRODUCT',supply_status:'AVAILABLE',visibility:status(p.publicState),
      reference_price_vnd:price,price_unit:unit,
    });
    await revision('local_products','product_id','PRODUCT',root,house.owner,cleanTitle(input.title),prose(input.body),
      {category_id:categoryId,reference_price_vnd:price,price_unit:unit},p.publicState,'products',p);
  }
  for (const a of data.articles) {
    const house = ids.get(a.household);
    const input = a.payloadDraft;
    const root = await newRoot('cultural_articles',a.code,{household_id:house.id,author_user_id:house.owner,
      visibility:status(a.publicState),content_kind:input.kind},'slug');
    await revision('cultural_articles','article_id','ARTICLE',root,house.owner,cleanTitle(input.title),prose(input.body),
      {kind:input.kind},a.publicState,'articles',a);
  }
  return { scheduled, attribution:[...new Map([...photos.values(),...usedPhotos.values()].map(photo=>[photo.key,photo])).values()] };
}
