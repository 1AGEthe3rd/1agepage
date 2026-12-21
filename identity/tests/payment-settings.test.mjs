import test from 'node:test';
import assert from 'node:assert/strict';
import {validate,verify,cash,readiness} from '../payment-settings.mjs';
import {system,mint,token} from '../provider.mjs';
const wallet='So11111111111111111111111111111111111111112';
const settings={merchant:'Studio',support:'help@example.com',terms:'https://example.com',privacy:'https://example.com',refunds:'https://example.com',admins:[],wallet,benefits:true,compliance:true};
test('allowlist, public key validation and treasury separation',()=>{
 validate(settings);
 for(const patch of [{wallet:cash},{wallet:system},{wallet:'abc'},{wallet:'1'.repeat(64)},{terms:'javascript:alert(1)'},{privacy:'https://user:password@example.com'},{enabled:true},{admins:['x']},{compliance:'false'}])
  assert.throws(()=>validate({...settings,...patch}));
});
test('incomplete or stale checks block review',()=>{
 for(const row of [{settings:{}},{settings,checked_at:new Date(0)}])assert(!Object.values(readiness(row)).every(Boolean));
});
test('provider rejects wrong chain, wallet ownership and mint',async()=>{
 const valid=(method,args)=>{
  if(method==='getGenesisHash')return '5eykt4UsFv8P8NJdTREpY1vzqKqZKvdpKuc147dw2N9d';
  if(method==='getAccountInfo')return {value:{owner:system,space:0,executable:false}};
  if(method==='getTokenAccountsByOwner')return {value:[{pubkey:wallet}]};
  const info={decimals:6,isInitialized:true,state:'initialized',mint,owner:args[0][1]===wallet?wallet:cash};
  const account={owner:token,data:{parsed:{info}}};
  return {value:[account,account]};
 };
 await verify(wallet,valid);
 for(const method of ['getGenesisHash','getAccountInfo','getMultipleAccounts','getTokenAccountsByOwner'])
  await assert.rejects(verify(wallet,(m,a)=>m===method?{value:[]}:valid(m,a)));
});
