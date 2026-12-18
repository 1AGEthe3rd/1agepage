// Photo pixels and landmarks remain in the browser. No face recognition.
const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
export function sampleColor(rgba){
 if(!rgba||rgba.length%4!==0||rgba.length<4)throw Error('Invalid pixel sample');
 const channels=[[],[],[]];
 for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]>=240)for(let k=0;k<3;k++)channels[k].push(rgba[i+k]);
 if(channels[0].length===0)throw Error('Choose an opaque region');
 return '#'+channels.map(c=>{c.sort((a,b)=>a-b);return Math.round(c[Math.floor(c.length/2)]).toString(16).padStart(2,'0');}).join('');
}
export function estimateBuild(points){
 if(!Array.isArray(points)||points.length!==4||points.some(p=>!Array.isArray(p)||p.length!==2||p.some(v=>!Number.isFinite(v))))throw Error('Four landmarks required');
 const [top,feet,left,right]=points;
 const height=Math.hypot(feet[0]-top[0],feet[1]-top[1]);
 const shoulders=Math.hypot(right[0]-left[0],right[1]-left[1]);
 if(height<20||shoulders/height<.08||shoulders/height>.45)throw Error('Check photo landmarks');
 return Math.round(clamp(shoulders/height/.267,.8,1.2)*100)/100;
}
export function normalizeAppearance({height,build,skin}){
 if(!Number.isFinite(height)||height<1.4||height>2.1||!Number.isFinite(build)||build<.8||build>1.2||!/^#[0-9a-f]{6}$/i.test(skin))throw Error('Invalid appearance');
 return {height,build,skin};
}
