// Shared provider pinned byte-for-byte to 1age-cash@291957fe, server/solana-pay.mjs.
// Devnet uses an isolated build with the same verifier and distinct public constants.
import * as shared from './provider.mjs';

export const price=333;
export const closed={network:'mainnet-beta',enabled:false};
export function checkoutAllowed(config){
 return config.enabled===true&&(config.network==='devnet'||(config.network==='mainnet-beta'&&config.commercialApproved===true));
}
export async function provider(config){
 if(!checkoutAllowed(config))throw Error('Payments disabled');
 return settlementProvider(config);
}
export async function settlementProvider(config){
 if(config.network==='mainnet-beta')return {...shared.solanaPay({...config,label:'1AGE Plus'}),rpc:shared.rpc};
 if(config.network!=='devnet')throw Error('Unknown network');
 const sdk=await import('./provider-devnet.mjs');
 return {...sdk.solanaPay({...config,label:'1AGE Plus • Devnet test'}),rpc:sdk.rpc};
}
export const reference=shared.newReference;
export const entitled=(order,now=new Date())=>!!order&&order.state==='paid'&&order.activated<=now&&order.valid_until>now;
export async function offer(db,profile,network,code=''){
 // The deadline limits enrollment. Existing members keep their two discounted renewals.
 if(profile){
  const {rows:[history]}=await db.query(`SELECT count(*)::int AS paid,
   bool_and(campaign IS NOT DISTINCT FROM 'christmas' AND cents=111 AND months=1) AS enrolled
   FROM plus_orders WHERE profile=$1 AND network=$2 AND state='paid'`,[profile,network]);
  if(history.enrolled && history.paid<3)
   return {code:'christmas',cents:111,months:1,remaining:3-history.paid,ends:null};
 }
 const {rows:[row]}=await db.query(`SELECT code,cents,months,ends FROM plus_campaigns WHERE
  starts<=now() AND ends>now() AND (public OR code=$1)
  AND NOT EXISTS(SELECT 1 FROM plus_orders WHERE profile=$2 AND network=$3 AND state='paid')
  ORDER BY (code=$1) DESC,months DESC,cents LIMIT 1`,[code,profile,network]);
 if(row?.code==='christmas' && row.months===1 && row.cents===111)row.remaining=3;
 return row||{code:null,cents:price,months:1,ends:null};
}
export async function transact(pool,profile,fn){
 const c=await pool.connect();
 try{
  await c.query('BEGIN');
  await c.query("SET LOCAL TIME ZONE 'UTC'");
  await c.query('SELECT id FROM page_profiles WHERE id=$1 FOR UPDATE',[profile]);
  const result=await fn(c);
  await c.query('COMMIT');
  return result;
 }catch(e){await c.query('ROLLBACK');throw e;}finally{c.release();}
}
export async function createOrder(pool,profile,config,selection){
 if(!checkoutAllowed(config))throw Error('Disabled');
 return transact(pool,profile,async db=>{
  const args=[profile,config.network];
  await db.query("UPDATE plus_orders SET state='expired' WHERE profile=$1 AND network=$2 AND state='pending' AND expires_at<=now()",args);
  const {rows:[previous]}=await db.query("SELECT * FROM plus_orders WHERE profile=$1 AND network=$2 AND (state IN ('pending','review') OR valid_until>now()) LIMIT 1",args);
  if(previous&&previous.state!=='pending')return null;
  const terms=previous||await offer(db,...args,selection.code);
  if((previous?terms.campaign:terms.code)!==selection.code||terms.cents!==selection.cents||terms.months!==selection.months)return null;
  if(previous)return previous;
  return (await db.query(`INSERT INTO plus_orders(profile,network,reference,treasury,ata,cents,months,campaign,expires_at)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,least(now()+interval '10 minutes',$9::timestamptz)) RETURNING *`,
    [...args,reference(),config.treasury,config.ata,terms.cents,terms.months,terms.code,terms.ends])).rows[0];
 });
}
export const request=o=>({...o,units:String(o.cents*10000),asset:'USDC'});
export async function reconcile(pool,order,config,sdk){
 if(!['mainnet-beta','devnet'].includes(config.network)||order.network!==config.network||order.treasury!==config.treasury||order.ata!==config.ata)throw Error('Payment configuration changed');
 await sdk.checkNetwork('USDC');
 let before;
 do{
  const list=await sdk.rpc('getSignaturesForAddress',[order.reference,{limit:100,before,commitment:'finalized'}]);
  for(const {signature} of list){
   const tx=await sdk.rpc('getTransaction',[signature,{commitment:'finalized',encoding:'json',maxSupportedTransactionVersion:0}]);
   const verdict=sdk.classify(request(order),signature,tx);
   if(verdict==='retry')continue;
   await transact(pool,order.profile,async db=>{
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1,27))',[signature]);
    const {rows:[locked]}=await db.query('SELECT state FROM plus_orders WHERE id=$1 FOR UPDATE',[order.id]);
    const seen=await db.query('SELECT 1 FROM plus_audit WHERE order_id=$1 AND signature=$2',[order.id,signature]);
    if(seen.rowCount)return;
    let outcome=verdict;
    if(verdict==='exact'){
     const conflicts=await db.query("SELECT 1 FROM plus_orders WHERE signature=$1 OR (profile=$2 AND network=$3 AND valid_until>now())",[signature,order.profile,order.network]);
     if(conflicts.rowCount||!['pending','expired'].includes(locked.state))outcome='conflict';
     else{
      await db.query(`UPDATE plus_orders SET signature=$2,state='paid',activated=now(),
       valid_until=now()+make_interval(months=>months) WHERE id=$1`,[order.id,signature]);
      await db.query("UPDATE plus_orders SET state='expired' WHERE profile=$1 AND network=$2 AND state='pending'",[order.profile,order.network]);
      outcome='paid';
     }
    }
    if(outcome!=='paid')await db.query("UPDATE plus_orders SET state=$2 WHERE id=$1 AND state IN ('pending','expired')",[order.id,outcome==='failed'?'failed':'review']);
    await db.query('INSERT INTO plus_audit(order_id,signature,outcome) VALUES($1,$2,$3)',[order.id,signature,outcome]);
   });
  }
  before=list.length===100?list.at(-1).signature:null;
 }while(before);
 await pool.query("UPDATE plus_orders SET state='expired' WHERE id=$1 AND state='pending' AND expires_at<=now()",[order.id]);
}
