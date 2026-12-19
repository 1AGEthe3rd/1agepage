import {generateBaseCharacter} from './base-character.mjs';
import {normalizeAppearance} from './appearance.mjs';
export function readPreviewMesh(glb){
 const dv=new DataView(glb.buffer,glb.byteOffset,glb.byteLength);
 if(dv.getUint32(0,true)!==0x46546c67||dv.getUint32(4,true)!==2||dv.getUint32(8,true)!==glb.byteLength)throw Error('Invalid GLB');
 const jsonLength=dv.getUint32(12,true),bin=28+jsonLength;
 const doc=JSON.parse(new TextDecoder().decode(glb.subarray(20,20+jsonLength)));
 function values(index,Type){const a=doc.accessors[index],v=doc.bufferViews[a.bufferView],n=a.type==='VEC3'?3:1;return new Type(glb.buffer,glb.byteOffset+bin+v.byteOffset+(a.byteOffset||0),a.count*n);}
 const toSrgb=v=>Math.round(255*(v<=.0031308?12.92*v:1.055*Math.pow(v,1/2.4)-.055));
 return doc.meshes[0].primitives.map(p=>({positions:values(p.attributes.POSITION,Float32Array),indices:values(p.indices,Uint16Array),color:doc.materials[p.material].pbrMetallicRoughness.baseColorFactor.slice(0,3).map(toSrgb)}));
}
const $=id=>document.getElementById(id);
export function mountPreview(){
 const canvas=$('model-preview'),ctx=canvas.getContext('2d'),status=$('model-status'),button=$('generate-character');
 let mesh=null,yaw=.42,drag=null,model=null;
 function draw(){
  const w=canvas.width,h=canvas.height;ctx.fillStyle='#091419';ctx.fillRect(0,0,w,h);
  if(!mesh)return;
  const scale=Math.min(w,h)*.42,cs=Math.cos(yaw),sn=Math.sin(yaw),triangles=[];
  for(const part of mesh){
   const v=part.positions,projected=[];
   for(let i=0;i<v.length;i+=3){const x=v[i]*cs+v[i+2]*sn,z=-v[i]*sn+v[i+2]*cs;projected.push([w/2+x*scale,h*.91-v[i+1]*scale,z]);}
   const ix=part.indices;
   for(let i=0;i<ix.length;i+=3){
    const a=projected[ix[i]],b=projected[ix[i+1]],c=projected[ix[i+2]];
    const ux=b[0]-a[0],uy=b[1]-a[1],uz=(b[2]-a[2])*scale;
    const vx=c[0]-a[0],vy=c[1]-a[1],vz=(c[2]-a[2])*scale;
    const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx;
    const length=Math.hypot(nx,ny,nz);
    if(length<.001||nz>=0)continue;
    const light=.48+.52*Math.max(0,(-nx*.28-ny*.45-nz*.84)/length);
    triangles.push({a,b,c,z:(a[2]+b[2]+c[2])/3,color:part.color.map(x=>Math.round(x*light))});
   }
  }
  triangles.sort((a,b)=>a.z-b.z);
  for(const t of triangles){ctx.beginPath();ctx.moveTo(t.a[0],t.a[1]);ctx.lineTo(t.b[0],t.b[1]);ctx.lineTo(t.c[0],t.c[1]);ctx.closePath();ctx.fillStyle='rgb('+t.color.join(',')+')';ctx.fill();}
 }
 function generate(founder=false){
  try{
   const options=normalizeAppearance({height:Number($('appearance-height').value),build:Number($('appearance-build').value),skin:$('appearance-skin').value});
   const result=generateBaseCharacter(founder?{...options,skin:'#513326',suit:'#191923',accent:'#191923',founder:true}:options);model=result.glb;$('download-character').disabled=false;mesh=readPreviewMesh(result.glb);yaw=.42;draw();
   status.textContent='Local 3D model generated. Drag or use the arrow buttons to rotate. Account saving is not connected.';
  }catch(e){mesh=null;draw();status.textContent='Generation failed: '+e.message;}
 }
 button.addEventListener('click',()=>generate(false));
 $('founder-character').onclick=()=>generate(true);
 $('download-character').onclick=()=>{if(!model)return;const url=URL.createObjectURL(new Blob([model],{type:'model/gltf-binary'}));const a=document.createElement('a');a.href=url;a.download='1age-character.glb';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
 for(const id of ['appearance-height','appearance-build','appearance-skin'])$(id).addEventListener('input',()=>{if(mesh)status.textContent='Appearance changed. Generate again to update the preview.';});
 canvas.addEventListener('pointerdown',e=>{if(!mesh)return;drag={id:e.pointerId,x:e.clientX};canvas.setPointerCapture(e.pointerId);});
 canvas.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;yaw+=(e.clientX-drag.x)*.015;drag.x=e.clientX;draw();});
 for(const event of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(event,()=>{drag=null;});
 $('rotate-left').onclick=()=>{yaw-=.35;draw();};$('rotate-right').onclick=()=>{yaw+=.35;draw();};
 function clear(){model=null;$('download-character').disabled=true;mesh=null;draw();status.textContent='No generated model.';}
 $('clear').addEventListener('click',clear);$('appearance-reset').addEventListener('click',clear);addEventListener('pagehide',clear);
 draw();
}
if(typeof document!=='undefined')mountPreview();
