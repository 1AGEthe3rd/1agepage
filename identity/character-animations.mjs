// In-place animation clips. The application remains responsible for movement,
// collision, ground contact and animation blending.
export function characterAnimations({accessor,byName,hipTranslation,heightScale}){
 const qx=a=>[Math.sin(a/2),0,0,Math.cos(a/2)];
 const qz=a=>[0,0,Math.sin(a/2),Math.cos(a/2)];
 const mul=([x,y,z,w],[a,b,c,d])=>[w*a+x*d+y*c-z*b,w*b-x*c+y*d+z*a,w*c+x*b-y*a+z*d,w*d-x*a-y*b-z*c];
 const modes=[{name:'Idle',duration:3.2,leg:0,arm:.025,knee:0,bob:.008},{name:'Walk',duration:1.05,leg:.40,arm:.28,knee:.65,bob:.018},{name:'Run',duration:.65,leg:.72,arm:.60,knee:1.05,bob:.045}];
 return modes.map(mode=>{
  const count=25,times=new Float32Array(Array.from({length:count},(_,i)=>mode.duration*i/(count-1)));
  const input=accessor(times,'SCALAR',5126,count,{min:[0],max:[times[count-1]]});
  const samplers=[],channels=[];
  function track(name,path,values){
   const output=accessor(new Float32Array(values.flat()),path==='rotation'?'VEC4':'VEC3',5126,count);
   const sampler=samplers.push({input,output,interpolation:'LINEAR'})-1;
   channels.push({sampler,target:{node:byName[name]+1,path}});
  }
  function cycle(fn){return Array.from({length:count},(_,i)=>fn(2*Math.PI*(i===count-1?0:i)/(count-1)));}
  track('hips','translation',cycle(p=>[hipTranslation[0],hipTranslation[1]+heightScale*mode.bob*(1-Math.cos(p*(mode.name==='Idle'?1:2)))/2,hipTranslation[2]]));
  track('chest','rotation',cycle(p=>qx(mode.name==='Run'?.12:mode.name==='Walk'?.035:Math.sin(p)*.015)));
  for(const [side,sign,offset] of [['left',1,0],['right',-1,Math.PI]]){
   track(side+'UpperLeg','rotation',cycle(p=>qx(mode.leg*Math.sin(p+offset))));
   track(side+'LowerLeg','rotation',cycle(p=>qx(-mode.knee*Math.max(0,-Math.sin(p+offset)))));
   track(side+'Foot','rotation',cycle(p=>qx(.18*mode.leg*Math.sin(p+offset))));
   // Rest pose is a T-pose; lower arms beside the torso before swinging.
   track(side+'UpperArm','rotation',cycle(p=>mul(qx(-mode.arm*Math.sin(p+offset)),qz(-sign*1.38))));
   track(side+'LowerArm','rotation',cycle(p=>qx(mode.name==='Run'?-.95:mode.name==='Walk'?-.28:-.08)));
  }
  return {name:mode.name,samplers,channels};
 });
}
