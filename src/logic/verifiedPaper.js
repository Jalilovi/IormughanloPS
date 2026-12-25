import {officialNativePaperUrl} from './officialPaper.js';

// One pilot: exact public NAEC 2026 Azeri General Skills booklet. The SHA
// and bytes were measured via validated TLS HTTP 200, no redirect, 2026-12-25.
// No booklet content added to IPS or uploaded via this fallback.
const booklet=Object.freeze({url:"https://www.naec.ge/uploads/postData/2026/%E1%83%90%E1%83%91%E1%83%98%E1%83%A2%E1%83%A3%E1%83%A0%E1%83%98%E1%83%94%E1%83%9C%E1%83%A2%E1%83%94%E1%83%91%E1%83%98%20-%20%E1%83%92%E1%83%90%E1%83%9B%E1%83%9D%E1%83%A7%E1%83%94%E1%83%9C%E1%83%94%E1%83%91%E1%83%A3%E1%83%9A%E1%83%98%20%E1%83%A2%E1%83%94%E1%83%A1%E1%83%A2%E1%83%94%E1%83%91%E1%83%98/%E1%83%96%E1%83%9D%E1%83%92%E1%83%90%E1%83%93%E1%83%98%20%E1%83%A3%E1%83%9C%E1%83%90%E1%83%A0%E1%83%94%E1%83%91%E1%83%98/2026-%E1%83%96.%E1%83%A3%E1%83%9C%E1%83%90%E1%83%A0%E1%83%94%E1%83%91%E1%83%98-%E1%83%90%E1%83%96%E1%83%94%E1%83%A0%E1%83%91%E1%83%90%E1%83%98%E1%83%AF_%E1%83%9B%E1%83%97%E1%83%9A%E1%83%98%E1%83%90%E1%83%9C%E1%83%98%20%285%29.pdf",sha256:'7f62e5a195918e0608fbe689fff1191b23c442722b5429457f3eb762f5f723be',bytes:2121246});
export const cacheName='ips-verified-paper-v1';
const ttlMs=24*60*60*1000;
export function verifiedPaperMeta(source) {
 const raw=source instanceof URL?source.href:source;
 return officialNativePaperUrl(raw)===booklet.url?booklet:null;
}
export async function matchesPaper(meta,bytes){
 if(!meta||!(bytes instanceof Uint8Array)||!Number.isSafeInteger(meta.bytes)||meta.bytes<5||meta.bytes>33554432||bytes.length!==meta.bytes||String.fromCharCode(...bytes.subarray(0,5))!=='%PDF-'||!globalThis.crypto?.subtle)return false;
 const hash=await crypto.subtle.digest('SHA-256',bytes);
 return Array.from(new Uint8Array(hash),n=>n.toString(16).padStart(2,'0')).join('')===meta.sha256;
}
export async function verifyPaperFile(source,file){
 const meta=verifiedPaperMeta(source);
 if(!meta||!file||file.size!==meta.bytes)throw Error('Mismatched official PDF');
 const bytes=new Uint8Array(await file.arrayBuffer());
 if(!await matchesPaper(meta,bytes))throw Error('Mismatched official PDF');
 return bytes;
}
// Same-origin synthetic Cache API key; no network fetch. Cache expiration
// and full SHA-256 validation are required on every read, including reload.
function cacheKey(meta,origin){return new URL('/IormughanloPS/__verified-paper/'+meta.sha256,origin).href;}
export async function readVerifiedPaper(source,cacheStorage=globalThis.caches,origin=globalThis.location?.origin,now=Date.now()){
 const meta=verifiedPaperMeta(source);
 if(!meta||!cacheStorage||!origin)return null;
 try{
  const cache=await cacheStorage.open(cacheName), key=cacheKey(meta,origin);
  const response=await cache.match(key);
  if(!response)return null;
  const expires=Number(response.headers.get('X-IPS-Expires'));
  if(!Number.isSafeInteger(expires)||expires<=now||expires>now+ttlMs||response.headers.get('Content-Type')!=='application/pdf'||Number(response.headers.get('Content-Length'))!==meta.bytes){await cache.delete(key);return null;}
  const bytes=new Uint8Array(await response.arrayBuffer());
  if(!await matchesPaper(meta,bytes)){await cache.delete(key);return null;}
  return bytes;
 }catch{return null;}
}
export async function saveVerifiedPaper(source,bytes,cacheStorage=globalThis.caches,origin=globalThis.location?.origin,now=Date.now()){
 const meta=verifiedPaperMeta(source);
 if(!meta||!cacheStorage||!origin||!await matchesPaper(meta,bytes))throw Error('Verified local paper unavailable');
 const cache=await cacheStorage.open(cacheName);
 await cache.put(cacheKey(meta,origin),new Response(bytes,{headers:{'Content-Type':'application/pdf','Content-Length':String(bytes.length),'X-IPS-Expires':String(now+ttlMs)}}));
 if(!await readVerifiedPaper(source,cacheStorage,origin,now))throw Error('Verified local paper unreadable');
}
