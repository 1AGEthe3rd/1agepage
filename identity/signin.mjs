import {mountAccountStudio} from './account-studio.mjs';
const issuer='https://keycloak-staging-d1de8d8c.up.railway.app/realms/1age';
const clientId='1age-page';
const redirectUri='https://1age.page/identity/signin.html';
const status=document.querySelector('#status');
const buttons=[document.querySelector('#login'),document.querySelector('#register')];
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll('+','-').replaceAll('/','_').replaceAll('=','');
const random=()=>encode(crypto.getRandomValues(new Uint8Array(32)));
const key='1age.page.pkce';
async function begin(register){
 const verifier=random(),state=random();
 const challenge=encode(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
 sessionStorage.setItem(key,JSON.stringify({verifier,state,created:Date.now()}));
 const url=new URL(issuer+'/protocol/openid-connect/auth');
 url.search=new URLSearchParams({client_id:clientId,redirect_uri:redirectUri,response_type:'code',scope:'openid',state,code_challenge:challenge,code_challenge_method:'S256',...(register?{prompt:'create'}:{})});
 location.assign(url.href);
}
async function init(){
 if(JSON.parse(document.querySelector('#identity-config').textContent).accountEnabled!==true){status.textContent='Account sign-in is being configured. Try the local Character Studio now.';return;}
 if(location.origin!=='https://1age.page')throw Error('Account entry requires the configured HTTPS origin.');
 const params=new URLSearchParams(location.search);
 if(params.has('code')||params.has('error')){
  history.replaceState(null,'',location.pathname);
  const saved=JSON.parse(sessionStorage.getItem(key)||'null');sessionStorage.removeItem(key);
  if(!saved||saved.state!==params.get('state')||Date.now()-saved.created>600000)throw Error('Session expired. Reopen account entry.');
  if(params.has('error'))throw Error('Sign-in was not completed.');
  const r=await fetch(issuer+'/protocol/openid-connect/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'authorization_code',client_id:clientId,redirect_uri:redirectUri,code:params.get('code'),code_verifier:saved.verifier}),cache:'no-store',redirect:'error'});
  if(!r.ok)throw Error('Account exchange failed.');
  const result=await r.json();
  if(typeof result.access_token!=='string')throw Error('Missing access token.');
  const config=JSON.parse(document.querySelector('#identity-config').textContent);
  let apiOrigin;try{apiOrigin=new URL(config.apiOrigin);if(apiOrigin.protocol!=='https:'||apiOrigin.origin!==config.apiOrigin)throw Error();}catch{throw Error('Account API is not configured yet.');}
  const token=result.access_token,expires=Date.now()+Math.max(0,Number(result.expires_in)||0)*1000;
  const getAccessToken=()=>{if(Date.now()>=expires-5000)throw Error('Session expired. Sign in again.');return token;};
  const studio=document.querySelector('#account-studio');studio.hidden=false;
  status.textContent='Signed in. Your personal studio is ready.';
  buttons[0].textContent='Sign in again';buttons[0].disabled=false;buttons[0].onclick=()=>begin(false).catch(e=>{status.textContent=e.message;});
  await mountAccountStudio(studio,{apiOrigin:apiOrigin.origin,getAccessToken});
  document.querySelector('#world-link').hidden=false;
  return;
 }
 const r=await fetch(issuer+'/.well-known/openid-configuration',{cache:'no-store',redirect:'error'});
 if(!r.ok||(await r.json()).issuer!==issuer)throw Error('Account service is not configured yet.');
 buttons.forEach((b,i)=>{b.disabled=false;b.onclick=()=>begin(i===1).catch(e=>{status.textContent=e.message;});});
 status.textContent='Choose an account option.';
}
init().catch(e=>{status.textContent=e.message;});
