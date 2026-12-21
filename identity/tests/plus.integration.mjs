import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import {randomBytes,randomUUID} from 'node:crypto';
import bs58 from 'bs58';
import {createApp} from '../server.mjs';
import {createOrder,offer,entitled,provider,request,reconcile,reference} from '../plus-service.mjs';
import {mint,token} from '../provider-devnet.mjs';
test('Page ownership, promotion, wallet checks, fulfillment and expiry',async()=>{
 assert.equal(process.env.IDENTITY_TEST_DATABASE,'yes');
 const pool=new pg.Pool({connectionString:process.env.DATABASE_URL});
 const issuer='https://test.invalid',a=randomUUID(),b=randomUUID();
 const identity=(req,res,next)=>{
  const subject=req.get('authorization');
  if(![a,b].includes(subject))return res.sendStatus(401);
  req.identity={issuer,subject};next();
 };
 const {rows:[{id}]}=await pool.query("INSERT INTO page_profiles(issuer,subject,handle,display_name) VALUES($1,$2,$3,'Test') RETURNING id",[issuer,a,'a'+a.slice(0,8)]);
 await pool.query("INSERT INTO page_profiles(issuer,subject,handle,display_name) VALUES($1,$2,$3,'Test')",[issuer,b,'b'+b.slice(0,8)]);
 process.env.PLUS_ADMIN_PROFILE_IDS=id;
 const server=createApp({pool,identity}).listen(0,'127.0.0.1');
 try{
  await new Promise(resolve=>server.once('listening',resolve));
  const url='http://127.0.0.1:'+server.address().port+'/api/plus/';
  const call=(path,authorization,method='GET')=>fetch(url+path,{headers:{authorization},method});
  assert.equal((await call('me','none')).status,401);
  assert.equal((await call('admin',b)).status,403);
  assert.equal((await call('admin',a)).status,200);
  assert.equal((await call('order',a,'POST')).status,403);
  const first=await (await call('me',a)).json();
  assert.equal(first.method,'manual');
  assert.equal(first.reminders,true);
  const preferences=method=>fetch(url+'preferences',{method:'POST',headers:{authorization:a,'Content-Type':'application/json'},body:JSON.stringify({method,reminders:false,profile:b})});
  assert.equal((await preferences('auto')).status,400);
  assert.equal((await preferences('manual')).status,200);
  assert.equal((await (await call('me',a)).json()).reminders,false);
  assert.equal((await (await call('me',b)).json()).reminders,true);
  assert.notEqual(first.handle,(await (await call('me',b)).json()).handle);
  assert.equal(first.handle,(await (await call('me',a)).json()).handle);
  const {ends:end,cents,months}=(await pool.query("SELECT ends,cents,months FROM plus_campaigns WHERE code='christmas'")).rows[0];assert.equal(cents,111);assert.equal(months,1);
  assert.equal(end.toISOString(),'2027-02-01T08:00:00.000Z');
  const cfg={enabled:true,network:'devnet',treasury:reference(),ata:reference()};
  const sdk=await provider(cfg);
  await assert.rejects(provider({...cfg,network:'mainnet-beta'}));
  const campaign='qa'+a.slice(0,8);
  await pool.query("INSERT INTO plus_campaigns VALUES($1,333,12,now()-interval '1 day',now()+interval '1 day',false)",[campaign]);
  const terms=await offer(pool,id,'devnet',campaign);
  assert.equal(terms.months,12);
  const [order,retry]=await Promise.all([createOrder(pool,id,cfg,terms),createOrder(pool,id,cfg,terms)]);
  assert.equal(order.id,retry.id);
  const signature=bs58.encode(randomBytes(64));
  const bytes=Buffer.alloc(10);bytes[0]=12;bytes[9]=6;bytes.writeBigUInt64LE(3330000n,1);
  const balance=amount=>[{accountIndex:2,owner:cfg.treasury,mint,programId:token,uiTokenAmount:{decimals:6,amount}}];
  const tx={blockTime:Math.floor(order.created_at/1000),meta:{err:null,preTokenBalances:balance('0'),postTokenBalances:balance('3330000')},transaction:{signatures:[signature],message:{
   accountKeys:['payer','source',cfg.ata,mint,token,order.reference],
   header:{numRequiredSignatures:1,numReadonlyUnsignedAccounts:3},
   instructions:[{programIdIndex:4,accounts:[1,3,2,0,5],data:bs58.encode(bytes)}]}}};
  const rpc=async(method,params)=>{
   if(method==='getGenesisHash')return 'EtWTRABZaYq6iMfeYKouRu166VU2xqa1wcaWoxPkrZBG';
   if(method==='getMultipleAccounts')return {value:[{owner:token,data:{parsed:{info:{decimals:6,isInitialized:true}}}},{owner:token,data:{parsed:{info:{state:'initialized',mint,owner:cfg.treasury}}}}]};
   assert.equal(params[1].commitment,'finalized');
   return method==='getTransaction'?tx:[{signature}];
  };
  const wallet=await sdk.walletRequest(request(order),rpc);
  assert.equal(new URL(wallet.uri).searchParams.get('amount'),'3.330000');
  assert.ok(wallet.qr.startsWith('data:image/png'));
  assert.equal(sdk.classify({...request(order),reference:reference()},signature,tx),'reference');
  assert.equal(sdk.classify({...request(order),units:'3330001'},signature,tx),'underpaid');
  await assert.rejects(sdk.checkNetwork('USDC',async()=>'wrong'));
  const mock={...sdk,rpc,checkNetwork:()=>sdk.checkNetwork('USDC',rpc)};
  await Promise.all([reconcile(pool,order,cfg,mock),reconcile(pool,order,cfg,mock)]);
  const paid=(await pool.query('SELECT * FROM plus_orders WHERE profile=$1',[id])).rows[0];
  assert.equal(entitled(paid),true);
  assert.equal(entitled(paid,paid.valid_until),false);
  assert.equal(paid.valid_until.getUTCFullYear(),paid.activated.getUTCFullYear()+1);
  assert.equal(await createOrder(pool,id,cfg,terms),null);
  assert.equal((await offer(pool,id,'devnet',campaign)).months,1);
  assert.equal((await (await call('me',a)).json()).orders.length,0);
  assert.equal((await pool.query('SELECT count(*) FROM plus_audit WHERE order_id=$1',[order.id])).rows[0].count,'1');
 }finally{
  server.close();
  await pool.query('DELETE FROM plus_audit WHERE order_id IN (SELECT id FROM plus_orders WHERE profile=$1)',[id]);
  await pool.query('DELETE FROM plus_orders WHERE profile=$1',[id]);
  await pool.query('DELETE FROM plus_admin_log WHERE actor=$1',[id]);
  await pool.query('DELETE FROM plus_campaigns WHERE code=$1',['qa'+a.slice(0,8)]);
  await pool.query('DELETE FROM page_profiles WHERE subject IN ($1,$2)',[a,b]);
  await pool.end();
 }
});
