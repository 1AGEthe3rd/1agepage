import {Router} from 'express';
export function profileRoutes(pool,identity){
 const router=Router();
 const fields='id,handle,display_name,bio,discoverable';
 router.use((req,res,next)=>{res.set('Cache-Control','no-store');next();});
 const wrap=fn=>async(req,res)=>{try{await fn(req,res);}catch(e){res.status(e.code==='23505'?409:503).json({error:e.code==='23505'?'Handle unavailable':'Profile service unavailable'});}};
 router.get('/profile',identity,wrap(async(req,res)=>{
  const {issuer,subject}=req.identity;
  const r=await pool.query('SELECT '+fields+' FROM page_profiles WHERE issuer=$1 AND subject=$2',[issuer,subject]);
  if(!r.rowCount)return res.status(404).json({error:'Create your profile first'});
  res.json(r.rows[0]);
 }));
 router.post('/profile',identity,wrap(async(req,res)=>{
  const {issuer,subject}=req.identity;
  const {handle,display_name,bio='',discoverable=false}=req.body??{};
  if(typeof handle!=='string'||!/^[a-z0-9_]{3,40}$/.test(handle)||typeof display_name!=='string'||!display_name.trim()||display_name.length>60||typeof bio!=='string'||bio.length>500||typeof discoverable!=='boolean')return res.status(400).json({error:'Invalid profile fields'});
  const r=await pool.query('INSERT INTO page_profiles(issuer,subject,handle,display_name,bio,discoverable) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(issuer,subject) DO UPDATE SET display_name=EXCLUDED.display_name,bio=EXCLUDED.bio,discoverable=EXCLUDED.discoverable,updated_at=now() WHERE page_profiles.handle=EXCLUDED.handle RETURNING '+fields,[issuer,subject,handle,display_name.trim(),bio,discoverable]);
  if(!r.rowCount)return res.status(409).json({error:'Existing handle cannot be changed'});
  res.json(r.rows[0]);
 }));
 router.get('/public',wrap(async(req,res)=>{
  const handle=req.query.handle;
  if(typeof handle!=='string'||!/^[a-z0-9_]{3,40}$/.test(handle))return res.status(400).json({error:'Invalid handle'});
  const r=await pool.query('SELECT handle,display_name,bio FROM page_profiles WHERE handle=$1 AND discoverable=true',[handle]);
  if(!r.rowCount)return res.status(404).json({error:'Profile unavailable'});
  res.json(r.rows[0]);
 }));
 return router;
}
