import pg from 'pg';
import {readFile} from 'node:fs/promises';
const pool=new pg.Pool({connectionString:process.env.DATABASE_URL,max:1,connectionTimeoutMillis:10000});
let client;
try{
 if(!process.env.DATABASE_URL)throw Error('DATABASE_URL required');
 client=await pool.connect();
 await client.query('SELECT pg_advisory_lock(17012023)');
 try{
  for(const path of ['./schema.sql','./migrations/020-character-model.sql','./migrations/027-plus.sql','./migrations/028-plus-quarter.sql','./migrations/029-plus-monthly.sql','./migrations/030-plus-reminders.sql','./migrations/031-payment-settings.sql']){
   await client.query(await readFile(new URL(path,import.meta.url),'utf8'));
   console.log('Applied '+path);
  }
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}
 finally{await client.query('SELECT pg_advisory_unlock(17012023)');}
}finally{client?.release();await pool.end();}
