import { createRemoteJWKSet, jwtVerify } from 'jose';

export function createIdentityMiddleware({issuer, audience, jwksUrl}) {
  for (const value of [issuer,jwksUrl]) {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('HTTPS identity configuration required');
  }
  if (typeof audience !== 'string' || !audience.trim()) throw new Error('Identity audience required');
  const jwks = createRemoteJWKSet(new URL(jwksUrl));
  return async function identity(req,res,next) {
    const header = req.get('authorization') || '';
    const match = /^Bearer ([^\s]+)$/.exec(header);
    if (!match || match[1].length > 16384) return res.status(401).json({error:'Sign in required'});
    try {
      const {payload} = await jwtVerify(match[1],jwks,{
        issuer,audience,algorithms:['RS256','ES256'],requiredClaims:['sub','exp','iat'],clockTolerance:5
      });
      if (typeof payload.sub !== 'string' || !payload.sub.length || payload.sub.length>255) throw new Error('Invalid subject');
      req.identity = Object.freeze({issuer,subject:payload.sub});
    } catch {
      return res.status(401).json({error:'Invalid or expired session'});
    }
    next();
  };
}
