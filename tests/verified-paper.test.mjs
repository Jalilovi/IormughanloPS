import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifiedPaperMeta,matchesPaper,verifyPaperFile,readVerifiedPaper,saveVerifiedPaper} from '../src/logic/verifiedPaper.js';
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
