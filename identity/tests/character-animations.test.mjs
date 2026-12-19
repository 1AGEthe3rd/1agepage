import test from 'node:test';
import assert from 'node:assert/strict';
import {generateBaseCharacter} from '../base-character.mjs';
test('GLB embeds three in-place skeletal animation clips',()=>{
 const {glb}=generateBaseCharacter();
 const dv=new DataView(glb.buffer,glb.byteOffset,glb.byteLength),length=dv.getUint32(12,true);
 const doc=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+length)));
 assert.deepEqual(doc.animations.map(a=>a.name),['Idle','Walk','Run']);
 function floats(index){
  const a=doc.accessors[index],v=doc.bufferViews[a.bufferView],n={SCALAR:1,VEC3:3,VEC4:4}[a.type];
  assert.equal(a.componentType,5126);
  assert.ok(v.byteOffset+v.byteLength<=doc.buffers[0].byteLength);
  return {a,n,data:new Float32Array(glb.buffer,glb.byteOffset+28+length+v.byteOffset+(a.byteOffset||0),a.count*n)};
 }
 for(const clip of doc.animations){
  assert.equal(clip.channels.length,12);
  const targets=new Set();
  for(const channel of clip.channels){
   assert.ok(doc.skins[0].joints.includes(channel.target.node));
   const key=channel.target.node+':'+channel.target.path;
   assert.ok(!targets.has(key));targets.add(key);
   const sampler=clip.samplers[channel.sampler],t=floats(sampler.input),v=floats(sampler.output);
   assert.equal(t.a.count,v.a.count);
   assert.equal(t.data[0],0);
   for(let i=1;i<t.data.length;i++)assert.ok(t.data[i]>t.data[i-1]);
   assert.ok(v.data.every(Number.isFinite));
   for(let j=0;j<v.n;j++)assert.ok(Math.abs(v.data[j]-v.data[v.data.length-v.n+j])<1e-6);
   if(channel.target.path==='rotation')for(let i=0;i<v.data.length;i+=4)assert.ok(Math.abs(Math.hypot(...v.data.subarray(i,i+4))-1)<1e-5);
   else{assert.equal(doc.nodes[channel.target.node].name,'hips');for(let i=0;i<v.data.length;i+=3){assert.equal(v.data[i],0);assert.equal(v.data[i+2],0);}}
  }
 }
});
