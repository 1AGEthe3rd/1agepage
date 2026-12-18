import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBaseCharacter} from '../base-character.mjs';
import {readPreviewMesh} from '../character-preview.mjs';
test('GLB generation without Node Buffer produces previewable geometry',()=>{
 const saved=globalThis.Buffer;
 let result;
 try{globalThis.Buffer=undefined;result=generateBaseCharacter({height:1.7,build:1.1,skin:'#a97454'});}
 finally{globalThis.Buffer=saved;}
 assert.ok(result.glb instanceof Uint8Array);
 const mesh=readPreviewMesh(result.glb);
 assert.equal(mesh.length,17);
 for(const part of mesh){
  assert.ok(part.positions.length>0);
  assert.ok(part.indices.length>0);
  assert.ok(part.positions.every(Number.isFinite));
  assert.ok(part.indices.every(i=>i<part.positions.length/3));
 }
 assert.deepEqual(mesh[3].color,[169,116,84]);
});
test('rejects invalid GLB header',()=>assert.throws(()=>readPreviewMesh(new Uint8Array(32))));
