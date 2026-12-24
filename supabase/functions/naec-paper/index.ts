import {download} from './pdf.ts';

const origins = new Set(['https://jalilovi.github.io', 'https://ips.sezarlabs.com']);
const additionalOrigin = Deno.env.get('IPS_SITE_ORIGIN');
if (additionalOrigin === 'https://jalilovi.github.io' || additionalOrigin === 'https://ips.sezarlabs.com') origins.add(additionalOrigin);
const publicKey=Deno.env.get('IPS_PUBLISHABLE_KEY') || "sb_publishable_qUZzPzUrc0Tgp_ksmxIy0g_gT5FDftR";
const backend=Deno.env.get('SUPABASE_URL');
const buckets=new Map<string,{count:number;reset:number}>();
function allowed(ip:string){
  const now=Date.now();
  if(buckets.size>=2048){
    for(const [id,b] of buckets)if(b.reset<=now)buckets.delete(id);
    if(buckets.size>=2048&&!buckets.has(ip))return false;
  }
  let bucket=buckets.get(ip);
  if(!bucket||bucket.reset<=now){
    bucket={count:0,reset:now+60000};
    buckets.set(ip,bucket);
  }
  return ++bucket.count<=60;
}

Deno.serve(async request=>{
  const origin=request.headers.get('origin');
  if(!origin || !origins.has(origin))return new Response(null,{status:403});
  const cors={'Access-Control-Allow-Origin':origin,Vary:'Origin'};
  const fail=(status:number)=>new Response(null,{status,headers:cors});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{
    ...cors,'Access-Control-Allow-Methods':'GET, OPTIONS','Access-Control-Allow-Headers':'apikey, authorization'
  }});
  if(request.method!=='GET')return fail(405);
  if(!publicKey||!backend)return fail(503);
  if(request.headers.get('apikey')!==publicKey)return fail(401);
  if(!allowed(request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim()||'shared'))return fail(429);
  // Public booklets are guest-readable. If supplied, a user JWT must pass GoTrue.
  // No credential or user header is ever forwarded to the upstream document host.
  const authorization=request.headers.get('authorization');
  const address=new URL(request.url).searchParams.get('url');
  if(!address||address.length>4096||!URL.canParse(address))return fail(400);
  try{
    if(authorization){
      if(!/^Bearer [\w.-]+$/.test(authorization))return fail(401);
      const check=await fetch(new URL('/auth/v1/user',backend),{
        headers:{authorization,apikey:publicKey},redirect:'error',signal:AbortSignal.timeout(5000)
      });
      await check.body?.cancel();
      if(!check.ok)return fail(401);
    }
    const result=await download(new URL(address));
    for(const [key,value] of Object.entries(cors))result.headers.set(key,value);
    return result;
  }catch(error){const message=error instanceof Error?error.message:'';console.warn('naec-paper download failed',error instanceof Error?error.name:'unknown', /certificat|TLS|SSL/i.test(message)?'certificate':/redirect/i.test(message)?'redirect':/timeout|timed out/i.test(message)?'timeout':/DNS|name resolution/i.test(message)?'dns':/fetch|request|connect/i.test(message)?'network':'runtime');return fail(502)}
});
