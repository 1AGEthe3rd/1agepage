import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import {plusRoutes} from './plus.mjs';

test('entitlement requires authenticated profile and active paid Mainnet order',async()=>{
 const now=Date.now(), future=new Date(now+60000), past=new Date(now-60000);
 const records=[
 {profile:'active',network:'mainnet-beta',state:'paid',activated:past,valid_until:future},
 {profile:'expired',network:'mainnet-beta',state:'paid',activated:past,valid_until:past},
 {profile:'devnet',network:'devnet',state:'paid',activated:past,valid_until:future},
 {profile:'unpaid',network:'mainnet-beta',state:'pending',activated:past,valid_until:future},
 {profile:'future',network:'mainnet-beta',state:'paid',activated:future,valid_until:future}
 ];
 const pool={async query(sql,args){
  if(sql.startsWith('SELECT id,handle FROM page_profiles')){
   assert.equal(args[0],'test-issuer');
   return {rows:args[1]==='missing'?[]:[{id:args[1],handle:args[1]}]};
  }
  assert.match(sql,/profile=\$1 AND network='mainnet-beta' AND state='paid' AND activated<=now\(\) AND valid_until>now\(\)/);
  return {rows:records.filter(r=>r.profile===args[0]&&r.network==='mainnet-beta'&&r.state==='paid'&&r.activated<=now&&r.valid_until>now).map(r=>({valid_until:r.valid_until}))};
 }};
 const identity=(req,res,next)=>{
  const subject=req.get('Authorization');
  if(!subject)return res.sendStatus(401);
  req.identity={issuer:'test-issuer',subject};next();
 };
 const app=express();app.use('/api/plus',plusRoutes(pool,identity,{}));
 const server=app.listen(0,'127.0.0.1');
 try{
  await new Promise((resolve,reject)=>{server.once('listening',resolve);server.once('error',reject)});
  const url='http://127.0.0.1:'+server.address().port+'/api/plus/entitlement';
  const get=subject=>fetch(url,{headers:subject?{Authorization:subject}:{}});
  assert.equal((await get()).status,401);
  assert.equal((await get('missing')).status,409);
  const active=await get('active');
  assert.equal(active.status,200);
  assert.match(active.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await active.json(),{active:true,validUntil:future.toISOString()});
  for(const subject of ['expired','devnet','unpaid','future','other']){
   const response=await get(subject);
   assert.equal(response.status,200);
   assert.deepEqual(await response.json(),{active:false,validUntil:null});
  }
 }finally{await new Promise(resolve=>server.close(resolve));}
});
