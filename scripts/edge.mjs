import {readFileSync} from 'node:fs';
import {createClient} from '@supabase/supabase-js';
import assert from 'node:assert/strict';
process.loadEnvFile('.env.local');
const url='http://127.0.0.1:56321';
assert.equal(process.env.NEXT_PUBLIC_IPS_LOCAL_URL,url);
const apikey=process.env.NEXT_PUBLIC_IPS_LOCAL_KEY;
const fixture=JSON.parse(readFileSync('../ips-v2-db/fixture.json'));
const {data,error}=await createClient(url,apikey).auth.signInWithPassword({email:fixture.email,password:fixture.password});
assert.ifError(error);
const asset=JSON.parse(readFileSync('data/naec/02_naec_gecmis_sinavlar_2024-2026.json')).assets.find(a=>a.id==='naec-2026-asset-102');
async function check(source,expect,extra={}){
 const r=await fetch(url+'/functions/v1/naec-paper?url='+encodeURIComponent(source),{headers:{origin:'http://127.0.0.1:4173',apikey,...extra},signal:AbortSignal.timeout(27000)});
 console.log('Edge',r.status,'expected',expect);
 assert.equal(r.status,expect);
 if(r.ok){
  const origin=r.headers.get('access-control-allow-origin');
  console.log('Local gateway CORS',origin);
  assert.ok(['*','http://127.0.0.1:4173'].includes(origin));
  assert.equal(Buffer.from(await r.arrayBuffer()).subarray(0,5).toString(),'%PDF-');
 }
}
await check('https://example.org/file.pdf',400);
await check(asset.url,403,{origin:'https://example.org'});
await check(asset.url,401,{authorization:'Bearer invalid'});
await check('https://example.org/file.pdf',400,{authorization:'Bearer '+data.session.access_token});
await check(asset.url,200);
await check(asset.url,200,{authorization:'Bearer '+data.session.access_token});
