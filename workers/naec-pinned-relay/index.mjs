// Optional isolated relay for already public, SHA-pinned official timed papers.
// No arbitrary URLs, identity data, persistent storage, or TLS exceptions.
import {verifiedPaperEntries,readPinnedPaperResponse} from '../../src/logic/verifiedPaper.js';
import {officialNativePaperUrl} from '../../src/logic/officialPaper.js';
const canonicalOrigin='https://ips.sezarlabs.com';
const methods='GET, OPTIONS';
const baseHeaders={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
function response(status,origin,body=null,headers={}){
 return new Response(body,{status,headers:{...baseHeaders,...(origin?{'Access-Control-Allow-Origin':origin,Vary:'Origin'}:{}),...headers}});
}
// Injection exists solely for isolated tests; production uses immutable known pins.
export function createPinnedRelay({entries=verifiedPaperEntries,upstream=fetch}={}){
 const pins=new Map(entries.map(meta=>{
  if(!/^naec-2026-asset-\d+$/.test(meta.id)||officialNativePaperUrl(meta.url)!==meta.url||new URL(meta.url).hash||
    !Number.isSafeInteger(meta.bytes)||meta.bytes<5||meta.bytes>8*1024*1024||!/^[a-f0-9]{64}$/.test(meta.sha256))
   throw Error('Invalid pinned paper');
  return [meta.id,Object.freeze({...meta})];
 }));
 if(pins.size!==entries.length)throw Error('Duplicate pinned paper');
 return async function handle(request,env){
  if(env?.IPS_ALLOWED_ORIGIN!==canonicalOrigin||typeof env.IPS_RATE_LIMITER?.limit!=='function')return response(503,null);
  const origin=request.headers.get('Origin');
  if(origin!==canonicalOrigin)return response(403,null);
  const url=new URL(request.url),keys=[...url.searchParams.keys()];
  if(url.pathname!=='/paper'||keys.length!==1||keys[0]!=='id'||!pins.has(url.searchParams.get('id')))return response(404,origin);
  if(request.method==='OPTIONS'){
   if(request.headers.get('Access-Control-Request-Method')!=='GET'||request.headers.has('Access-Control-Request-Headers'))return response(405,origin,null,{Allow:methods});
   return response(204,origin,null,{'Access-Control-Allow-Methods':methods,'Access-Control-Max-Age':'300'});
  }
  if(request.method!=='GET')return response(405,origin,null,{Allow:methods});
  // Never send account tokens/API keys or cookies to this independent relay.
  if(request.headers.has('Authorization')||request.headers.has('apikey')||request.headers.has('Cookie'))return response(400,origin);
  const ip=request.headers.get('CF-Connecting-IP');
  if(!ip||ip.length>64||!/^[0-9a-f:.]+$/i.test(ip))return response(403,origin);
  let allowed;
  try{allowed=(await env.IPS_RATE_LIMITER.limit({key:ip}))?.success===true}catch{return response(503,origin)}
  if(!allowed)return response(429,origin,null,{'Retry-After':'60'});
  const meta=pins.get(url.searchParams.get('id'));
  try{
   // Bounded response with standard certificate validation; no redirect or cache.
   const signal=AbortSignal.timeout(20000);
   const source=await upstream(meta.url,{method:'GET',headers:{Accept:'application/pdf'},redirect:'manual',signal,cache:'no-store'});
   // Manual redirects are never followed, including on older Workers runtimes.
   if(source.status!==200){void source.body?.cancel().catch(()=>{});throw Error('Unexpected upstream status')}
   const data=await readPinnedPaperResponse(source,meta,signal);
   return response(200,origin,data,{'Content-Type':'application/pdf','Content-Length':String(data.byteLength),'Content-Disposition':'attachment; filename="exam.pdf"'});
  }catch{
   // Do not log the incoming IP, user details, request body, or source URL.
   console.warn('ips_pinned_paper upstream_or_integrity_failure');
   return response(502,origin);
  }
 };
}
export default {fetch:createPinnedRelay()};
