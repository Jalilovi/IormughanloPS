export function legacyRedirectTarget(raw) {
  const old = new URL(raw);
  if (old.hostname !== 'jalilovi.github.io' || (old.protocol !== 'https:' && old.protocol !== 'http:')) return null;
  if (old.pathname !== '/IormughanloPS' && !old.pathname.startsWith('/IormughanloPS/')) return null;
  // Keep in-flight auth callbacks on their original origin for the existing verifier/session.
  const sensitive = new Set(['code','access_token','refresh_token','id_token','provider_token','provider_refresh_token','token','token_hash','error','error_code','error_description','state']);
  const parameters = [old.searchParams, new URLSearchParams(old.hash.slice(1))];
  const hashQuestion = old.hash.indexOf('?');
  if (hashQuestion >= 0) parameters.push(new URLSearchParams(old.hash.slice(hashQuestion + 1)));
  if (parameters.some(params => [...params.keys()].some(key => sensitive.has(key.toLowerCase())))) return null;
  const target = new URL('https://ips.sezarlabs.com');
  target.pathname = old.pathname === '/IormughanloPS' ? '/IormughanloPS/' : old.pathname;
  target.search = old.search;
  target.hash = old.hash;
  return target.href;
}

export const legacyRedirectScript = '(()=>{const target=('+legacyRedirectTarget.toString()+')(location.href);if(target)location.replace(target)})();';
