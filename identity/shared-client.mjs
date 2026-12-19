// Integration client; applications must supply a trusted HTTPS API and access-token provider.
export function createSharedIdentityClient({apiOrigin,getAccessToken,fetcher=fetch}){
 const base=new URL(apiOrigin);
 if(base.protocol!=='https:'||base.username||base.password||base.pathname!=='/'||base.search||base.hash)throw Error('Trusted HTTPS API origin required');
 if(typeof getAccessToken!=='function')throw Error('Access token provider required');
 async function request(path,{method='GET',body,binary=false}={}){
  const token=await getAccessToken();
  if(typeof token!=='string'||!token||/\s/.test(token))throw Error('Sign in required');
  const response=await fetcher(new URL(path,base),{method,body:body===undefined?undefined:JSON.stringify(body),headers:{Authorization:'Bearer '+token,Accept:binary?'model/gltf-binary':'application/json',...(body===undefined?{}:{'Content-Type':'application/json'})},credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(response.status===404&&method==='GET'&&!binary)return null;
  if(response.status===401||response.status===403)throw Error('Sign in again');
  if(!response.ok)throw Error('Identity service unavailable');
  return binary?response.arrayBuffer():response.json();
 }
 return Object.freeze({
  async profile(){const p=await request('/api/page/profile');if(p&&(!p.id||typeof p.handle!=='string'||typeof p.display_name!=='string'))throw Error('Invalid profile');return p;},
  async character(){const c=await request('/api/page/character');if(c&&(c.schemaVersion!==1||c.format!=='glb'||c.rigVersion!=='oneage-humanoid-v1'||!Number.isSafeInteger(c.revision)||c.revision<1||new URL(c.assetUrl).protocol!=='https:'))throw Error('Unsupported character');return c;},
  async saveCharacter(appearance){return request('/api/page/character',{method:'POST',body:appearance});},
  async downloadCharacter(revision){if(!Number.isSafeInteger(revision)||revision<1)throw Error('Invalid character revision');return request('/api/page/character/model?revision='+revision,{binary:true});}
 });
}
