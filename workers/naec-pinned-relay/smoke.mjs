// Strict public official-byte test; no disk, cache, external deployment or DB.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {verifiedPaperEntries} from '../../src/logic/verifiedPaper.js';
import worker from './index.mjs';
const meta=verifiedPaperEntries.find(row=>row.id==='naec-2026-asset-102');
const env={IPS_ALLOWED_ORIGIN:'https://ips.sezarlabs.com',IPS_RATE_LIMITER:{limit:async()=>({success:true})}};
const r=await worker.fetch(new Request('https://local.invalid/paper?id='+meta.id,{headers:{Origin:env.IPS_ALLOWED_ORIGIN,'CF-Connecting-IP':'192.0.2.10'}}),env);
assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'no-store');
const body=await r.arrayBuffer();assert.equal(body.byteLength,meta.bytes);assert.equal(createHash('sha256').update(Buffer.from(body)).digest('hex'),meta.sha256);
console.log('Exact official PDF held transiently:',body.byteLength,'bytes, SHA-256 match. Local handler only; no deployed edge test.');
