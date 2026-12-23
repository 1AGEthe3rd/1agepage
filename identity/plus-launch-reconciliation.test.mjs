import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutAllowed,settlementProvider,reconcile} from './plus-service.mjs';
const config={network:'mainnet-beta',enabled:false,treasury:'treasury',ata:'ata'};
test('Mainnet checkout requires explicit commercial approval',()=>{
 assert.equal(checkoutAllowed(config),false);
 assert.equal(checkoutAllowed({...config,enabled:true}),false);
 assert.equal(checkoutAllowed({...config,enabled:true,commercialApproved:true}),true);
});
test('settlement rejects mismatched destination before RPC or database access',async()=>{
 await assert.rejects(reconcile(null,{...config,ata:'different'},config,null),/configuration changed/);
});
test('existing order settlement does not require checkout approval',async()=>{
 const order={...config,id:'order',profile:'profile',reference:'ref',cents:111};
 let checked=false,queried=false;
 const sdk={checkNetwork:async asset=>{assert.equal(asset,'USDC');checked=true;},rpc:async(method,args)=>{assert.equal(method,'getSignaturesForAddress');assert.equal(args[0],'ref');assert.equal(args[1].commitment,'finalized');return [];}};
 const pool={query:async(sql,args)=>{assert.match(sql,/state='expired'/);assert.deepEqual(args,['order']);queried=true;}};
 await reconcile(pool,order,config,sdk);
 assert.ok(checked&&queried);
});
test('settlement provider rejects unsupported networks',async()=>{
 await assert.rejects(settlementProvider({...config,network:'unknown'}),/Unknown network/);
});

import {canonicalUsdcAta,verify} from './payment-settings.mjs';
import {mint,token,system} from './provider.mjs';
const wallet='BoDvUn2g16SNC57ikxSwpMHEVpmL4WWqDxLx7c2d7Hmb';
const canonical=canonicalUsdcAta(wallet);
function walletRpc(ata){
 return async method=>{
  if(method==='getGenesisHash')return '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
  if(method==='getAccountInfo')return {value:{owner:system,executable:false,space:0}};
  if(method==='getTokenAccountsByOwner')return {value:[{pubkey:ata}]};
  if(method==='getMultipleAccounts')return {value:[{owner:token,data:{parsed:{info:{decimals:6,isInitialized:true}}}},{owner:token,data:{parsed:{info:{state:'initialized',mint,owner:wallet}}}}]};
  throw Error('Unexpected RPC method');
 };
}
test('Plus rejects noncanonical USDC token account even with correct owner and mint',async()=>{
 await assert.rejects(verify(wallet,walletRpc(wallet)),/not the canonical/);
});
test('Plus accepts canonical initialized USDC account',async()=>{
 assert.equal(await verify(wallet,walletRpc(canonical)),canonical);
});
