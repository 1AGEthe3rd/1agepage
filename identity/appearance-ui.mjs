import {sampleColor,estimateBuild,normalizeAppearance} from './appearance.mjs';
const $=id=>document.getElementById(id);
const selfie=$('selfie-preview'),body=$('body-preview'),skin=$('appearance-skin'),height=$('appearance-height'),build=$('appearance-build'),status=$('appearance-status');
let points=[],bodySrc='';
const instructions=['Tap top of head','Tap bottom of feet','Tap one shoulder','Tap opposite shoulder'];
function pixelPoint(img,e){
 const r=img.getBoundingClientRect();
 const x=(e.clientX-r.left)*img.naturalWidth/r.width,y=(e.clientY-r.top)*img.naturalHeight/r.height;
 return [Math.max(0,Math.min(img.naturalWidth-1,x)),Math.max(0,Math.min(img.naturalHeight-1,y))];
}
function refresh(){try{const p=normalizeAppearance({height:Number(height.value),build:Number(build.value),skin:skin.value});$('appearance-summary').textContent='Height '+p.height.toFixed(2)+' m · Body width '+Math.round(p.build*100)+'%';}catch{$('appearance-summary').textContent='Check appearance values.';}}
selfie.addEventListener('click',e=>{
 if(selfie.hidden||!selfie.naturalWidth)return;
 try{
  const [x,y]=pixelPoint(selfie,e),canvas=document.createElement('canvas');canvas.width=canvas.height=9;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  ctx.drawImage(selfie,Math.max(0,Math.min(selfie.naturalWidth-9,Math.round(x)-4)),Math.max(0,Math.min(selfie.naturalHeight-9,Math.round(y)-4)),9,9,0,0,9,9);
  skin.value=sampleColor(ctx.getImageData(0,0,9,9).data);refresh();status.textContent='Color sampled. Adjust it if lighting changed the result.';
 }catch{status.textContent='Unable to sample color. Use the color picker.';}
});
body.addEventListener('load',()=>{points=[];bodySrc=body.src;status.textContent=instructions[0];});
body.addEventListener('click',e=>{
 if(body.hidden||!body.naturalWidth)return;
 if(body.src!==bodySrc||points.length===4){points=[];bodySrc=body.src;}
 points.push(pixelPoint(body,e));
 if(points.length<4){status.textContent=instructions[points.length];return;}
 try{build.value=String(estimateBuild(points));refresh();status.textContent='Approximate body width estimated. Adjust to your preference.';}catch(e){status.textContent=e.message+'. Tap the top of the head to restart.';points=[];}
});
for(const el of [skin,height,build])el.addEventListener('input',refresh);
function resetAppearance(){points=[];skin.value='#b98465';height.value='1.80';build.value='1';refresh();status.textContent='Select photos or adjust the controls manually.';}
$('clear').addEventListener('click',resetAppearance);$('appearance-reset').addEventListener('click',resetAppearance);
$('selfie-clear').addEventListener('click',()=>{skin.value='#b98465';refresh();});
$('body-clear').addEventListener('click',()=>{points=[];build.value='1';refresh();});
refresh();
