import test from 'node:test';
import assert from 'node:assert/strict';
import {validateCharacterManifest,REQUIRED_BONES,RIG_VERSION} from '../character-contract.mjs';
import {createSharedIdentityClient} from '../shared-client.mjs';
const manifest={schemaVersion:1,rigVersion:RIG_VERSION,format:'glb',revision:1,assetKey:'characters/12345678-1234-1234-1234-123456789abc/12345678-1234-1234-1234-123456789abc.glb',bones:Object.fromEntries(REQUIRED_BONES.map(x=>[x,x]))};
test('valid portable manifest',()=>assert.deepEqual(validateCharacterManifest(manifest),manifest));
test('reject invalid revision',()=>assert.throws(()=>validateCharacterManifest({...manifest,revision:0})));
test('reject missing bones',()=>assert.throws(()=>validateCharacterManifest({...manifest,bones:{}})));
test('reject arbitrary asset path',()=>assert.throws(()=>validateCharacterManifest({...manifest,assetKey:'../private.glb'})));
test('reject insecure API',()=>assert.throws(()=>createSharedIdentityClient({apiOrigin:'http://example.com',getAccessToken:()=> 'token'})));
test('authenticated profile retrieval',async()=>{
 const client=createSharedIdentityClient({apiOrigin:'https://example.com',getAccessToken:()=> 'token',fetcher:async(url,opts)=>{
 assert.equal(url.pathname,'/api/page/profile');assert.equal(opts.headers.Authorization,'Bearer token');assert.equal(opts.redirect,'error');
 return new Response(JSON.stringify({id:'test',handle:'test',display_name:'Test'}));
 }});
 assert.equal((await client.profile()).handle,'test');
});
test('expired session rejected',async()=>{
 const client=createSharedIdentityClient({apiOrigin:'https://example.com',getAccessToken:()=> 'token',fetcher:async()=>new Response('',{status:401})});
 await assert.rejects(client.profile(),/Sign in again/);
});
