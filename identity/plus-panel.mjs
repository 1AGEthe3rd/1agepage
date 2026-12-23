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
if(embedded&&!home)document.body.classList.add('plus-embed');
if(!embedded){
 document.body.classList.add('page-account');
 const brand=document.createElement('header');
 brand.className='cash-style-brand';
 brand.innerHTML='<app-menu></app-menu>'+(standalonePage?'Page':'Plus');
 root.before(brand);
}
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
 if(!r.ok&&path==='admin/payments')throw Error((await r.json().catch(()=>null))?.error||'Access denied or stale configuration. Reload.');
 if(!r.ok)throw Error('Request unavailable. Refresh your membership.');
 return r.status===204?null:r.json();
}
function signedOut(){
 root.replaceChildren();send({handle:null,active:false});
 if(home)return;
 if(!embedded)add('h2',standalonePage?'Your account':'Continue with Page');
 if(standalonePage){
  link('Open the Page pillar','https://1age.page/');
  link('Optional Plus membership','https://1age.plus/?src=page');
 }
 add('p',embedded?'Continue with Page':'Use your existing 1AGE account or create a free Page account. No payment is required.');
 const registering=query.get('register')==='1';
 button('Sign in',async()=>{await authorize('login');await show();},root,!registering);
 button('Create free Page',async()=>{await authorize('register');await show();},root,registering);
}
function field(box,label,type='text'){
 const l=add('label',label,box);const i=add('input','',l);i.type=type;return i;
}
function paymentOptions(m){
 const settings=add('fieldset');
 settings.style.cssText='border:1px solid #324039;border-radius:12px;min-width:0;margin:12px 0';
 add('legend',m.active?'Payment settings':'Payment options',settings);
 function option(type,text,checked,disabled=false){
  const label=add('label','',settings);
  label.style.cssText='display:block;padding:8px 0';
  const input=add('input','',label);
  input.style.cssText='display:inline-block;width:18px;height:18px;min-height:0;vertical-align:middle;padding:0;accent-color:#1bfd9c';
  input.type=type;input.checked=checked;input.disabled=disabled;
  if(type==='radio')input.name='payment-method';
  label.append(text);
  return input;
 }
 option('radio','Manual Pay — Approve each monthly payment.',true);
 option('radio','AutoPay — Unavailable. One authorization for recurring Solana payments.',false,true);
 add('p','Same price and benefits. No payment means no renewal or debt.',settings);
 const reminders=option('checkbox','Show renewal reminders in Plus',m.reminders!==false);
 reminders.onchange=async()=>{
  reminders.disabled=true;
  try{await call('preferences',{method:'manual',reminders:reminders.checked});await show();}
  catch{reminders.checked=!reminders.checked;error.textContent='Could not save reminders. Try again.';}
  finally{reminders.disabled=false;}
 };
 const paid=m.active||m.orders.find(o=>o.state==='paid');
 if(!paid||!m.reminders)return;
 const due=Date.parse(paid.valid_until);
 if(!Number.isFinite(due))return;
 const notice=add('p','',settings);
 notice.setAttribute('role','status');
 function remind(){
  if(!notice.isConnected)return;
  const left=due-Date.now();
  if(left<=0){notice.textContent='Membership expired. Renew manually when ready. No balance is owed.';return;}
  if(left<=3*86400000)notice.textContent='Manual renewal due '+date(due)+'. Approve payment after expiry to continue.';
  setTimeout(remind,Math.min(left,86400000,left>3*86400000?left-3*86400000:left));
 }
 remind();
 if(due<=Date.now())return;
 button('Add calendar reminder',()=>{
  const stamp=t=>new Date(t).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
  const event=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//1AGE//Plus//EN','BEGIN:VEVENT',
   'UID:plus-'+due+'@1age.plus','DTSTAMP:'+stamp(Date.now()),'DTSTART:'+stamp(due),
   'SUMMARY:Renew 1AGE Plus manually','URL:https://1age.plus/','BEGIN:VALARM','TRIGGER:PT0S',
   'ACTION:DISPLAY','DESCRIPTION:1AGE Plus renewal','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([event],{type:'text/calendar;charset=utf-8'}));
  a.download='plus-renewal.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
 },settings);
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
 if(!embedded&&query.get('section')==='payments'){
  add('p','Page profile ID · '+m.profileId);
  if(m.founder){const panel=add('section');panel.id='payments';await payments(panel);}
  else add('p','Founder access required.');
  button('Sign out',logout);return;
 }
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
 if(!standalonePage)paymentOptions(m);
 if(m.offer?.code==='christmas'&&m.offer.remaining)add('p','$1.11/month for '+m.offer.remaining+(m.offer.remaining===1?' more month':' months')+', then $3.33/month. Approve each payment.');
 else add('p','Renewals cost $3.33 monthly and require your wallet approval.');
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
  if(m.enabled&&['devnet','mainnet-beta'].includes(m.network)){
   const live=m.network==='mainnet-beta';
   add('p',live?'Pay with USDC on Solana Mainnet. Wallet fees may apply. Each payment requires approval.':'Devnet test only. Use test USDC on Solana. Wallet fees may apply. No real membership or charge.');
   button(live?(pending?'Resume payment':'Review payment'):(pending?'Resume test payment':'Review test payment'),()=>{
    send({checkout:true});
    const box=add('section');
    add('p',money(plan.cents)+' · '+plan.months+' months. Requires separate approval in Phantom or a compatible wallet.',box);
    button(live?'Generate payment request':'Generate Devnet request',async()=>{
     const o=await call('order',{code:plan.code,cents:plan.cents,months:plan.months,method:'manual',approve:true});
     box.replaceChildren();
     const img=add('img','',box);img.alt=live?'Solana Pay Mainnet QR':'Solana Pay Devnet QR';img.src=o.qr;
     add('p','Expires '+date(o.expires),box);
     if(o.uri.startsWith('solana:')){
      const checkout='https://1age.page/identity/plus.html?v=payments4';
      link('Open Plus in Phantom browser','https://phantom.app/ul/browse/'+encodeURIComponent(checkout)+'?ref='+encodeURIComponent('https://1age.page'),box);
      add('p','On another device, scan this QR with a compatible Solana Pay wallet. On this phone, open Plus in Phantom, sign in and resume your pending payment. The generic wallet link may open a different installed wallet.',box);
      link('Open compatible Solana Pay wallet',o.uri,box);
     }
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
 if(m.admin)admin(m.founder);
}
async function logout(){
 try{await authorize('logout');}
 finally{
  if(fromMenu)opener.postMessage({kind:'plus-panel',confirmed:true,handle:null,active:false},'https://1age.com');
  signedOut();
 }
}
async function payments(box,body){
 const data=await call('admin/payments',body);
 box.replaceChildren();
 add('h2','Founder payments',box);
 add('p','Cash + Plus · '+data.network+' · '+(data.enabled?'Plus live payments enabled':'Live payments disabled'),box);
 add('p','Configuration revision · '+data.revision+' · '+(data.requested?'Review requested':'Review not requested'),box);
 add('h3','Readiness',box);
 for(const [name,ok] of Object.entries(data.checks)){
  add('p',(ok?'✓ Complete · ':'Missing · ')+name,box).className=ok?'ok':'missing';
 }
 for(const reason of data.blockers)add('p',reason,box).className='missing';
 if(data.network!=='mainnet-beta')return;
 add('p','Cash treasury · '+data.cash,box);
 add('p','Use public addresses only. Never enter a private key or recovery phrase.',box);
 const fields={},s=data.settings;
 let dirty=false;
 const mark=()=>{dirty=true;request.disabled=true;status.textContent='Save changes before verification.';};
 for(const [key,title] of Object.entries({wallet:'Plus revenue wallet · Solana public address',merchant:'Registered merchant name',support:'Support email or HTTPS address',terms:'Terms URL',privacy:'Privacy URL',refunds:'Refund policy URL',admins:'Studio administrators · Page profile IDs, comma separated'})){
  const input=fields[key]=field(box,title);
  input.value=key==='admins'?(s.admins||[]).join(', '):s[key]||'';
  input.autocomplete='off';input.spellcheck=false;input.oninput=mark;
 }
 add('p','Administrators can access reports, reconciliation and campaigns. Founder controls stay private.',box);
 for(const [key,title] of [['compliance','I have completed the licensing and compliance review.'],['benefits','I approve the Plus benefits.']]){
  const label=add('label','',box),input=fields[key]=add('input','',label);
  input.type='checkbox';input.checked=!!s[key];input.onchange=mark;label.append(title);
 }
 const status=add('p','',box);status.role='status';
 const update=async(action,extra={})=>{
  status.textContent=action==='verify'?'Verifying Mainnet wallets…':'Saving configuration…';
  try{await payments(box,{action,revision:data.revision,...extra});const feedback=add('p',action==='verify'?'Verification request completed. Review readiness above.':'Configuration updated.',box);feedback.role='status';feedback.scrollIntoView({block:'nearest'});}
  catch(e){status.textContent=e.message;status.scrollIntoView({block:'nearest'});}
 };
 button('Save configuration',()=>{
  const settings=Object.fromEntries(Object.entries(fields).map(([k,i])=>[k,i.type==='checkbox'?i.checked:i.value.trim()]));
  settings.admins=settings.admins?settings.admins.split(',').map(v=>v.trim().toLowerCase()):[];
  if(JSON.stringify(settings.admins)!==JSON.stringify(s.admins||[])&&!window.confirm('Replace delegated administrators with these Page IDs? '+(settings.admins.join(', ')||'None')))return;
  return update('save',{settings});
 },box,true);
 button('Verify Mainnet wallets',()=>{if(dirty){status.textContent='Save changes before verification.';status.scrollIntoView({block:'nearest'});return;}return update('verify');},box);
 const verify=box.lastElementChild;verify.disabled=!s.wallet;
 add('p',data.enabled?'Live payments enabled.':data.requested?'Activation review requested. Payments remain disabled.':'A review request never enables charges.',box);
 button('Request activation review',()=>{
  if(!dirty&&window.confirm('Submit this saved configuration for review?'))return update('request',{confirm:'REQUEST REVIEW'});
 },box);
 const request=box.lastElementChild;
 request.disabled=data.requested||!Object.values(data.checks).every(Boolean);
 if(data.requested)button('Withdraw request',()=>update('revoke'),box);
 if(!data.enabled){button('Enable live payments · Blocked',()=>{},box);box.lastElementChild.disabled=true;}
}
function admin(founder){
 const box=add('details');add('summary','Studio administration',box);
 if(founder)link('Founder payments','https://1age.page/identity/plus.html?section=payments',box);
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
