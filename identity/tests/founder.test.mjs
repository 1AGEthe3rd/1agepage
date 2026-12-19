import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBaseCharacter} from '../base-character.mjs';
import {readPreviewMesh} from '../character-preview.mjs';
test('founder model retains skeleton and adds visible geometry',()=>{
 const base=generateBaseCharacter();
 const founder=generateBaseCharacter({founder:true,skin:'#513326',suit:'#191923',accent:'#191923'});
 const doc=JSON.parse(founder.glb.subarray(20,20+founder.glb.readUInt32LE(12)).toString());
 assert.equal(doc.skins[0].joints.length,17);
 assert.equal(doc.animations.length,3);
 assert.ok(readPreviewMesh(founder.glb).length>readPreviewMesh(base.glb).length);
 assert.ok(founder.glb.length<1024*1024);
 assert.equal(founder.glb.readUInt32LE(8),founder.glb.length);
});
