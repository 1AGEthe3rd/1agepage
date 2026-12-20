// Keycloak callback only. Never put account tokens in a URL or browser storage.
const params=new URLSearchParams(location.search);
history.replaceState(null,'',location.pathname);
if(window.opener && params.has('state')){
 window.opener.postMessage({state:params.get('state'),code:params.get('code'),error:params.get('error')},'https://1age.world');
}else location.replace('https://1age.page/');
