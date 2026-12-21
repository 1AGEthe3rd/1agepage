import {authorize,getAccessToken,client,saveProfile} from './pillar.mjs';
const root=document.querySelector('main'),error=document.querySelector('#error');
const api='https://page-identity-api-staging.up.railway.app/api/plus/';
const home=new URLSearchParams(location.search).get('surface')==='home';
const origin=home?'https://1age.com':'https://1age.plus';
const embedded=parent!==window;
const send=data=>{if(embedded)parent.postMessage({kind:'plus-panel',...data},origin);};
const money=n=>'$'+(n/100).toFixed(2);
const date=t=>new Date(t).toLocaleString();
const standalonePage=!embedded&&new URLSearchParams(location.search).get('surface')==='page';
const query=new URLSearchParams(location.search);
const fromMenu=standalonePage&&query.get('from')==='menu'&&opener;
if(!embedded)document.body.classList.add('standalone');
let busy=false,started=false,code='';
function add(tag,text='',container=root){
 const el=document.createElement(tag);el.textContent=text;container.append(el);return el;
}
function link(label,url,box=root){
 const a=add('a',label,box);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a;
}
function button(text,fn,box=root,primary=false){
 const b=add('button',text,box);b.type='button';if(primary)b.className='primary';
 b.onclick=async()=>{
  if(busy)return;
  busy=b.disabled=true;error.textContent='';
  try{await fn();}catch(e){error.textContent=e.message||'Try again.';}
  finally{busy=b.disabled=false;}
 };
 return b;
}
async function call(path,body){
 const r=await fetch(api+path,{method:body?'POST':'GET',credentials:'omit',cache:'no-store',redirect:'error',
  headers:{Authorization:'Bearer '+await getAccessToken(),...(body?{'Content-Type':'application/json'}:{})},
  body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(20000)});
 if(r.status===401){signedOut();throw Error('Sign in again.');}
 if(!r.ok)throw Error('Request unavailable. Refresh your membership.');
 return r.status===204?null:r.json();
}
function signedOut(){
 root.replaceChildren();send({handle:null,active:false});
 if(home)return;
 add('h2',standalonePage?'1AGE Page':'Continue with Page');
 if(standalonePage){
  link('Open the Page pillar','https://1age.page/');
  link('Optional Plus membership','https://1age.plus/?src=page');
 }
 add('p','Use your existing 1AGE account or create a free Page account. No payment is required.');
 const registering=query.get('register')==='1';
 button('Sign in',async()=>{await authorize('login');await show();},root,!registering);
 button('Create free Page',async()=>{await authorize('register');await show();},root,registering);
}
function field(box,label,type='text'){
 const l=add('label',label,box);const i=add('input','',l);i.type=type;return i;
}
async function show(){
 const profile=await client.profile();
 root.replaceChildren();
 if(!profile){
  if(home){send({handle:null});return;}
  add('h2','Finish your free Page profile');
  const handle=field(root,'Permanent username • 3–40 lowercase letters, numbers or underscores');
  const name=field(root,'Display name');
  button('Save private profile',async()=>{
   await saveProfile({handle:handle.value.trim(),display_name:name.value.trim(),bio:'',discoverable:false});
   await show();
  },root,true);
  button('Sign out',logout);return;
 }
 const m=await call('me?code='+encodeURIComponent(code));
 send({handle:m.handle,active:!!m.active});
 if(home)return;
 if(fromMenu){
  opener.postMessage({kind:'plus-panel',confirmed:true,handle:m.handle,active:!!m.active},'https://1age.com');
  add('p','Signed in. Return to 1AGE to open your Page shortcuts.');
  button('Return to 1AGE',()=>window.close(),root,true);
 }
 add('small','@'+m.handle);
 if(standalonePage){
  link('Edit profile','https://1age.world/?entry=page&utility=profile');
  link('Character studio','https://1age.world/?entry=page&utility=character');
  link('Manage Plus','https://1age.plus/?src=page');
 }
 add('h2',m.active?'Plus active':m.orders.some(o=>o.state==='paid')?'Membership expired':'No active membership');
 if(m.active)add('p',(m.active.months===12?'Annual':'Monthly')+' · '+date(m.active.activated)+' – '+date(m.active.valid_until));
 add('p','Renewals cost $3.33 monthly and require your wallet approval.');
 if(!m.active){
  const terms=m.offer;
  const pending=m.orders.find(o=>o.state==='pending');
  const plan=pending?{...pending,code:pending.campaign}:terms;
  add('p',money(plan.cents)+' for '+plan.months+' month'+(plan.months===1?'':'s')+(plan.code?' · '+plan.code:''));
  if(!pending){
   const details=add('details');add('summary','Discount code',details);
   const discount=field(details,'Code');discount.value=code;
   button('Apply',async()=>{code=discount.value.trim().toLowerCase();await show();if(code&&code!==root.dataset.applied)error.textContent='Code unavailable.';},details);
   root.dataset.applied=terms.code||'';
  }
  if(m.enabled&&m.network==='devnet'){
   add('p','Devnet test only. Use test USDC on Solana. Wallet fees may apply. No real membership or charge.');
   button(pending?'Resume test payment':'Review test payment',()=>{
    send({checkout:true});
    const box=add('section');
    add('p',money(plan.cents)+' · '+plan.months+' months. Requires separate approval in Phantom or a compatible wallet.',box);
    button('Generate Devnet request',async()=>{
     const o=await call('order',{code:plan.code,cents:plan.cents,months:plan.months,approve:true});
     box.replaceChildren();
     const img=add('img','',box);img.alt='Solana Pay Devnet QR';img.src=o.qr;
     add('p','Expires '+date(o.expires),box);
     if(o.uri.startsWith('solana:'))link('Open wallet',o.uri,box);
     button('Check payment',async()=>{await call('check',{id:o.id});await show();},box);
    },box,true);
   },root,true);
  }else button('Checkout closed',()=>{}).disabled=true;
 }
 button('Refresh',show);button('Sign out',logout);
 const history=add('section');add('h2','Payment history',history);
 if(!m.orders.length)add('p','No payments yet.',history);
 for(const o of m.orders){
  const d=add('details','',history);add('summary',money(o.cents)+' · '+o.state+' · '+date(o.created_at),d);
  add('p',(o.state==='paid'?'1AGE Plus receipt ':'Order ')+o.id,d);
  add('p',o.months+' month(s) · '+m.network+' · USDC',d);
  if(o.activated)add('p',date(o.activated)+' – '+date(o.valid_until),d);
  if(o.signature)add('p',o.signature,d);
 }
 if(m.admin)admin();
}
async function logout(){
 try{await authorize('logout');}
 finally{
  if(fromMenu)opener.postMessage({kind:'plus-panel',confirmed:true,handle:null,active:false},'https://1age.com');
  signedOut();
 }
}
function admin(){
 const box=add('details');add('summary','Studio administration',box);
 const lookup=field(box,'Exact handle, order ID or signature');
 const report=add('pre','',box);
 button('View report',async()=>{
  const data=await call('admin?lookup='+encodeURIComponent(lookup.value.trim()));
  report.textContent=JSON.stringify(data,null,2);
 },box);
 button('Reconcile order ID',async()=>{await call('admin/reconcile',{id:lookup.value.trim()});await show();},box);
 const name=field(box,'Campaign code'),cents=field(box,'USD cents','number'),months=field(box,'Months (1 or 12)','number'),starts=field(box,'Start (local)','datetime-local'),ends=field(box,'End (local)','datetime-local');
 const pub=field(box,'Public offer','checkbox');
 button('Save campaign',async()=>{
  if(!confirm('Save this campaign?'))return;
  await call('admin/campaign',{code:name.value,cents:+cents.value,months:+months.value,public:pub.checked,starts:new Date(starts.value).toISOString(),ends:new Date(ends.value).toISOString()});
  await show();
 },box);
}
async function start(){
 if(started)return;started=true;
 new ResizeObserver(()=>send({height:document.body.offsetHeight})).observe(document.body);
 if(!home)signedOut();
 try{await authorize('silent');await show();}catch{if(home)send({handle:null,active:false});}
}
if(!embedded)start();
else{
 addEventListener('message',e=>{if(e.source===parent&&e.origin===origin&&e.data==='init-plus')start();});
 send({ready:true});
}
