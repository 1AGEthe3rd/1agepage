import bs58 from 'bs58';
import {PublicKey} from '@solana/web3.js';
import {rpc,solanaPay,mint,system,token} from './provider.mjs';

// Public destinations pinned to Cash server/solana.mjs. Never accept overrides from the browser.
export const cash='FE5prDCD79bb1ud8zrGouSQJKMbcdHsxJdNRFqfJA7Cz';
const cashAta='9whsBPefTU39t1TNbZ1jTnjFMKqsyGjVNW4tNZVjNf6y';
const fields=['merchant','support','terms','privacy','refunds','wallet','admins','compliance','benefits'];
const guid=/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function validate(s,founder){
 if(!s||Object.keys(s).some(k=>!fields.includes(k)))throw Error();
 for(const k of fields){
  const v=s[k];
  if(['compliance','benefits'].includes(k)){if(typeof v!=='boolean')throw Error();continue;}
  if(k==='admins'){
   if(!Array.isArray(v)||v.length>25||v.some(x=>typeof x!=='string'||!guid.test(x)||x===founder)||new Set(v).size!==v.length)throw Error();
   continue;
  }
  if(typeof v!=='string'||v!==v.trim()||/[\x00-\x1f]/.test(v)||v.length>500)throw Error();
  if(!v)continue;
  if(k==='wallet'){
   if(v.length>44||[cash,cashAta,system,token,mint].includes(v)||bs58.decode(v).length!==32)throw Error();
  }else if(k==='merchant'){
   if(v.length>140)throw Error();
  }else if(k!=='support'||!/^[-\w.+]+@[\w.-]+\.[a-z]{2,}$/i.test(v)){
   const u=new URL(v);
   if(u.protocol!=='https:'||u.username||u.password)throw Error();
  }
 }
}
export function canonicalUsdcAta(wallet){
 const program=new PublicKey('ATokenGPvbdGVxr1b2hvZbsiqW5xWH25efTNsLJA8knL');
 return PublicKey.findProgramAddressSync([new PublicKey(wallet).toBuffer(),new PublicKey(token).toBuffer(),new PublicKey(mint).toBuffer()],program)[0].toBase58();
}
export async function verify(wallet,call=rpc){
 const step=async(message,fn)=>{try{return await fn();}catch{throw new Error(message);}};
 const read=(method,params)=>step('Mainnet RPC request failed. Retry later.',()=>call(method,params));
 if(await read('getGenesisHash',[])!=='5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d')throw Error('Mainnet network verification failed.');
 const {value}=await read('getAccountInfo',[wallet,{encoding:'base64',commitment:'finalized'}]);
 if(value?.owner!==system||value.executable||(value.space!==undefined?value.space!==0:!(Array.isArray(value.data)&&value.data[0]==='')))throw Error('Plus revenue wallet is not an initialized system account.');
 const accounts=await read('getTokenAccountsByOwner',[wallet,{mint},{encoding:'jsonParsed',commitment:'finalized'}]);
 if(accounts.value.length===0)throw Error('Plus revenue wallet has no USDC token account.');
 if(accounts.value.length!==1)throw Error('Plus revenue wallet has multiple USDC token accounts; review required.');
 const ata=accounts.value[0].pubkey;
 if(ata!==canonicalUsdcAta(wallet))throw Error('Plus receiving account is not the canonical USDC associated token account.');
 if(ata===cashAta)throw Error('Plus receiving account must be separate from Cash.');
 await step('Plus revenue wallet USDC verification failed.',()=>solanaPay({treasury:wallet,ata,label:'1AGE Plus'}).checkNetwork('USDC',call));
 return ata;
}
export function readiness(row){
 const s=row.settings;
 const checks={};
 for(const [key,label] of Object.entries({wallet:'Separate revenue wallet',merchant:'Legal merchant',support:'Support contact',terms:'Terms',privacy:'Privacy policy',refunds:'Refund policy',compliance:'Licensing and compliance reviewed',benefits:'Plus benefits approved'}))checks[label]=!!s[key];
 checks['Mainnet wallet and USDC checks within 24 hours']=!!row.checked_at&&Date.now()-new Date(row.checked_at)<86400000;
 return checks;
}
export function installSettings(r,pool,wrap,network,founder,defaults,limit){
 const read=async()=> (await pool.query('SELECT * FROM plus_payment_settings WHERE network=$1',[network])).rows[0];
 const present=async row=>{
  const checks=readiness(row);
  const config=network==='mainnet-beta'?await approvedConfig(pool,process.env,founder):{enabled:false};
  const blockers=Object.entries(checks).filter(([,ok])=>!ok).map(([label])=>label);
  if(network==='devnet')blockers.push('Devnet only');
  else if(!config.enabled && blockers.length===0)blockers.push(row.requested_by?(config.reason||'Mainnet deployment approval or wallet verification pending'):'Founder review request required');
  return {network,revision:row.revision,cash,settings:{...defaults,...row.settings},checks,requested:!!row.requested_by,enabled:config.enabled,blockers};
 };
 const path='/admin/payments';
 r.use(path,(req,res,next)=>req.profile.id===founder?next():res.sendStatus(403));
 r.get(path,wrap(async(req,res)=>res.json(await present(await read()))));
 r.post(path,wrap(async(req,res)=>{
  const {action,revision,settings,confirm}=req.body||{};
  if(network!=='mainnet-beta'||!['save','verify','request','revoke'].includes(action))return res.sendStatus(403);
  const row=await read();
  if(row.revision!==revision)return res.status(409).json({error:'Settings changed. Reload before continuing.'});
  if(action==='save'){
   try{validate(settings,founder);}catch{return res.status(400).json({error:'Check the public wallet, legal fields, HTTPS links and Page IDs.'});}
   const ids=settings.admins;
   if(ids.length&&(await pool.query('SELECT id FROM page_profiles WHERE id=ANY($1::uuid[])',[ids])).rows.length!==ids.length)
    return res.status(400).json({error:'Check administrator Page IDs.'});
  }
  if(action==='verify'){
   if(!row.settings.wallet||limit('wallet:'+founder,4))return res.status(400).json({error:'Save a public wallet first or retry in a minute.'});
   try{await verify(row.settings.wallet);}catch(e){return res.status(422).json({error:/^(Mainnet |Plus revenue wallet |Plus receiving account )/.test(e.message)?e.message:'Wallet verification unavailable. Retry later.'});}
  }
  if(action==='request'&&(confirm!=='REQUEST REVIEW'||!Object.values(readiness(row)).every(Boolean)))
   return res.status(409).json({error:'Complete all checks and confirm the review request.'});
  // One atomic write. Every configuration change invalidates verification and prior consent.
  const result=await pool.query(`WITH changed AS (
   UPDATE plus_payment_settings SET revision=revision+1,settings=$3::jsonb,
   checked_at=CASE WHEN $4='save' THEN NULL WHEN $4='verify' THEN now() ELSE checked_at END,
   requested_by=CASE WHEN $4='request' THEN $5::uuid END,
   requested_at=CASE WHEN $4='request' THEN now() END
   WHERE network=$1 AND revision=$2 RETURNING *),
   audit AS (INSERT INTO plus_admin_log SELECT $5::uuid,'payments '||network||' '||$4||' rev '||revision,now() FROM changed)
   SELECT * FROM changed`,[network,revision,JSON.stringify(action==='save'?settings:row.settings),action,founder]);
  if(!result.rows.length)return res.sendStatus(409);
  res.json(await present(result.rows[0]));
 }));
 return async id=>id===founder||!!(await read()).settings.admins?.includes(id);
}

 // Explicit deployment approval must match the founder-reviewed configuration revision.
 export async function approvedConfig(pool,env,founder,verifyWallet=verify){
  const disabled={network:'mainnet-beta',enabled:false};
  if(env.PLUS_MAINNET_ENABLED!=='true')return {...disabled,reason:'Mainnet activation flag is not enabled'};
  if(!founder||!/^\d+$/.test(env.PLUS_APPROVED_REVISION||''))return {...disabled,reason:'Founder or deployment revision missing'};
  const {rows:[row]}=await pool.query("SELECT * FROM plus_payment_settings WHERE network='mainnet-beta'");
  if(!row||String(row.revision)!==env.PLUS_APPROVED_REVISION)return {...disabled,reason:'Approved revision does not match current settings'};
  if(row.requested_by!==founder||!row.requested_at)return {...disabled,reason:'Founder review authorization mismatch'};
  if(!Object.values(readiness(row)).every(Boolean))return {...disabled,reason:'Readiness checks incomplete or expired'};
  try{
   validate(row.settings,founder);
   const ata=await verifyWallet(row.settings.wallet);
   if(ata!==env.PLUS_APPROVED_ATA||row.settings.wallet!==env.PLUS_APPROVED_WALLET)return {...disabled,reason:'Approved revenue wallet or canonical USDC account mismatch'};
   return {network:'mainnet-beta',enabled:true,commercialApproved:true,treasury:row.settings.wallet,ata,merchant:row.settings.merchant,urls:Object.fromEntries(['terms','privacy','refunds','support'].map(k=>[k,row.settings[k]]))};
  }catch(e){return {...disabled,reason:/^(Mainnet |Plus revenue wallet |Plus receiving account )/.test(e.message)?e.message:'Payment configuration validation failed'};}
 }
