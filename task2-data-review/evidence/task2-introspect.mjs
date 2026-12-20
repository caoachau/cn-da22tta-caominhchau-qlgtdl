import mysql from 'mysql2/promise';
import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {LOCAL_TEST_URL,testDatabaseOptions,isTestSchema} from '../backend/test/support/config.js';
import {openApiDocument} from '../backend/src/openapi.js';
const output=process.argv[2];
await mkdir(join(output,'evidence'),{recursive:true});
const db=await mysql.createConnection(testDatabaseOptions({NODE_ENV:'test',TEST_DATABASE_URL:LOCAL_TEST_URL}));
const read=async(sql,params=[]) => (await db.execute(sql,params))[0];
const dump=async(name,value)=>writeFile(join(output,'evidence',name),JSON.stringify(value,null,2)+'\n');
try {
 const possible=await read("SELECT TABLE_SCHEMA AS name FROM information_schema.TABLES WHERE TABLE_NAME='users' AND TABLE_SCHEMA LIKE 'ctp_test_%'");
 const matches=[];
 for(const {name} of possible) {
   if(!isTestSchema(name))continue;
   const [row]=await read('SELECT COUNT(*) AS n FROM '+mysql.escapeId(name)+'.users WHERE email=?',['khach1.nepdemo@example.invalid']);
   if(Number(row.n)===1)matches.push(name);
 }
 if(matches.length!==1)throw Error('Expected one isolated NepQuality demo, received '+matches.length);
 const name=matches[0];
 await db.changeUser({database:name});
 await db.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
 const [identity]=await read("SELECT VERSION() AS mysql, UTC_TIMESTAMP() AS capturedUtc");
 const [marker]=await read("SELECT migration_hash AS migrationHash FROM __test_harness WHERE id=1");
 const columns=await read("SELECT TABLE_NAME AS tableName,COLUMN_NAME AS name,ORDINAL_POSITION AS ordinal,COLUMN_TYPE AS type,IS_NULLABLE AS nullable,COLUMN_DEFAULT AS defaultValue,COLUMN_KEY AS keyType,EXTRA AS extra,GENERATION_EXPRESSION AS formula FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=? ORDER BY TABLE_NAME,ORDINAL_POSITION",[name]);
 const keys=await read("SELECT k.TABLE_NAME AS tableName,k.CONSTRAINT_NAME AS constraintName,t.CONSTRAINT_TYPE AS constraintType,k.COLUMN_NAME AS field,k.ORDINAL_POSITION AS ordinal,k.REFERENCED_TABLE_NAME AS referenceTable,k.REFERENCED_COLUMN_NAME AS referenceField,r.UPDATE_RULE AS updateRule,r.DELETE_RULE AS deleteRule FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.TABLE_CONSTRAINTS t USING (CONSTRAINT_SCHEMA,TABLE_SCHEMA,TABLE_NAME,CONSTRAINT_NAME) LEFT JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.TABLE_SCHEMA=? ORDER BY k.TABLE_NAME,k.CONSTRAINT_NAME,k.ORDINAL_POSITION",[name]);
 const checks=await read("SELECT t.TABLE_NAME AS tableName,t.CONSTRAINT_NAME AS name,c.CHECK_CLAUSE AS clause FROM information_schema.TABLE_CONSTRAINTS t JOIN information_schema.CHECK_CONSTRAINTS c USING (CONSTRAINT_SCHEMA,CONSTRAINT_NAME) WHERE t.TABLE_SCHEMA=? AND t.CONSTRAINT_TYPE='CHECK' ORDER BY t.TABLE_NAME,t.CONSTRAINT_NAME",[name]);
 const tables=Array.from(new Set(columns.map(column=>column.tableName))).filter(table=>table!=='__test_harness');
 const counts={};
 for(const table of tables)counts[table]=Number((await read('SELECT COUNT(*) AS n FROM '+mysql.escapeId(table)))[0].n);
 await dump('mysql-schema.json',{identity,marker,columns:columns.filter(row=>row.tableName!=='__test_harness'),keys:keys.filter(row=>row.tableName!=='__test_harness'),checks});
 await dump('table-counts.json',{identity,counts});
 await dump('openapi.json',openApiDocument);
 console.log(JSON.stringify({tableCount:tables.length,columns:columns.length-3,foreignKeyFields:keys.filter(k=>k.referenceTable).length,checks:checks.length,counts},null,2));
}finally{await db.rollback();await db.end();}
