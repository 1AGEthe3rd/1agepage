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
   const note=document.createElement('p');note.textContent='Generate a stylized model locally. Photos stay on this device. Save your appearance to your account using the button below.';
   const capture=document.createElement('iframe');capture.title='Private local photo capture';capture.src=new URL('./character-capture.html',import.meta.url).href;capture.style.width='100%';capture.style.minHeight='640px';capture.style.border='0';
   const save=document.createElement('button');save.type='button';save.textContent='Save character to account';save.disabled=true;
   const load=document.createElement('button');load.type='button';load.textContent='Load saved appearance';load.disabled=true;
   const getFields=()=>{const doc=capture.contentDocument;if(!doc)throw Error('Character editor unavailable');const fields=['appearance-height','appearance-build','appearance-skin'].map(id=>doc.getElementById(id));if(fields.some(x=>!x))throw Error('Character editor not ready');return fields;};
   capture.addEventListener('load',()=>{try{getFields();save.disabled=load.disabled=false;}catch{save.disabled=load.disabled=true;}});
   save.onclick=async()=>{save.disabled=load.disabled=true;try{const [height,build,skin]=getFields();const result=await client.saveCharacter({height:Number(height.value),build:Number(build.value),skin:skin.value});if(current===sequence)status.textContent='Character saved. Revision '+result.revision+'.';}catch(e){if(current===sequence)status.textContent=e.message;}finally{if(current===sequence)save.disabled=load.disabled=false;}};
   load.onclick=async()=>{save.disabled=load.disabled=true;try{const model=await client.character();if(current!==sequence)return;if(!model?.appearance){status.textContent='No saved appearance available.';return;}const fields=getFields();[model.appearance.height,model.appearance.build,model.appearance.skin].forEach((v,i)=>{fields[i].value=String(v);fields[i].dispatchEvent(new Event('input',{bubbles:true}));});capture.contentDocument.getElementById('generate-character')?.click();status.textContent='Saved appearance loaded.';}catch(e){if(current===sequence)status.textContent=e.message;}finally{if(current===sequence)save.disabled=load.disabled=false;}};
   panel.append(title,note,capture,save,load);status.textContent='';
  }catch(e){if(current===sequence)status.textContent=e.message;}
 }
 profile.onclick=openProfile;character.onclick=openCharacter;
 await openProfile();
}
