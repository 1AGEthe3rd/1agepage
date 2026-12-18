import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBaseCharacter} from '../base-character.mjs';
import {REQUIRED_BONES} from '../character-contract.mjs';
test('generates GLB v2 with portable humanoid skin',()=>{
 const {glb,bones}=generateBaseCharacter();
 assert.equal(glb.readUInt32LE(0),0x46546c67);
 assert.equal(glb.readUInt32LE(4),2);
 assert.equal(glb.readUInt32LE(8),glb.length);
 const length=glb.readUInt32LE(12);
 const doc=JSON.parse(glb.subarray(20,20+length).toString());
 assert.equal(doc.asset.version,'2.0');
 assert.deepEqual(Object.keys(bones),REQUIRED_BONES);
 assert.equal(doc.skins[0].joints.length,REQUIRED_BONES.length);
 assert.equal(doc.nodes[18].skin,0);
 assert.equal(doc.meshes[0].primitives.length,REQUIRED_BONES.length);
 assert.equal(glb.readUInt32LE(24+length),0x004e4942);
 for(const v of doc.bufferViews){assert.equal(v.byteOffset%4,0);assert.ok(v.byteOffset+v.byteLength<=doc.buffers[0].byteLength);}
});
test('supports customized proportions and color',()=>{
 assert.notDeepEqual(generateBaseCharacter().glb,generateBaseCharacter({height:1.65,build:1.1,skin:'#754831'}).glb);
});
test('rejects invalid proportions and color',()=>{
 assert.throws(()=>generateBaseCharacter({height:100}));
 assert.throws(()=>generateBaseCharacter({build:NaN}));
 assert.throws(()=>generateBaseCharacter({skin:'invalid'}));
});
