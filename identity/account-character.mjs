import {Router} from 'express';
import {randomUUID} from 'node:crypto';
import {normalizeAppearance} from './appearance.mjs';
import {generateBaseCharacter} from './base-character.mjs';
import {RIG_VERSION} from './character-contract.mjs';

export function accountCharacterRoutes(pool,identity,apiOrigin){
 const router=Router();
 const origin=new URL(apiOrigin);
 if(origin.protocol!=='https:'||origin.origin!==apiOrigin)throw Error('Explicit HTTPS API origin required');
 function metadata(row){
  return {schemaVersion:1,format:'glb',rigVersion:row.rig_version,revision:row.revision,appearance:row.appearance,assetUrl:new URL('/api/page/character/model?revision='+row.revision,origin).href,requiresAuth:true,updatedAt:row.updated_at};
 }
 router.post('/character',identity,async(req,res)=>{
  let appearance;
  try{
   if(!req.body||typeof req.body!=='object'||Array.isArray(req.body)||Object.keys(req.body).some(k=>!['height','build','skin'].includes(k)))throw Error();
   appearance=normalizeAppearance(req.body);
  }catch{return res.status(400).json({error:'Invalid character appearance'});}
  let db;
  try{
   const {glb}=generateBaseCharacter(appearance);
   if(glb.length>1024*1024)throw Error('Model too large');
   db=await pool.connect();await db.query('BEGIN');
   const p=await db.query('SELECT id FROM page_profiles WHERE issuer=$1 AND subject=$2 FOR UPDATE',[req.identity.issuer,req.identity.subject]);
   if(!p.rowCount){await db.query('ROLLBACK');return res.status(409).json({error:'Create profile first'});}
   const id=p.rows[0].id;
   const r=await db.query('INSERT INTO page_characters(profile_id,revision,rig_version,asset_key,model_glb,appearance) VALUES($1,1,$2,$3,$4,$5) ON CONFLICT(profile_id) DO UPDATE SET revision=page_characters.revision+1,rig_version=EXCLUDED.rig_version,asset_key=EXCLUDED.asset_key,model_glb=EXCLUDED.model_glb,appearance=EXCLUDED.appearance,updated_at=now() RETURNING revision,rig_version,appearance,updated_at',[id,RIG_VERSION,'characters/'+id+'/'+randomUUID()+'.glb',glb,JSON.stringify(appearance)]);
   await db.query('COMMIT');res.status(201).json(metadata(r.rows[0]));
  }catch{if(db)await db.query('ROLLBACK').catch(()=>{});res.status(503).json({error:'Character could not be saved'});}
  finally{db?.release();}
 });
 router.get('/character',identity,async(req,res,next)=>{
  try{
   const r=await pool.query('SELECT c.revision,c.rig_version,c.appearance,c.updated_at FROM page_characters c JOIN page_profiles p ON p.id=c.profile_id WHERE p.issuer=$1 AND p.subject=$2 AND c.model_glb IS NOT NULL',[req.identity.issuer,req.identity.subject]);
   if(!r.rowCount)return next();
   res.json(metadata(r.rows[0]));
  }catch{res.status(503).json({error:'Character temporarily unavailable'});}
 });
 router.get('/character/model',identity,async(req,res)=>{
  const revision=Number(req.query.revision);
  if(!Number.isSafeInteger(revision)||revision<1||revision>2147483647)return res.status(400).json({error:'Invalid revision'});
  try{
   const r=await pool.query('SELECT c.model_glb FROM page_characters c JOIN page_profiles p ON p.id=c.profile_id WHERE p.issuer=$1 AND p.subject=$2 AND c.revision=$3 AND c.model_glb IS NOT NULL',[req.identity.issuer,req.identity.subject,revision]);
   if(!r.rowCount)return res.status(404).json({error:'Model not found'});
   res.set('Content-Type','model/gltf-binary');res.set('Cache-Control','no-store');res.send(r.rows[0].model_glb);
  }catch{res.status(503).json({error:'Character temporarily unavailable'});}
 });
 return router;
}
