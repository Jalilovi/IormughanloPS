import {globSync,readFileSync,writeFileSync} from 'node:fs';
import {inlineSource,inlineHash} from './csp-inline.mjs';
import {existsSync} from 'node:fs';
import {legacyRedirectScript} from './legacy-redirect.mjs';
import {signatureBootstrapScript} from './signature.mjs';
if(existsSync('.env.local'))process.loadEnvFile('.env.local');
const {authConfig}=await import('../src/auth-config.js');
const api = authConfig.url ? new URL(authConfig.url).origin : '';
// Start the shared fallback dictionary and Latin font before React hydration.
const latin = globSync('out/_next/static/media/noto-sans-latin-wght-normal.*.woff2')[0];
const preload='<link rel="preload" href="/IormughanloPS/locales/en.json" as="fetch" crossorigin="anonymous">'+
  (latin?'<link rel="preload" href="/IormughanloPS/_next/static/media/'+latin.split(/[\\/]/).pop()+'" as="font" type="font/woff2" crossorigin="anonymous">':'');
for(const file of globSync('out/**/*.html')){
  const html = inlineSource(readFileSync(file,'utf8'));
  const legacy = inlineSource(legacyRedirectScript), signature = inlineSource(signatureBootstrapScript);
  const hashes = new Set([inlineHash(signature),inlineHash(legacy)]);
  for(const [,body] of html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)){
    if(body) hashes.add(inlineHash(body));
  }
  const policy = [
    "default-src 'self'", "base-uri 'none'", "object-src 'none'", "form-action 'self'",
    "script-src 'self' "+[...hashes].join(' '), "script-src-attr 'none'",
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob:", "font-src 'self' blob: data:",
    "worker-src 'self'", "connect-src 'self' "+api, "media-src 'self' https://naec.ge https://www.naec.ge", "frame-src https://naec.ge/uploads/postData/ https://www.naec.ge/uploads/postData/"
  ].join('; ');
  if(!html.includes('<head>')) throw Error(file);
  writeFileSync(file,html.replace('<head>','<head><meta http-equiv="Content-Security-Policy" content="'+policy+'"><script>'+legacy+'</script><script>'+signature+'</script>'+preload));
}

