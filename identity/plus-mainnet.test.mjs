import test from 'node:test';
import assert from 'node:assert/strict';
import {checkoutAllowed,closed,provider,createOrder} from './plus-service.mjs';
test('Mainnet stays closed without explicit commercial approval',async()=>{
 assert.equal(checkoutAllowed(closed),false);
 assert.equal(checkoutAllowed({network:'mainnet-beta',enabled:true}),false);
 assert.equal(checkoutAllowed({network:'mainnet-beta',enabled:true,commercialApproved:'true'}),false);
 assert.equal(checkoutAllowed({network:'mainnet-beta',enabled:false,commercialApproved:true}),false);
 assert.equal(checkoutAllowed({network:'mainnet-beta',enabled:true,commercialApproved:true}),true);
 assert.equal(checkoutAllowed({network:'devnet',enabled:true}),true);
 assert.equal(checkoutAllowed({network:'unknown',enabled:true,commercialApproved:true}),false);
 await assert.rejects(provider(closed),/disabled/i);
 await assert.rejects(createOrder(null,'test',closed,{}),/disabled/i);
});
