import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createPinnedRelay} from '../workers/naec-pinned-relay/index.mjs';
const origin='https://ips.sezarlabs.com',url='https://www.naec.ge/uploads/postData/2026/fixture.pdf';
const body=new TextEncoder().encode('%PDF-1.4\nsynthetic pinned fixture\n');
const meta={id:'naec-2026-asset-999',url,bytes:body.byteLength,sha256:createHash('sha256').update(body).digest('hex')};
const fixtureResponse=()=>new Response(body,{headers:{'content-type':'application/pdf','content-length':String(body.length)}});
function fixture(upstream=async()=>fixtureResponse(),rate=async()=>({success:true})){
 const calls=[],limits=[];
 const handler=createPinnedRelay({entries:[meta],upstream:async(...args)=>{calls.push(args);return upstream(...args)}});
 const env={IPS_ALLOWED_ORIGIN:origin,IPS_RATE_LIMITER:{limit:async args=>{limits.push(args);return rate(args)}}};
 const request=(suffix='/paper?id='+meta.id,opts={})=>new Request('https://worker.invalid'+suffix,{...opts,headers:{Origin:origin,'CF-Connecting-IP':'192.0.2.10',...opts.headers}});
 return {handler,env,request,calls,limits};
}
test('exact pinned guest PDF is SHA validated, no-store and never forwards identity headers',async()=>{
 const f=fixture(),r=await f.handler(f.request(),f.env);
 assert.equal(r.status,200);assert.equal(r.headers.get('access-control-allow-origin'),origin);assert.equal(r.headers.get('cache-control'),'no-store');
 assert.equal(r.headers.get('content-type'),'application/pdf');assert.equal(r.headers.get('content-length'),String(body.length));assert.equal(r.headers.get('x-content-type-options'),'nosniff');
 assert.deepEqual(new Uint8Array(await r.arrayBuffer()),body);
 assert.equal(f.calls.length,1);assert.equal(f.calls[0][0],url);
 const init=f.calls[0][1];assert.equal(init.redirect,'manual');assert.equal(init.cache,'no-store');assert.deepEqual(init.headers,{Accept:'application/pdf'});
 assert.ok(init.signal instanceof AbortSignal);assert.deepEqual(f.limits,[{key:'192.0.2.10'}]);
});
test('origin, path, methods, duplicate/extra query, and arbitrary URL fail closed',async()=>{
 const f=fixture();
 for(const [path,opts,expected] of [
  ['/paper?id='+meta.id,{headers:{Origin:'https://evil.invalid'}},403],
  ['/paper?id='+meta.id,{headers:{Origin:'null'}},403],
  ['/paper?id='+meta.id,{method:'POST'},405],
  ['/paper?id='+meta.id,{method:'HEAD'},405],
  ['/other?id='+meta.id,{},404],
  ['/paper?id=naec-2026-asset-1',{},404],
  ['/paper?id='+meta.id+'&id='+meta.id,{},404],
  ['/paper?id='+meta.id+'&url=https://evil.invalid/a.pdf',{},404],
  ['/paper?url='+encodeURIComponent(url),{},404],
  ['/paper?id='+meta.id,{headers:{Authorization:'Bearer fixture-secret'}},400],
  ['/paper?id='+meta.id,{headers:{apikey:'test'}},400],
  ['/paper?id='+meta.id,{headers:{Cookie:'demo=1'}},400],
  ['/paper?id='+meta.id,{headers:{'CF-Connecting-IP':''}},403],
 ])assert.equal((await f.handler(f.request(path,opts),f.env)).status,expected,path);
 assert.equal(f.calls.length,0);assert.equal(f.limits.length,0);
});
test('only canonical origin GET preflight, no credentials or extra headers',async()=>{
 const f=fixture(),path='/paper?id='+meta.id;
 const r=await f.handler(f.request(path,{method:'OPTIONS',headers:{'Access-Control-Request-Method':'GET'}}),f.env);
 assert.equal(r.status,204);assert.equal(r.headers.get('access-control-allow-methods'),'GET, OPTIONS');
 assert.equal(r.headers.has('access-control-allow-credentials'),false);
 assert.equal((await f.handler(f.request(path,{method:'OPTIONS',headers:{'Access-Control-Request-Method':'GET','Access-Control-Request-Headers':'authorization'}}),f.env)).status,405);
 assert.equal((await f.handler(f.request(path,{method:'OPTIONS',headers:{'Access-Control-Request-Method':'POST'}}),f.env)).status,405);
 assert.equal(f.calls.length,0);assert.equal(f.limits.length,0);
});
test('rate binding missing, denied or error always fails before upstream',async()=>{
 for(const [rate,expected] of [[async()=>({success:false}),429],[async()=>{throw Error('limiter')},503]]){
  const f=fixture(undefined,rate);assert.equal((await f.handler(f.request(),f.env)).status,expected);assert.equal(f.calls.length,0);
 }
 const f=fixture();assert.equal((await f.handler(f.request(),{IPS_ALLOWED_ORIGIN:origin})).status,503);assert.equal((await f.handler(f.request(),{...f.env,IPS_ALLOWED_ORIGIN:'https://other.invalid'})).status,503);assert.equal(f.calls.length,0);
});
test('tamper, wrong MIME, oversized/short payload, upstream certificate error never return PDF bytes',async()=>{
 const wrong=body.slice();wrong[7]^=1;
 const large=new Uint8Array(body.length+1);large.set(body);
 for(const upstream of [
  async()=>new Response(wrong,{headers:{'content-type':'application/pdf'}}),
  async()=>new Response(body,{headers:{'content-type':'text/html'}}),
  async()=>new Response(large,{headers:{'content-type':'application/pdf'}}),
  async()=>new Response(body.slice(0,-1),{headers:{'content-type':'application/pdf'}}),
  async()=>new Response(null,{status:302,headers:{location:'https://evil.invalid'}}),
  async()=>{throw new TypeError('certificate')},
 ]){
  const f=fixture(upstream),r=await f.handler(f.request(),f.env);assert.equal(r.status,502);assert.equal((await r.arrayBuffer()).byteLength,0);
 }
});
test('invalid or duplicate pin configuration rejected at construction',()=>{
 assert.throws(()=>createPinnedRelay({entries:[{...meta,url:'http://www.naec.ge/uploads/postData/2026/fixture.pdf'}]}));
 assert.throws(()=>createPinnedRelay({entries:[{...meta,url:'https://evil.invalid/uploads/postData/2026/fixture.pdf'}]}));
 assert.throws(()=>createPinnedRelay({entries:[{...meta,url:url+'#page=1'}]}));
 assert.throws(()=>createPinnedRelay({entries:[{...meta,sha256:'bad'}]}));
 assert.throws(()=>createPinnedRelay({entries:[meta,meta]}));
 assert.throws(()=>createPinnedRelay({entries:[{...meta,bytes:8*1024*1024+1}]}));
});
