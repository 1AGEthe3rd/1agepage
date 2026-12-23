import {installSettings,approvedConfig} from './payment-settings.mjs';
import {Router} from 'express';
import {closed,offer,entitled,provider,settlementProvider,createOrder,reconcile,request} from './plus-service.mjs';
const wrap=fn=>async(req,res,next)=>{try{await fn(req,res,next);}catch{res.status(503).json({error:'Plus temporarily unavailable'});}};
const code=v=>typeof v==='string'&&/^[a-z0-9_-]{1,30}$/.test(v)?v:'';
const id=v=>typeof v==='string'&&/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(v);
const counts=new Map();
setInterval(()=>counts.clear(),60000).unref();
function limit(key,n){
 if(!counts.has(key)&&counts.size>=5000)return true;
 const hits=(counts.get(key)||0)+1;
 counts.set(key,hits);
 return hits>n;
}
export function plusRoutes(pool,identity,env=process.env){
 const r=Router();
 const config=env.PLUS_DEVNET==='true'&&env.NODE_ENV!=='production'&&env.PLUS_DEVNET_WALLET&&env.PLUS_DEVNET_ATA?
  {network:'devnet',enabled:true,treasury:env.PLUS_DEVNET_WALLET,ata:env.PLUS_DEVNET_ATA}:closed;
 const network=config.network;
 const admins=new Set((env.PLUS_ADMIN_PROFILE_IDS||'').split(',').filter(id));
 const urls={};
 for(const key of ['terms','privacy','refunds','renewal','support']){
  const v=env['PLUS_'+key.toUpperCase()+'_URL'];
  if(v&&/^https:\/\//.test(v))urls[key]=v;
 }
 const info={network,enabled:config.enabled,merchant:env.PLUS_MERCHANT_DISPLAY||null,urls};
 const liveConfig=()=>network==='devnet'?Promise.resolve(config):approvedConfig(pool,env,id(env.PLUS_FOUNDER_PROFILE_ID)?env.PLUS_FOUNDER_PROFILE_ID.toLowerCase():null);
 const publicInfo=async()=>{const c=await liveConfig();return {...info,enabled:c.enabled,merchant:c.merchant||info.merchant,urls:c.urls||urls};};
 r.get('/offer',wrap(async(req,res)=>res.json({...await publicInfo(),offer:await offer(pool,null,network)})));
 r.post('/metric',wrap(async(req,res)=>{
  const {event,source}=req.body||{};
  if(!['visit','plus_menu','plus_view','checkout_start','page_plus','share'].includes(event))return res.sendStatus(400);
  if(limit('metric:'+req.ip,600))return res.sendStatus(429);
  const tag=['home','page','direct','shared','christmas'].includes(source)?source:'direct';
  await pool.query('INSERT INTO plus_metrics(event,source) VALUES($1,$2) ON CONFLICT(day,event,source) DO UPDATE SET hits=plus_metrics.hits+1',[event,tag]);
  res.sendStatus(204);
 }));
 r.use(identity,wrap(async(req,res,next)=>{
  const {issuer,subject}=req.identity;
  const {rows:[profile]}=await pool.query('SELECT id,handle FROM page_profiles WHERE issuer=$1 AND subject=$2',[issuer,subject]);
  if(!profile)return res.status(409).json({error:'Save your Page profile first'});
  if(limit(profile.id,100))return res.sendStatus(429);
  req.profile=profile;
  next();
 }));
 const founder=id(env.PLUS_FOUNDER_PROFILE_ID)?env.PLUS_FOUNDER_PROFILE_ID.toLowerCase():null;
 const delegated=installSettings(r,pool,wrap,network,founder,{merchant:info.merchant||'',...Object.fromEntries(['support','terms','privacy','refunds'].map(k=>[k,urls[k]||'']))},limit);
 const admin=async owner=>admins.has(owner)||await delegated(owner);
 // Solana Pay transfers are single-use. A preference is never a spending grant.
 r.post('/preferences',wrap(async(req,res)=>{
  const {method,reminders}=req.body||{};
  if(method!=='manual'||typeof reminders!=='boolean')return res.status(400).json({error:'Only Manual Pay is available'});
  await pool.query(`INSERT INTO plus_reminders(profile,network,enabled) VALUES($1,$2,$3)
   ON CONFLICT(profile,network) DO UPDATE SET enabled=excluded.enabled`,[req.profile.id,network,reminders]);
  res.json({method,reminders});
 }));
 // Read-only production entitlement; never expose order or administrative details.
 r.get('/entitlement',wrap(async(req,res)=>{
  res.set('Cache-Control','private, no-store');
  const {rows:[active]}=await pool.query(
   "SELECT valid_until FROM plus_orders WHERE profile=$1 AND network='mainnet-beta' AND state='paid' AND activated<=now() AND valid_until>now() ORDER BY valid_until DESC LIMIT 1",
   [req.profile.id]);
  res.json({active:!!active,validUntil:active?.valid_until??null});
 }));
 r.get('/me',wrap(async(req,res)=>{
  const {id:owner,handle}=req.profile;
  const orders=(await pool.query(`SELECT id,months,cents,campaign,created_at,activated,valid_until,expires_at,signature,
   CASE WHEN state='pending' AND expires_at<=now() THEN 'expired' ELSE state END state
   FROM plus_orders WHERE profile=$1 AND network=$2 ORDER BY created_at DESC LIMIT 100`,[owner,network])).rows;
  const active=orders.find(o=>entitled(o));
  const prefs=await pool.query('SELECT enabled FROM plus_reminders WHERE profile=$1 AND network=$2',[owner,network]);
  const reminders=prefs.rows[0]?.enabled??true;
  res.json({...await publicInfo(),method:'manual',reminders,handle,profileId:owner,founder:owner===founder,admin:await admin(owner),active:active||null,orders,
   offer:await offer(pool,owner,network,code(req.query.code))});
 }));
 r.post('/order',wrap(async(req,res)=>{
  const config=await liveConfig();
  if(!config.enabled)return res.status(403).json({error:'Payments disabled'});
  if((req.body?.method??'manual')!=='manual'||req.body?.approve!==true)return res.sendStatus(400);
  const sdk=await provider(config);
  await sdk.checkNetwork('USDC');
  const o=await createOrder(pool,req.profile.id,config,req.body);
  if(!o)return res.status(409).json({error:'Refresh membership and confirm current offer'});
  res.json({id:o.id,expires:o.expires_at,...await sdk.walletRequest(request(o))});
 }));
 async function check(req,res,admin){
  if(!id(req.body?.id))return res.sendStatus(400);
  const {rows:[o]}=await pool.query('SELECT * FROM plus_orders WHERE id=$1 AND network=$2 AND (profile=$3 OR $4)',[req.body.id,network,req.profile.id,admin]);
  if(!o)return res.sendStatus(404);
  const settlement={network:o.network,treasury:o.treasury,ata:o.ata};
  await reconcile(pool,o,settlement,await settlementProvider(settlement));
  res.sendStatus(204);
 }
 r.post('/check',wrap((req,res)=>check(req,res,false)));
 r.use('/admin',wrap(async(req,res,next)=>(await admin(req.profile.id))?next():res.sendStatus(403)));
 r.post('/admin/reconcile',wrap((req,res)=>check(req,res,true)));
 r.get('/admin',wrap(async(req,res)=>{
  const {rows:[stats]}=await pool.query(`WITH latest AS (SELECT DISTINCT ON(profile) * FROM plus_orders WHERE state='paid' AND network=$1 ORDER BY profile,valid_until DESC)
   SELECT (SELECT count(*) FROM page_profiles) profiles,
    count(*) FILTER(WHERE valid_until>now()) active,
    count(*) FILTER(WHERE valid_until>now() AND campaign IS NOT NULL) promotional,
    count(*) FILTER(WHERE valid_until<=now()) expired,
    (SELECT count(*) FROM plus_orders WHERE network=$1 AND state='paid') verified,
    (SELECT coalesce(sum(cents),0) FROM plus_orders WHERE network=$1 AND state='paid') gross_cents,
    (SELECT count(*) FROM plus_orders WHERE network=$1 AND state='review') review FROM latest`,[network]);
  const metrics=(await pool.query("SELECT event,source,sum(hits) hits FROM plus_metrics WHERE day>=current_date-29 GROUP BY event,source")).rows;
  const registrations=(await pool.query("SELECT count(*) total FROM page_profiles WHERE created_at>=current_date-29")).rows[0].total;
  const paid=(await pool.query("SELECT count(*) total FROM plus_orders WHERE network=$1 AND activated>=current_date-29 AND state='paid'",[network])).rows[0].total;
  const hits=name=>metrics.filter(m=>m.event===name).reduce((n,x)=>n+Number(x.hits),0);
  const funnel={days:30,registrations,paid,checkout_conversion:hits('checkout_start')?Number(paid)/hits('checkout_start'):null};
  const campaigns=(await pool.query('SELECT * FROM plus_campaigns ORDER BY ends DESC LIMIT 50')).rows;
  const sales=(await pool.query("SELECT campaign,count(*) orders,sum(cents) cents FROM plus_orders WHERE state='paid' AND network=$1 GROUP BY campaign",[network])).rows;
  const lookup=String(req.query.lookup||'').slice(0,100);
  const orders=(await pool.query(`SELECT o.id,p.handle,o.state,o.cents,o.campaign,o.valid_until,o.signature FROM plus_orders o JOIN page_profiles p ON o.profile=p.id WHERE network=$1 AND
    (($2='' AND o.state='review') OR p.handle=$2 OR o.id::text=$2 OR o.signature=$2) ORDER BY o.created_at DESC LIMIT 50`,[network,lookup])).rows;
  await pool.query("INSERT INTO plus_admin_log VALUES($1,'report',now())",[req.profile.id]);
  res.json({stats:{...stats,renewals:Number(stats.verified)-Number(stats.active)-Number(stats.expired)},funnel,metrics,sales,campaigns,orders});
 }));
 r.post('/admin/campaign',wrap(async(req,res)=>{
  const v=req.body;
  if(!code(v?.code)||v.code==='christmas'||![1,3,12].includes(v.months)||!Number.isInteger(v.cents)||v.cents<1||v.cents>333||!(Date.parse(v.ends)>Date.parse(v.starts))||typeof v.public!=='boolean')return res.sendStatus(400);
  await pool.query(`WITH saved AS (INSERT INTO plus_campaigns(code,cents,months,starts,ends,public) VALUES($1,$2,$3,$4,$5,$6)
   ON CONFLICT(code) DO UPDATE SET cents=$2,months=$3,starts=$4,ends=$5,public=$6 RETURNING code)
   INSERT INTO plus_admin_log SELECT $7,'configured '||code,now() FROM saved`,[v.code,v.cents,v.months,v.starts,v.ends,v.public,req.profile.id]);
  res.sendStatus(204);
 }));
 return r;
}
