// Loaded only by the existing World Page station. Credentials stay in memory here.
import {createSharedIdentityClient} from './shared-client.mjs';
import {normalizeAppearance, sampleColor, estimateBuild} from './appearance.mjs';
import {generateBaseCharacter} from './base-character.mjs';
const issuer='https://keycloak-staging-d1de8d8c.up.railway.app/realms/1age';
const apiOrigin='https://page-identity-api-staging.up.railway.app';
const callback='https://1age.page/identity/signin.html';
const clientId='1age-page';
const oidc=issuer+'/protocol/openid-connect/';
let session=null, pending=null, generation=0, refreshing=null;
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
async function exchange(params,epoch){
 const response=await fetch(oidc+'token',{method:'POST',body:new URLSearchParams({client_id:clientId,...params}),
  credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(!response.ok)throw Error('Session unavailable. Sign in again.');
 const tokens=await response.json();
 if(epoch!==generation||!tokens.access_token||!tokens.id_token||!tokens.expires_in)throw Error('Session unavailable.');
 session={...tokens,expires:Date.now()+tokens.expires_in*1000};
}
function clear(){
 generation++; session=null; refreshing=null;
 pending?.cancel();
}
async function getAccessToken(){
 if(!session)throw Error('Sign in first.');
 if(session.expires<Date.now()+30000){
  if(!refreshing){
   const epoch=generation;
   refreshing=exchange({grant_type:'refresh_token',refresh_token:session.refresh_token},epoch)
    .catch(e=>{if(epoch===generation)clear();throw e;}).finally(()=>{if(epoch===generation)refreshing=null;});
  }
  await refreshing;
 }
 return session.access_token;
}
const client=createSharedIdentityClient({apiOrigin,getAccessToken});
export function authorize(action){
 const silent=action==='silent';
 const account=location.origin==='https://1age.page';
 const logout=action==='logout';
 const hint=session?.id_token;
 clear();
 const epoch=generation;
 const state=(account?'plus-':'')+random(),verifier=random();
 let frame;
 if(silent){
  frame=document.createElement('iframe');frame.hidden=true;document.body.append(frame);
 }
 const popup=silent?frame.contentWindow:window.open('about:blank','Page_'+state,'popup,width=520,height=740');
 if(!popup)throw Error((logout?'Signed out of Page. ':'')+'Allow pop-ups to finish with Keycloak.');
 return new Promise((resolve,reject)=>{
  function finish(error){
   clearInterval(timer);
   removeEventListener('message',receive);
   pending=null;
   if(frame)frame.remove();else if(!popup.closed)popup.close();
   if(error)reject(error);
  }
  function receive(event){
   const data=event.data;
   if(event.origin!==new URL(callback).origin||event.source!==popup||data?.state!==state)return;
   finish();
   if(data.error)return reject(Error('Account action cancelled.'));
   if(logout)return resolve({});
   if(!data.code)return reject(Error('No sign-in code received.'));
   exchange({grant_type:'authorization_code',redirect_uri:callback,code:data.code,code_verifier:verifier},epoch).then(()=>resolve({}),reject);
  }
  const end=Date.now()+(silent?5500:600000);
  const timer=setInterval(()=>{if(popup.closed||Date.now()>end)finish(Error('Account window closed or expired.'));},600);
  pending={cancel:()=>finish(Error('Account action cancelled.'))};
  addEventListener('message',receive);
  if(logout){
   const form=document.createElement('form');
   form.method='post';form.action=oidc+'logout';form.target='Page_'+state;
   for(const [name,value] of Object.entries({client_id:clientId,id_token_hint:hint,post_logout_redirect_uri:callback,state})){
    const input=document.createElement('input');input.type='hidden';input.name=name;input.value=value;form.append(input);
   }
   document.body.append(form);form.submit();form.remove();
  }else{
   crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier)).then(bytes=>{
    if(epoch!==generation)return;
    popup.location.replace(oidc+(action==='register'?'registrations':'auth')+'?'+new URLSearchParams({
     client_id:clientId,redirect_uri:callback,response_type:'code',scope:'openid',state,...(silent?{prompt:'none'}:{}),
     code_challenge:encode(new Uint8Array(bytes)),code_challenge_method:'S256'}));
   }).catch(finish);
  }
 });
}
async function saveProfile(data){
 const r=await fetch(apiOrigin+'/api/page/profile',{method:'POST',headers:{Authorization:'Bearer '+await getAccessToken(),'Content-Type':'application/json'},
  body:JSON.stringify(data),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
 if(r.status===409)throw Error('That handle is taken or cannot be changed.');
 if(r.status===400)throw Error('Use 3–40 lowercase letters, digits or underscores and a display name.');
 if(!r.ok)throw Error('Profile could not be saved. Sign in again.');
 return {profile:await r.json()};
}
function binary(bytes){
 let s='';
 for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(s);
}
function choose(){
 return new Promise((resolve,reject)=>{
  const input=document.createElement('input');
  input.type='file';input.accept='image/jpeg,image/png,image/webp';
  input.oncancel=()=>reject(Error('No photo selected.'));
  input.onchange=async()=>{
   const file=input.files[0];
   try{
    if(!file||!input.accept.split(',').includes(file.type)||file.size>12582912)throw Error();
    const image=await createImageBitmap(file);
    try{
     if(Math.min(image.width,image.height)<128||image.width*image.height>40000000)throw Error();
     const scale=Math.min(1,640/Math.max(image.width,image.height));
     const canvas=document.createElement('canvas');
     canvas.width=Math.round(image.width*scale);canvas.height=Math.round(image.height*scale);
     canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
     resolve({png:canvas.toDataURL('image/png').split(',')[1]});
    }finally{image.close();}
   }catch{reject(Error('Select a readable JPEG, PNG or WebP, 128 pixels minimum and up to 12 MB.'));}
  };
  input.click();
 });
}
async function run(action,data){
 switch(action){
  case 'state':return {};
  case 'register':return registrationChoice();
  case 'login':case 'logout':return authorize(action);
  case 'profile':return {profile:await client.profile()};
  case 'saveProfile':return saveProfile(data);
  case 'photo':return choose();
  case 'sample':return {skin:sampleColor(data)};
  case 'measure':return {build:estimateBuild(data)};
  case 'generate':return {model:binary(generateBaseCharacter(normalizeAppearance(data)).glb)};
  case 'save':return {revision:(await client.saveCharacter(normalizeAppearance(data))).revision};
  case 'load':{
   const meta=await client.character();
   if(!meta)throw Error('No saved character yet.');
   const bytes=new Uint8Array(await client.downloadCharacter(meta.revision));
   if(!bytes.length||bytes.length>1048576)throw Error('Invalid character.');
   return {appearance:normalizeAppearance(meta.appearance),model:binary(bytes),revision:meta.revision};
  }
  default:throw Error('Unsupported Page action.');
 }
}
if(location.origin==='https://1age.world'){
 window.PagePillar=Object.freeze({
  send(action,json,reply){
   run(action,JSON.parse(json)).then(data=>reply(JSON.stringify({...data,signed:!!session})),
    e=>reply(JSON.stringify({error:e.message||'Service unavailable',signed:!!session})));
  }
 });
 addEventListener('pagehide',clear);
}

export {getAccessToken,client,saveProfile};
function registrationChoice(){
 return new Promise((resolve,reject)=>{
  const d=document.createElement('dialog');
  d.style.cssText='background:#020806;color:white;border:1px solid #1bfd9c;border-radius:24px;padding:24px;font:16px/1.5 system-ui;width:min(90vw,390px)';
  const heading=document.createElement('strong');
  heading.textContent='Create your 1AGE account';
  d.append(heading);
  for(const [action,text] of [['free','1AGE Page · Free'],['plus','1AGE Plus · Optional membership'],['cancel','Cancel']]){
   const b=document.createElement('button');
   b.style.cssText='font:inherit;display:block;color:#1bfd9c;width:100%;border:1px solid #1bfd9c;border-radius:24px;background:black;margin-top:12px;padding:10px';
   b.textContent=text;d.append(b);
   b.onclick=()=>{
    if(action==='cancel'){d.close();return;}
    d.remove();
    if(action==='plus'){
     fetch(apiOrigin+'/api/plus/metric',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({event:'page_plus',source:'page'}),credentials:'omit'}).catch(()=>{});
     window.open('https://1age.plus/?src=page#join','_blank','noopener');
     resolve({});return;
    }
    authorize('register').then(resolve,reject);
   };
  }
  const detail=document.createElement('p');
  detail.textContent='Page includes profile and character tools. Membership is optional. Payments are currently closed.';
  d.insertBefore(detail,d.lastChild);
  fetch(apiOrigin+'/api/plus/offer',{credentials:'omit'}).then(r=>r.json()).then(({offer:o})=>{
   const sale=o.code==='christmas'&&o.months===1&&o.cents===111;
   detail.textContent='Page includes profile and character tools. '+(sale?'Plus costs $1.11 per month for the first 3 months through Jan 31, 2027 at 11:59 PM Pacific. Save $6.66 against three monthly payments. Then ':'Plus costs ')+'$3.33 monthly with approval each time. Payments are closed. Create Page for free either way.';
  }).catch(()=>{});
  d.onclose=()=>{d.remove();reject(Error('Registration cancelled.'));};
  document.body.append(d);d.showModal();
 });
}
