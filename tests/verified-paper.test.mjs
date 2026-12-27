import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {verifiedPaperEntries,verifiedPaperMeta,matchesPaper,readPinnedPaperResponse,verifyPaperFile,readVerifiedPaper,saveVerifiedPaper} from '../src/logic/verifiedPaper.js';
import {examSession} from '../src/logic/examSession.js';
const url="https://www.naec.ge/uploads/postData/2026/%E1%83%90%E1%83%91%E1%83%98%E1%83%A2%E1%83%A3%E1%83%A0%E1%83%98%E1%83%94%E1%83%9C%E1%83%A2%E1%83%94%E1%83%91%E1%83%98%20-%20%E1%83%92%E1%83%90%E1%83%9B%E1%83%9D%E1%83%A7%E1%83%94%E1%83%9C%E1%83%94%E1%83%91%E1%83%A3%E1%83%9A%E1%83%98%20%E1%83%A2%E1%83%94%E1%83%A1%E1%83%A2%E1%83%94%E1%83%91%E1%83%98/%E1%83%96%E1%83%9D%E1%83%92%E1%83%90%E1%83%93%E1%83%98%20%E1%83%A3%E1%83%9C%E1%83%90%E1%83%A0%E1%83%94%E1%83%91%E1%83%98/2026-%E1%83%96.%E1%83%A3%E1%83%9C%E1%83%90%E1%83%A0%E1%83%94%E1%83%91%E1%83%98-%E1%83%90%E1%83%96%E1%83%94%E1%83%A0%E1%83%91%E1%83%90%E1%83%98%E1%83%AF_%E1%83%9B%E1%83%97%E1%83%9A%E1%83%98%E1%83%90%E1%83%9C%E1%83%98%20%285%29.pdf";
test('pilot manifest matches exact official URL; rejects wrong origin or revision',()=>{
 const meta=verifiedPaperMeta(url);
 assert.equal(meta.bytes,2121246);
 assert.equal(meta.sha256,'7f62e5a195918e0608fbe689fff1191b23c442722b5429457f3eb762f5f723be');
 for(const bad of [url+'#page=1',url+'?v=1',url.replace('https:','http:'),url.replace('www.naec.ge','naec.ge'),url.replace('www.naec.ge','www.naec.ge.example.com')])assert.equal(verifiedPaperMeta(bad),null);
});
test('full SHA-256 detects same-size modified PDF; signature/size both required',async()=>{
 const bytes=new TextEncoder().encode('%PDF- synthetic');
 const meta={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 assert.equal(await matchesPaper(meta,bytes),true);
 const changed=bytes.slice();changed[changed.length-1]^=1;
 assert.equal(await matchesPaper(meta,changed),false);
 assert.equal(await matchesPaper(meta,bytes.subarray(1)),false);
 assert.equal(await matchesPaper({...meta,bytes:bytes.length-1},bytes),false);
});
test('wrong sized or same-sized fake local file fails closed',async()=>{
 await assert.rejects(()=>verifyPaperFile(url,new Blob(['%PDF-fake'])),/Mismatched/);
 const fake=new Uint8Array(2121246);fake.set(new TextEncoder().encode('%PDF-'));
 await assert.rejects(()=>verifyPaperFile(url,new Blob([fake])),/Mismatched/);
 await assert.rejects(()=>saveVerifiedPaper(url,fake,{},'https://ips.sezarlabs.com'),/unavailable/);
});
test('expired or tampered browser cache is deleted; no unchecked bytes returned',async()=>{
 let deletes=0;
 const fake=new Uint8Array(2121246);fake.set(new TextEncoder().encode('%PDF-'));
 const now=1_000_000;
 for(const expires of [now-1,now+3600000,now+25*3600000]){
  const response=new Response(fake,{headers:{'Content-Type':'application/pdf','Content-Length':String(fake.length),'X-IPS-Expires':String(expires)}});
  const cache={open:async()=>({match:async()=>response,delete:async()=>{deletes++;return true;}})};
  assert.equal(await readVerifiedPaper(url,cache,'https://ips.sezarlabs.com',now),null);
 }
 assert.equal(deletes,3);
});
test('readiness state machine cannot start before a valid PDF is ready',()=>{
 const machine=examSession();
 assert.equal(machine.transition('start',100,1000).phase,'Loading');
 machine.transition('failed');
 assert.equal(machine.transition('start',100,1000).phase,'Error');
 machine.transition('retry');machine.transition('loaded');
 const state=machine.transition('start',200,1000);
 assert.equal(state.deadline,1200);assert.equal(state.phase,'InProgress');
});

test('all 15 current timed booklets are individually pinned to canonical archive sources',()=>{
 const archive=JSON.parse(readFileSync(new URL('../data/naec/02_naec_gecmis_sinavlar_2024-2026.json',import.meta.url),'utf8'));
 const ids=[51,62,75,78,81,85,89,96,98,100,102,106,108,110,112].map(n=>'naec-2026-asset-'+n);
 assert.deepEqual(verifiedPaperEntries.map(x=>x.id),ids);
 assert.equal(new Set(verifiedPaperEntries.map(x=>x.url)).size,15);
 for(const meta of verifiedPaperEntries){
  const asset=archive.assets.find(a=>a.id===meta.id);
  assert.equal(asset?.asset_type,'exam_paper');
  assert.equal(meta.url,asset.url);
  assert.equal(verifiedPaperMeta(meta.url),meta);
  assert.match(meta.sha256,/^[0-9a-f]{64}$/);
  assert(meta.bytes>=5&&meta.bytes<=33554432);
 }
 assert.equal(verifiedPaperMeta(archive.assets.find(a=>a.asset_type==='scoring_key').url),null);
});
test('fresh preflight needs remaining validity while active reload is not extended',async()=>{
 let deletes=0;let reads=0;
 const now=1_000_000;
 const response=new Response(new Uint8Array(2121246),{headers:{'Content-Type':'application/pdf','Content-Length':'2121246','X-IPS-Expires':String(now+3600000)}});
 response.arrayBuffer=async()=>{reads++;throw Error('should not read near-expiry bytes')};
 const cache={open:async()=>({match:async()=>response,delete:async()=>{deletes++;return true;}})};
 assert.equal(await readVerifiedPaper(url,cache,'https://ips.sezarlabs.com',now,9*3600000),null);
 assert.equal(reads,0);assert.equal(deletes,0);
});


test('timed relay reads only the exact pinned decoded byte stream',async()=>{
 const bytes=new TextEncoder().encode('%PDF- synthetic official bytes');
 const meta={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 const stream=new ReadableStream({start(c){c.enqueue(bytes.subarray(0,3));c.enqueue(bytes.subarray(3));c.close()}});
 // Content-Length may describe compressed transport data, not decoded bytes.
 const response=new Response(stream,{headers:{'Content-Type':'application/pdf','Content-Length':'12'}});
 assert.deepEqual(await readPinnedPaperResponse(response,meta),bytes);
});
test('timed relay rejects same-size hash tampering, truncation, missing pin and invalid PDF type',async()=>{
 const bytes=new TextEncoder().encode('%PDF- synthetic');
 const meta={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 const response=body=>new Response(body,{headers:{'Content-Type':'application/pdf'}});
 const changed=bytes.slice();changed[changed.length-1]^=1;
 await assert.rejects(()=>readPinnedPaperResponse(response(changed),meta),/Mismatched/);
 await assert.rejects(()=>readPinnedPaperResponse(response(bytes.subarray(0,bytes.length-1)),meta),/Mismatched/);
 await assert.rejects(()=>readPinnedPaperResponse(response(bytes),null),/Mismatched/);
 await assert.rejects(()=>readPinnedPaperResponse(response(bytes),{...meta,bytes:33554433}),/Mismatched/);
 await assert.rejects(()=>readPinnedPaperResponse(new Response(bytes,{headers:{'Content-Type':'text/html'}}),meta),/Mismatched/);
 await assert.rejects(()=>readPinnedPaperResponse(new Response(bytes,{status:502,headers:{'Content-Type':'application/pdf'}}),meta),/Mismatched/);
});
test('oversized timed relay stream is canceled before any further pull or unbounded allocation',async()=>{
 const bytes=new TextEncoder().encode('%PDF- synthetic');
 const meta={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 let pulls=0,cancels=0;
 const stream=new ReadableStream({pull(c){pulls++;c.enqueue(new Uint8Array(bytes.length+1))},cancel(){cancels++}},{highWaterMark:0});
 await assert.rejects(()=>readPinnedPaperResponse(new Response(stream,{headers:{'Content-Type':'application/pdf'}}),meta),/Mismatched/);
 assert.equal(pulls,1);assert.equal(cancels,1);
});
test('timed relay abort cancels the stream and never returns ready bytes',async()=>{
 const bytes=new TextEncoder().encode('%PDF- synthetic');
 const meta={bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex')};
 const controller=new AbortController();
 let canceled=0;
 const stream=new ReadableStream({pull(){},cancel(){canceled++}},{highWaterMark:0});
 const pending=readPinnedPaperResponse(new Response(stream,{headers:{'Content-Type':'application/pdf'}}),meta,controller.signal);
 controller.abort();
 await assert.rejects(pending,{name:'AbortError'});
 assert.equal(canceled,1);
});
