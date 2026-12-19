import test from 'node:test';
import assert from 'node:assert/strict';
import {createSharedIdentityClient} from '../shared-client.mjs';
test('saves only appearance settings with account credentials',async()=>{
 const appearance={height:1.8,build:1,skin:'#b98465'};
 const client=createSharedIdentityClient({apiOrigin:'https://identity.example.test',getAccessToken:async()=>'test-token',fetcher:async(url,options)=>{
  assert.equal(url.pathname,'/api/page/character');
  assert.equal(options.method,'POST');
  assert.equal(options.headers.Authorization,'Bearer test-token');
  assert.deepEqual(JSON.parse(options.body),appearance);
  return new Response(JSON.stringify({revision:1}),{status:201});
 }});
 assert.equal((await client.saveCharacter(appearance)).revision,1);
});
test('downloads a revision from configured API only',async()=>{
 const client=createSharedIdentityClient({apiOrigin:'https://identity.example.test',getAccessToken:async()=>'test-token',fetcher:async(url,options)=>{
  assert.equal(url.origin,'https://identity.example.test');
  assert.equal(url.pathname,'/api/page/character/model');
  assert.equal(url.searchParams.get('revision'),'2');
  assert.equal(options.headers.Authorization,'Bearer test-token');
  return new Response(new Uint8Array([1,2,3]),{status:200});
 }});
 assert.deepEqual([...new Uint8Array(await client.downloadCharacter(2))],[1,2,3]);
 await assert.rejects(client.downloadCharacter(0));
});
