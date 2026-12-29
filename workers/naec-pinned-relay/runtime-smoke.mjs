// Optional isolated Miniflare/workerd verification, with actual pinned bytes
// supplied by a Node HTTPS fetch to a mocked outbound service. No deployment.
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {verifiedPaperEntries,readPinnedPaperResponse} from '../../src/logic/verifiedPaper.js';
if(!process.argv[2])throw Error('Pass the externally installed miniflare@4.20260730.0 dist/src/index.js path');
const {Miniflare,Response:MFResponse}=await import(pathToFileURL(resolve(process.argv[2])).href);
const meta=verifiedPaperEntries.find(x=>x.id==='naec-2026-asset-102');
const alt=new URL(meta.url);alt.hostname=alt.hostname==='www.naec.ge'?'naec.ge':'www.naec.ge';
let bytes;
for(const address of [meta.url,alt.href]){
 try{const signal=AbortSignal.timeout(25000);const r=await fetch(address,{redirect:'error',signal,cache:'no-store'});bytes=await readPinnedPaperResponse(r,meta,signal);break}catch{console.log('Strict official source temporarily unavailable; no TLS override.')}
}
if(!bytes)throw Error('No strict official bytes available; local runtime smoke not run');
const root=resolve(fileURLToPath(new URL('../../',import.meta.url))),origin='https://ips.sezarlabs.com';
let upstreamCalls=0;
const mf=new Miniflare({host:'127.0.0.1',name:'ips-isolated',
 modules:true,scriptPath:resolve(root,'workers/naec-pinned-relay/index.mjs'),modulesRoot:root,modulesRules:[{type:'ESModule',include:['**/*.mjs','**/*.js']}],
 // Exact installed local workerd version is older than the proposed template.
 compatibilityDate:'2026-07-30',bindings:{IPS_ALLOWED_ORIGIN:origin},
 ratelimits:{IPS_RATE_LIMITER:{namespace_id:'101',simple:{limit:2,period:60}}},
 outboundService:async request=>{
  upstreamCalls++;assert.equal(request.url,meta.url);assert.equal(request.headers.has('authorization'),false);assert.equal(request.headers.has('cookie'),false);
  return new MFResponse(bytes,{headers:{'content-type':'application/pdf','content-length':String(bytes.byteLength)}});
 }
});
try{
 const endpoint='http://localhost/paper?id='+meta.id,req=(url=endpoint,headers={})=>mf.dispatchFetch(url,{headers:{Origin:origin,'CF-Connecting-IP':'192.0.2.10',...headers}});
 assert.equal((await req(endpoint,{Origin:'https://evil.invalid'})).status,403);
 assert.equal((await req(endpoint+'&url=https://evil.invalid')).status,404);assert.equal(upstreamCalls,0);
 for(let i=0;i<2;i++){const r=await req();assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');const b=await r.arrayBuffer();assert.equal(createHash('sha256').update(Buffer.from(b)).digest('hex'),meta.sha256);}
 assert.equal((await req()).status,429);assert.equal(upstreamCalls,2);
 console.log('Local workerd runtime passed: exact official fixture SHA, CORS/unknown query rejected, real local rate binding limited third request. Outbound mocked; deployed edge TLS NOT tested.');
}finally{await mf.dispose();}
