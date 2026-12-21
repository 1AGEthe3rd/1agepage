import {plusRoutes} from './plus.mjs';
import express from 'express';
import pg from 'pg';
import {createIdentityMiddleware} from './auth.mjs';
import {profileRoutes} from './profiles.mjs';
import {accountCharacterRoutes} from './account-character.mjs';
import {characterRoutes} from './characters.mjs';
export function createApp({pool,identity,origins=[],signPrivateAsset,apiOrigin}){
 const app=express();app.disable('x-powered-by');
 const allowed=new Set(origins);
 app.use((req,res,next)=>{
  res.set('Cache-Control','no-store');res.set('X-Content-Type-Options','nosniff');
  const origin=req.get('Origin');
  const publicPlus=['/api/plus/metric','/api/plus/offer'].includes(req.path)&&['https://1age.com','https://1age.plus'].includes(origin);
  if(origin){if(!allowed.has(origin)&&!publicPlus)return res.status(403).json({error:'Origin not allowed'});
   res.set('Access-Control-Allow-Origin',origin);res.vary('Origin');
   res.set('Access-Control-Allow-Headers','Authorization, Content-Type');res.set('Access-Control-Allow-Methods','GET, POST, OPTIONS');}
  if(req.method==='OPTIONS')return res.sendStatus(204);next();
 });
 app.use(express.json({limit:'16kb'}));
 app.get('/healthz',async(req,res)=>{try{await pool.query('SELECT 1 FROM page_profiles LIMIT 1');res.json({status:'ready',characterStorageConfigured:!!signPrivateAsset});}catch{res.status(503).json({status:'database unavailable'});}});
 app.use('/api/plus',plusRoutes(pool,identity));
 app.use('/api/page',profileRoutes(pool,identity));
 if(apiOrigin)app.use('/api/page',accountCharacterRoutes(pool,identity,apiOrigin));
 if(signPrivateAsset)app.use('/api/page',characterRoutes(pool,identity,signPrivateAsset));
 else app.get('/api/page/character',identity,(req,res)=>res.status(apiOrigin?404:503).json({error:apiOrigin?'No saved character':'Character storage not configured'}));
 app.use((req,res)=>res.status(404).json({error:'Not found'}));
 app.use((err,req,res,next)=>{res.status(err.status===413?413:err.status===400?400:500).json({error:'Request could not be processed'});});
 return app;
}
export function start(env=process.env){
 for(const key of ['DATABASE_URL','AUTH_ISSUER','AUTH_AUDIENCE','AUTH_JWKS_URL','ALLOWED_ORIGINS','API_PUBLIC_ORIGIN'])if(!env[key])throw Error('Missing configuration: '+key);
 const origins=env.ALLOWED_ORIGINS.split(',').map(x=>x.trim());
 if(origins.some(x=>{const u=new URL(x);return u.protocol!=='https:'||u.origin!==x;}))throw Error('Explicit HTTPS origins required');
 const pool=new pg.Pool({connectionString:env.DATABASE_URL,max:8,connectionTimeoutMillis:5000});
 const identity=createIdentityMiddleware({issuer:env.AUTH_ISSUER,audience:env.AUTH_AUDIENCE,jwksUrl:env.AUTH_JWKS_URL});
 return createApp({pool,identity,origins,apiOrigin:env.API_PUBLIC_ORIGIN}).listen(Number(env.PORT||8080));
}
