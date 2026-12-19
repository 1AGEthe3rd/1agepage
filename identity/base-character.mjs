import {characterAnimations} from './character-animations.mjs';
import {REQUIRED_BONES,RIG_VERSION} from './character-contract.mjs';
// A deterministic, skinned GLB prototype. Inputs are explicit appearance
// parameters, not biometric estimates. Geometry is a stylized base mannequin.
export function generateBaseCharacter({height=1.8,build=1,skin='#B98465',suit='#E7EBEF',accent='#1BFD9C',founder=false}={}){
 if(!Number.isFinite(height)||height<1.4||height>2.1||!Number.isFinite(build)||build<0.8||build>1.2)throw Error('Unsupported proportions');
 const rgb=x=>{if(typeof x!=='string'||!/^#[0-9a-f]{6}$/i.test(x))throw Error('Invalid color');return [1,3,5].map(i=>{const v=parseInt(x.slice(i,i+2),16)/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;}).concat(1);};
 const h=height/1.8,w=h*build;
 const zeros=(n,fill=0)=>new Uint8Array(n).fill(fill);
 const spec=[
 ['hips',null,[0,.94,0],[.18,.13,.12],1],
 ['spine','hips',[0,1.10,0],[.16,.16,.12],1],
 ['chest','spine',[0,1.31,0],[.22,.19,.13],1],
 ['neck','chest',[0,1.50,0],[.065,.08,.065],0],
 ['head','neck',[0,1.65,0],[.105,.14,.10],0],
 ['leftUpperArm','chest',[.24,1.40,0],[.15,.065,.067],1],
 ['leftLowerArm','leftUpperArm',[.51,1.40,0],[.14,.053,.055],1],
 ['leftHand','leftLowerArm',[.74,1.40,0],[.077,.045,.041],0],
 ['rightUpperArm','chest',[-.24,1.40,0],[.15,.065,.067],1],
 ['rightLowerArm','rightUpperArm',[-.51,1.40,0],[.14,.053,.055],1],
 ['rightHand','rightLowerArm',[-.74,1.40,0],[.077,.045,.041],0],
 ['leftUpperLeg','hips',[.11,.88,0],[.086,.25,.09],1],
 ['leftLowerLeg','leftUpperLeg',[.11,.44,0],[.065,.22,.073],1],
 ['leftFoot','leftLowerLeg',[.11,.09,.04],[.073,.09,.13],2],
 ['rightUpperLeg','hips',[-.11,.88,0],[.086,.25,.09],1],
 ['rightLowerLeg','rightUpperLeg',[-.11,.44,0],[.065,.22,.073],1],
 ['rightFoot','rightLowerLeg',[-.11,.09,.04],[.073,.09,.13],2]
 ];
 const nodes=[{name:'1AGE Character',children:[1,18]}],world=[],buffers=[],views=[],accessors=[],primitives=[];
 let size=0;
 function accessor(array,type,componentType,count,bounds={}){
  const bytes=new Uint8Array(array.buffer,array.byteOffset,array.byteLength);
  const pad=(4-size%4)%4;if(pad){buffers.push(zeros(pad));size+=pad;}
  const view=views.length;views.push({buffer:0,byteOffset:size,byteLength:bytes.length});buffers.push(bytes);size+=bytes.length;
  return accessors.push({bufferView:view,componentType,count,type,...bounds})-1;
 }
 const byName=Object.fromEntries(spec.map((s,i)=>[s[0],i]));
 if(REQUIRED_BONES.some(n=>byName[n]===undefined))throw Error('Rig mismatch');
 for(const [i,[name,parent,p,radii,material]] of spec.entries()){
  const center=[p[0]*w,p[1]*h,p[2]*w];world.push(center);
  const parentPos=parent?world[byName[parent]]:[0,0,0];
  nodes.push({name,translation:center.map((v,j)=>v-parentPos[j])});
  if(parent){const n=nodes[byName[parent]+1];(n.children??=[]).push(i+1);}
  const rad=[radii[0]*w,radii[1]*h,radii[2]*w];
  // Offset long arm and leg meshes along the limb so the joint is proximal.
  const c=center.slice();
  if(name.endsWith('UpperArm')||name.endsWith('LowerArm'))c[0]+=Math.sign(p[0])*rad[0]*.65;
  if(name.endsWith('UpperLeg')||name.endsWith('LowerLeg'))c[1]-=rad[1]*.65;
  const pieces=[{c,rad,material}];
  if(founder&&name==='head'){
   const add=(x,y,z,rx,ry,rz,m)=>pieces.push({c:[center[0]+x*w,center[1]+y*h,center[2]+z*w],rad:[rx*w,ry*h,rz*w],material:m});
   add(0,-.015,.091,.026,.039,.034,0);add(0,-.065,.087,.042,.014,.019,5);
   for(const side of [-1,1]){add(side*.043,.022,.088,.027,.012,.014,4);add(side*.043,.022,.100,.010,.010,.006,3);add(side*.043,.044,.087,.031,.008,.012,3);add(side*.106,-.012,0,.018,.035,.025,0);add(side*.022,-.048,.101,.023,.007,.009,3);}
   add(0,-.105,.067,.033,.018,.023,3);add(0,.095,-.008,.112,.064,.102,3);
   for(let k=0;k<13;k++){const a=k*Math.PI*2/13;const x=Math.cos(a)*.098,z=Math.sin(a)*.085;add(x,.065,z,.022,.082,.023,3);if(z<.035||Math.abs(x)>.065)add(x*1.10,-.045,z,.020,.066,.021,3);}
   for(let k=0;k<5;k++)add((k-2)*.033,.151+(k%2)*.014,-.018,.022,.061,.024,3);
  }
  if(founder&&['hips','spine','chest','leftUpperArm','leftLowerArm','rightUpperArm','rightLowerArm'].includes(name)){
   if(['hips','spine','chest'].includes(name)){for(const dy of [-.45,.35])pieces.push({c:[c[0],c[1]+rad[1]*dy,c[2]],rad:[rad[0]*.98,rad[1]*.19,rad[2]*1.025],material:4});}
  }
  for(const piece of pieces){const {c,rad,material}=piece;
  const pos=[],norm=[],joints=[],weights=[],indices=[];
  for(let lat=0;lat<=10;lat++)for(let lon=0;lon<=16;lon++){
   const t=Math.PI*lat/10,a=2*Math.PI*lon/16;
   const unit=[Math.sin(t)*Math.cos(a),Math.cos(t),Math.sin(t)*Math.sin(a)];
   pos.push(...unit.map((v,j)=>c[j]+v*rad[j]));
   const n=unit.map((v,j)=>v/rad[j]),l=Math.hypot(...n);norm.push(...n.map(v=>v/l));
   joints.push(i,0,0,0);weights.push(1,0,0,0);
  }
  for(let y=0;y<10;y++)for(let x=0;x<16;x++){const a=y*17+x,b=a+17;indices.push(a,a+1,b,b,a+1,b+1);}
  const count=pos.length/3,min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];
  for(let k=0;k<pos.length;k++){min[k%3]=Math.min(min[k%3],Math.fround(pos[k]));max[k%3]=Math.max(max[k%3],Math.fround(pos[k]));}
  primitives.push({attributes:{POSITION:accessor(new Float32Array(pos),'VEC3',5126,count,{min,max}),NORMAL:accessor(new Float32Array(norm),'VEC3',5126,count),JOINTS_0:accessor(new Uint16Array(joints),'VEC4',5123,count),WEIGHTS_0:accessor(new Float32Array(weights),'VEC4',5126,count)},indices:accessor(new Uint16Array(indices),'SCALAR',5123,indices.length),material});
  }
 }
 nodes.push({name:'Skinned mannequin',mesh:0,skin:0});
 const inverse=world.flatMap(([x,y,z])=>[1,0,0,0,0,1,0,0,0,0,1,0,-x,-y,-z,1]);
 const ibm=accessor(new Float32Array(inverse),'MAT4',5126,spec.length);
 const animations=characterAnimations({accessor,byName,hipTranslation:world[byName.hips],heightScale:h});
 const doc={animations,asset:{version:'2.0',generator:'1AGE base character v1',extras:{rigVersion:RIG_VERSION}},scene:0,scenes:[{nodes:[0]}],nodes,skins:[{joints:spec.map((_,i)=>i+1),skeleton:1,inverseBindMatrices:ibm}],meshes:[{primitives}],materials:[skin,suit,accent,'#181417','#e8e5df','#633e35'].map(c=>({pbrMetallicRoughness:{baseColorFactor:rgb(c),metallicFactor:0,roughnessFactor:.8}})),accessors,bufferViews:views,buffers:[{byteLength:size}]};
 const json=new TextEncoder().encode(JSON.stringify(doc));const jpad=(4-json.length%4)%4,bpad=(4-size%4)%4;
 const header=zeros(20),hv=new DataView(header.buffer);[0x46546c67,2,28+json.length+jpad+size+bpad,json.length+jpad,0x4e4f534a].forEach((v,i)=>hv.setUint32(i*4,v,true));
 const bh=zeros(8),bv=new DataView(bh.buffer);bv.setUint32(0,size+bpad,true);bv.setUint32(4,0x004e4942,true);
 const chunks=[header,json,zeros(jpad,32),bh,...buffers,zeros(bpad)];
 const bytes=zeros(chunks.reduce((n,c)=>n+c.length,0));let offset=0;
 for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
 return {glb:typeof Buffer!=='undefined'?Buffer.from(bytes):bytes,bones:Object.fromEntries(REQUIRED_BONES.map(n=>[n,n]))};
}
