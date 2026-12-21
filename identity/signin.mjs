// Only the originating Page surface receives its single-use PKCE code.
const q=new URLSearchParams(location.search);
history.replaceState(null,'',location.pathname);
const state=q.get('state');
const page=state?.startsWith('plus-');
const target=page&&parent!==window?parent:opener;
if(target&&state)target.postMessage({state,code:q.get('code'),error:q.get('error')},page?'https://1age.page':'https://1age.world');
else location.replace('https://1age.page/');
