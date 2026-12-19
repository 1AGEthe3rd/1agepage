import {Router,raw} from 'express';
import {randomUUID} from 'node:crypto';
// Storage adapter must keep objects private. Image inspector must decode and
// re-encode pixels, strip metadata, and enforce pixel limits before returning.
export function photoInputRoutes({pool,identity,storage,inspectImage}){
 const router=Router();
 router.post('/character/inputs/:kind',identity,raw({type:['image/jpeg','image/png','image/webp'],limit:'12mb'}),async(req,res)=>{
  const kind=req.params.kind;
  if(!['selfie','full_body'].includes(kind)||req.get('X-Photo-Consent')!=='yes'||!Buffer.isBuffer(req.body))return res.status(400).json({error:'Valid photo and explicit consent required'});
  let db,key,stored=false,committed=false;
  try{
   const image=await inspectImage(req.body,{maxPixels:40000000,minDimension:128,output:'jpeg',stripMetadata:true});
   if(!Buffer.isBuffer(image)||image.length>12*1024*1024)return res.status(400).json({error:'Invalid image'});
   db=await pool.connect();await db.query('BEGIN');
   const p=await db.query('SELECT id FROM page_profiles WHERE issuer=$1 AND subject=$2 FOR UPDATE',[req.identity.issuer,req.identity.subject]);
   if(!p.rowCount){await db.query('ROLLBACK');return res.status(409).json({error:'Create profile first'});}
   const id=p.rows[0].id;
   const old=await db.query('SELECT object_key FROM page_character_inputs WHERE profile_id=$1 AND kind=$2',[id,kind]);
   key='character-inputs/'+id+'/'+randomUUID()+'.jpg';
   await storage.putPrivate(key,image,{contentType:'image/jpeg',expiresIn:86400});stored=true;
   await db.query("INSERT INTO page_character_inputs(profile_id,kind,object_key,consent_at,expires_at) VALUES($1,$2,$3,now(),now()+interval '24 hours') ON CONFLICT(profile_id,kind) DO UPDATE SET object_key=EXCLUDED.object_key,consent_at=EXCLUDED.consent_at,expires_at=EXCLUDED.expires_at",[id,kind,key]);
   await db.query('COMMIT');committed=true;
   if(old.rowCount)await storage.remove(old.rows[0].object_key).catch(()=>{});
   res.status(201).json({kind,status:'received',expiresIn:86400});
  }catch{
   if(db&&!committed)await db.query('ROLLBACK').catch(()=>{});
   if(stored&&!committed)await storage.remove(key).catch(()=>{});
   res.status(503).json({error:'Photo could not be processed'});
  }finally{db?.release();}
 });
 return router;
}
