const $=id=>document.getElementById(id);
const selected=new Map(), generations=new Map();
const types=new Set(['image/jpeg','image/png','image/webp']);
function status(message){$('status').textContent=message??(selected.size===2?'Both photos ready locally. Adjust appearance and generate your model.':'Select both photographs.');}
function clear(kind){generations.set(kind,(generations.get(kind)||0)+1);const old=selected.get(kind);if(old)URL.revokeObjectURL(old.url);selected.delete(kind);const img=$(kind+'-preview');img.removeAttribute('src');img.hidden=true;for(const suffix of ['camera','file'])$(kind+'-'+suffix).value='';status();}
async function choose(kind,file){if(!file)return;clear(kind);const version=generations.get(kind);
 if(!types.has(file.type)||file.size>12*1024*1024||!file.size){status('Choose a JPEG, PNG or WebP image up to 12 MB.');return;}
 const url=URL.createObjectURL(file);
 try{const img=new Image();img.src=url;await img.decode();if(img.naturalWidth<128||img.naturalHeight<128||img.naturalWidth*img.naturalHeight>40000000)throw Error('Unsupported image dimensions');
 if(generations.get(kind)!==version){URL.revokeObjectURL(url);return;}
 selected.set(kind,{file,url});const preview=$(kind+'-preview');preview.src=url;preview.hidden=false;status();
 }catch{URL.revokeObjectURL(url);if(generations.get(kind)===version)status('Image could not be read or has unsupported dimensions.');}
}
for(const kind of ['selfie','body']){for(const suffix of ['camera','file'])$(kind+'-'+suffix).addEventListener('change',e=>choose(kind,e.target.files[0]));$(kind+'-clear').onclick=()=>clear(kind);}
$('clear').onclick=()=>{clear('selfie');clear('body');};
addEventListener('pagehide',()=>{clear('selfie');clear('body');});
