import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import mysql from 'mysql2/promise';
import { databaseOptions } from '../src/config/database.js';
import { testDatabaseOptions, quoteTestSchema } from '../test/support/config.js';
import { AVATAR_POSITION } from '../src/content/images.js';
import { sha256 } from './nep-refresh-content.mjs';

const root = fileURLToPath(new URL('../../',import.meta.url));
const state = join(root,'.cache','data-refresh-nep27');
const apply = process.argv.includes('--apply');
const isolated = process.argv.includes('--rehearsal');
const receipt = JSON.parse(await readFile(join(state,isolated?'rehearsal.json':'applied.json'),'utf8'));
assert.equal(receipt.status,'PASS');
const primary = databaseOptions();
assert.deepEqual([primary.host,primary.port,primary.database],['127.0.0.1',3307,'community-tourism-db']);
if (isolated) quoteTestSchema(receipt.schema);
else assert.equal(receipt.schema,primary.database);
const options = isolated
  ? {...testDatabaseOptions({NODE_ENV:'test',DATABASE_URL:process.env.DATABASE_URL}),database:receipt.schema}
  : primary;
const folder = isolated ? join(state,'rehearsal-media') : resolve(root,'backend',process.env.MEDIA_STORAGE_DIR||'storage/media');
const sources = JSON.parse(await readFile(join(state,'media-attribution.json'),'utf8'));
const photos = new Map(sources.map(photo=>[photo.key,photo]));
const connection = await mysql.createConnection(options);

try {
  await connection.beginTransaction();
  const [targets] = await connection.query(`SELECT DISTINCT s.published_revision_id revisionId,h.owner_user_id owner,j.object_key objectKey
    FROM services s JOIN households h ON h.id=s.household_id JOIN users u ON u.id=h.owner_user_id
    JOIN service_offers o ON o.service_id=s.id AND o.household_id=s.household_id
    JOIN JSON_TABLE(o.terms,'$.menu_details[*]' COLUMNS(object_key VARCHAR(500) PATH '$.photoKey')) j
    WHERE s.code LIKE 'NEP27-%' AND u.email LIKE '%@nep-refresh.example.invalid'
      AND s.visibility='VISIBLE' AND j.object_key IS NOT NULL
    ORDER BY revisionId,objectKey`);
  let added = 0;
  for(const target of targets) {
    const source = photos.get(target.objectKey);
    assert(source,'Unattributed menu photo');
    const file = join(folder,source.key);
    assert.equal(dirname(file),folder);
    assert.equal(sha256(await readFile(file)),source.digest);
    const [gallery] = await connection.execute('SELECT object_key,sort_order FROM revision_media WHERE revision_id=? FOR UPDATE',[target.revisionId]);
    if(gallery.some(row=>row.object_key===source.key))continue;
    const occupied = new Set(gallery.map(row=>row.sort_order));
    let index = 0;
    while (occupied.has(index)) index++;
    assert(index<AVATAR_POSITION,'Demo gallery is full');
    if(apply)await connection.execute(`INSERT INTO revision_media
      (revision_id,storage_provider,object_key,mime_type,size_bytes,uploaded_by,sort_order,is_cover,caption)
      VALUES (?,'local',?,'image/webp',?,?,?,0,?)`,[
      target.revisionId,source.key,source.size,target.owner,index,
      `Ảnh món minh họa · ${source.author} · ${source.license} · ${source.source}`.slice(0,500),
    ]);
    added++;
  }
  if(apply)await connection.commit();
  else await connection.rollback();
  console.log(JSON.stringify({scope:isolated?'REHEARSAL':'MAIN',dishPhotos:targets.length,[apply?'added':'wouldAdd']:added}));
} catch(error) {
  await connection.rollback();
  throw error;
} finally { await connection.end(); }
