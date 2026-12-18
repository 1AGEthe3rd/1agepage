import {Router} from 'express';
import {validateCharacterManifest} from './character-contract.mjs';

// Called only by trusted generation worker after validating the actual GLB.
// Never expose this function directly as a browser-controlled write endpoint.
export async function saveGeneratedCharacter(pool,profileId,manifest){
 const m=validateCharacterManifest(manifest);
 if(m.assetKey.split('/')[1]!==profileId)throw Error('Asset ownership mismatch');
 const r=await pool.query(
 'INSERT INTO page_characters(profile_id,revision,rig_version,asset_key) VALUES($1,$2,$3,$4) ON CONFLICT(profile_id) DO UPDATE SET revision=EXCLUDED.revision,rig_version=EXCLUDED.rig_version,asset_key=EXCLUDED.asset_key,updated_at=now() WHERE page_characters.revision<EXCLUDED.revision RETURNING revision,rig_version,updated_at',
 [profileId,m.revision,m.rigVersion,m.assetKey]);
 if(!r.rowCount)throw Error('Stale character revision');
 return r.rows[0];
}
export function characterRoutes(pool,identity,signPrivateAsset){
 const router=Router();
 router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
 router.get('/character',identity,async(req,res)=>{
  try{
   const {issuer,subject}=req.identity;
   const r=await pool.query('SELECT c.revision,c.rig_version,c.asset_key,c.updated_at FROM page_characters c JOIN page_profiles p ON p.id=c.profile_id WHERE p.issuer=$1 AND p.subject=$2',[issuer,subject]);
   if(!r.rowCount)return res.status(404).json({error:'No saved character'});
   const c=r.rows[0];
   const assetUrl=await signPrivateAsset(c.asset_key,{expiresIn:300});
   if(new URL(assetUrl).protocol!=='https:')throw Error('Invalid asset URL');
   res.json({schemaVersion:1,format:'glb',revision:c.revision,rigVersion:c.rig_version,assetUrl,expiresIn:300,updatedAt:c.updated_at});
  }catch{res.status(503).json({error:'Character temporarily unavailable'});}
 });
 return router;
}
