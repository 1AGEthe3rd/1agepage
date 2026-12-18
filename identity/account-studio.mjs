import {mountProfileEditor} from './profile-editor.mjs';
import {createSharedIdentityClient} from './shared-client.mjs';
export async function mountAccountStudio(root,{apiOrigin,getAccessToken}){
 const client=createSharedIdentityClient({apiOrigin,getAccessToken});
 root.replaceChildren();
 const heading=document.createElement('h1');heading.textContent='1AGE Personal Studio';
 const nav=document.createElement('nav');
 const profile=document.createElement('button');profile.textContent='Profile studio';
 const character=document.createElement('button');character.textContent='Character studio';
 const status=document.createElement('p');status.setAttribute('role','status');
 const panel=document.createElement('section');
 nav.append(profile,character);root.append(heading,nav,status,panel);
 let sequence=0;
 async function openProfile(){
  const current=++sequence;status.textContent='';panel.replaceChildren();
  const editor=document.createElement('div');panel.append(editor);
  try{await mountProfileEditor(editor,{apiOrigin,getAccessToken});}
  catch(e){if(current===sequence)status.textContent=e.message;}
 }
 async function openCharacter(){
  const current=++sequence;status.textContent='Checking profile…';
  try{
   const p=await client.profile();if(current!==sequence)return;
   if(!p){status.textContent='Save your profile before creating a character.';return;}
   panel.replaceChildren();
   const title=document.createElement('h2');title.textContent='Character studio — @'+p.handle;
   const note=document.createElement('p');note.textContent='Generate a stylized model locally. Photos stay on this device; account saving is not yet available.';
   const capture=document.createElement('iframe');capture.title='Private local photo capture';capture.src=new URL('./character-capture.html',import.meta.url).href;capture.style.width='100%';capture.style.minHeight='640px';capture.style.border='0';
   panel.append(title,note,capture);status.textContent='';
  }catch(e){if(current===sequence)status.textContent=e.message;}
 }
 profile.onclick=openProfile;character.onclick=openCharacter;
 await openProfile();
}
