import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import pg from 'pg';
import {createApp} from '../server.mjs';
test('profile and GLB account round trip with isolated test identities',async()=>{
 if(process.env.IDENTITY_TEST_DATABASE!=='yes')throw Error('Run only against disposable test database');
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
 const a=randomUUID(),b=randomUUID();
 const issuer='https://test.invalid/realms/integration';
 // Inject synthetic identities only in this test process. Production JWT middleware remains unchanged.
 const identity=(req,res,next)=>{const token=req.get('Authorization');const subject=token==='Bearer a'?a:token==='Bearer b'?b:null;if(!subject)return res.sendStatus(401);req.identity={issuer,subject};next();};
 const app=createApp({pool,identity,apiOrigin:'https://test.invalid'});
 const server=app.listen(0,'127.0.0.1');
 try{
  await new Promise((resolve,reject)=>{if(server.listening)resolve();else{server.once('listening',resolve);server.once('error',reject);}});
  const base='http://127.0.0.1:'+server.address().port+'/api/page';
  const req=(path,token,body)=>fetch(base+path,{method:body===undefined?'GET':'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(body!==undefined?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:JSON.stringify(body)});
  assert.equal((await req('/profile')).status,401);
  assert.equal((await req('/profile','a')).status,404);
  const handle='test_'+a.replaceAll('-','').slice(0,24);
  let r=await req('/profile','a',{handle,display_name:'Test avatar',discoverable:false});
  assert.equal(r.status,200);assert.equal((await r.json()).handle,handle);
  assert.equal((await req('/public?handle='+handle)).status,404);
  assert.equal((await req('/profile','b',{handle,display_name:'Collision'})).status,409);
  assert.equal((await req('/profile','a',{handle:handle+'x',display_name:'Rename'})).status,409);
  const edited={handle,display_name:'Edited name',bio:'Only visible by consent',discoverable:true};
  assert.equal((await req('/profile','a',edited)).status,200);
  const visible=await req('/public?handle='+handle);
  assert.equal(visible.headers.get('cache-control'),'no-store');
  assert.deepEqual(await visible.json(),{handle,display_name:edited.display_name,bio:edited.bio});
  assert.equal((await req('/profile','a',{...edited,discoverable:false})).status,200);
  assert.equal((await req('/public?handle='+handle)).status,404);
  assert.equal((await (await req('/profile','a')).json()).bio,edited.bio);
  const appearance={height:1.8,build:1,skin:'#b98465'};
  assert.equal((await req('/character','b',appearance)).status,409);
  assert.equal((await req('/character','a',{...appearance,assetKey:'arbitrary'})).status,400);
  r=await req('/character','a',appearance);assert.equal(r.status,201);assert.equal((await r.json()).revision,1);
  r=await req('/character','a');assert.equal(r.status,200);assert.deepEqual((await r.json()).appearance,appearance);
  assert.equal((await req('/character/model?revision=1','b')).status,404);
  assert.equal((await req('/character/model?revision=1')).status,401);
  r=await req('/character/model?revision=1','a');assert.equal(r.status,200);
  const bytes=Buffer.from(await r.arrayBuffer());assert.equal(bytes.readUInt32LE(0),0x46546c67);assert.equal(bytes.readUInt32LE(8),bytes.length);
  r=await req('/character','a',{...appearance,height:1.7});assert.equal(r.status,201);assert.equal((await r.json()).revision,2);
  assert.equal((await req('/character/model?revision=1','a')).status,404);
  assert.equal((await req('/character/model?revision=2','a')).status,200);
 }finally{
  await new Promise(resolve=>server.close(resolve));
  await pool.query('DELETE FROM page_profiles WHERE issuer=$1 AND subject=ANY($2::text[])',[issuer,[a,b]]);
  await pool.end();
 }
});
