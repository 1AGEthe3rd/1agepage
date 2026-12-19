import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleColor,estimateBuild,normalizeAppearance} from '../appearance.mjs';
import {generateBaseCharacter} from '../base-character.mjs';
test('median opaque pixel sample ignores transparent pixels',()=>assert.equal(sampleColor(Uint8ClampedArray.from([185,132,101,255,185,132,101,255,255,255,255,255,0,0,0,0])),'#b98465'));
test('reject empty or transparent samples',()=>{assert.throws(()=>sampleColor([]));assert.throws(()=>sampleColor([0,0,0,0]));});
test('body width estimate is bounded and based on proportions',()=>{
 assert.equal(estimateBuild([[0,0],[0,1000],[-133.5,250],[133.5,250]]),1);
 assert.equal(estimateBuild([[0,0],[0,1000],[-200,250],[200,250]]),1.2);
 assert.throws(()=>estimateBuild([[0,0],[0,0],[1,2],[2,3]]));
});
test('validated appearance can drive GLB generation',()=>{
 const p=normalizeAppearance({height:1.72,build:1.05,skin:'#b98465'});
 assert.ok(generateBaseCharacter(p).glb.length>0);
 assert.throws(()=>normalizeAppearance({...p,height:0}));
});
