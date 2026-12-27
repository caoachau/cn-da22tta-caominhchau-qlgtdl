import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import mysql from 'mysql2/promise';
import { createTestDatabase } from './mysql.js';
import { isTestSchema, testDatabaseOptions } from './config.js';

const directory = new URL('../../../.cache/sepay-sandbox/', import.meta.url);
const markerHash = value => createHash('sha256').update(value).digest('hex');

export async function openSePayTestDatabase(accountId) {
  const options = testDatabaseOptions();
  if (options.host !== '127.0.0.1' || options.port !== 33307) throw new Error('SEPAY_LOCAL_DB_REQUIRED');
  await mkdir(directory, {recursive:true});
  const file = new URL(`${accountId}.json`, directory);
  const metadata = await readFile(file, 'utf8').then(JSON.parse).catch(error => {
    if (error.code !== 'ENOENT') throw error;
    return null;
  });
  async function identity(connection) {
    const [[row]] = await connection.query(`SELECT DATABASE() AS schema_name, @@server_uuid AS server_id,
      run_token, migration_hash FROM __test_harness WHERE id=1`);
    if (!row || !isTestSchema(row.schema_name)) throw new Error('SEPAY_INVALID_TEST_SCHEMA');
    return {schema:row.schema_name,server:row.server_id,marker:markerHash(row.run_token),migration:row.migration_hash};
  }
  if (metadata) {
    if (!isTestSchema(metadata.schema)) throw new Error('SEPAY_INVALID_TEST_SCHEMA');
    const connection = await mysql.createConnection({...options,database:metadata.schema});
    try {
      const current=await identity(connection);
      if (Object.keys(current).some(key => current[key] !== metadata[key])){
        throw new Error('SEPAY_INVALID_TEST_SCHEMA');
      }
    } finally {await connection.end();}
    return {name:metadata.schema,reused:true,async dispose(){}};
  }
  const database=await createTestDatabase(process.env,{schema:'survey'});
  try {
    const connection=await database.connect();
    const created=await identity(connection);
    await database.closeConnection(connection);
    await writeFile(file,JSON.stringify(created),{flag:'wx',mode:0o600});
    return {name:database.name,reused:false,dispose:()=>database.dispose({keep:true})};
  } catch (error) {
    await database.dispose();
    throw error;
  }
}
