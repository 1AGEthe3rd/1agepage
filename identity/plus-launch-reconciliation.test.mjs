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
