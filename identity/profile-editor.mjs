export async function mountProfileEditor(root,{apiOrigin,getAccessToken}){
 const base=new URL(apiOrigin);
 if(base.protocol!=='https:'||base.origin!==apiOrigin)throw Error('Explicit HTTPS API origin required');
 root.replaceChildren();
 const form=document.createElement('form');
 form.innerHTML='<h2>Your 1AGE profile</h2><label>Unique handle <input name="handle" required minlength="3" maxlength="40" pattern="[a-z0-9_]{3,40}" autocomplete="off"></label><label>Display name <input name="display_name" required maxlength="60"></label><label>Biography <textarea name="bio" maxlength="500"></textarea></label><label><input type="checkbox" name="discoverable"> Make my profile discoverable</label><button type="submit" disabled>Save profile</button><p role="status"></p>';
 root.append(form);
 const f=form.elements,status=form.querySelector('[role=status]'),button=form.querySelector('button');
 async function request(method,body){
  const token=await getAccessToken();
  if(typeof token!=='string'||!token||/\s/.test(token))throw Error('Sign in required');
  const r=await fetch(new URL('/api/page/profile',base),{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined,cache:'no-store',credentials:'omit',redirect:'error'});
  if(method==='GET'&&r.status===404)return null;
  if(r.status===409)throw Error('Handle unavailable or cannot be changed.');
  if(r.status===401||r.status===403)throw Error('Sign in again.');
  if(!r.ok)throw Error('Profile service unavailable.');
  return r.json();
 }
 function populate(p){if(!p)return;f.handle.value=p.handle;f.handle.readOnly=true;f.display_name.value=p.display_name;f.bio.value=p.bio||'';f.discoverable.checked=p.discoverable===true;}
 try{populate(await request('GET'));button.disabled=false;status.textContent='Your profile is private unless you enable discovery.';}catch(e){status.textContent=e.message;}
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(button.disabled)return;button.disabled=true;
  try{const p=await request('POST',{handle:f.handle.value,display_name:f.display_name.value.trim(),bio:f.bio.value,discoverable:f.discoverable.checked});populate(p);status.textContent='Profile saved.';}catch(e){status.textContent=e.message;}finally{button.disabled=false;}
 });
}
