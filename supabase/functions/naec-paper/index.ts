const siteOrigin = 'https://jalilovi.github.io';
const sources = new Set(['naec.ge', 'www.naec.ge']);
const maxDocumentBytes = 32 * 1024 * 1024;

function isOfficialPdf(url: URL) {
  return url.protocol === 'https:' && !url.port && !url.username && !url.password
    && sources.has(url.hostname) && /^\/uploads\/postData\/.+\.pdf$/i.test(url.pathname)
    && !url.search && !url.hash && !/%(?:2f|5c|00)/i.test(url.pathname);
}

Deno.serve(async (request) => {
  if (request.headers.get('origin') !== siteOrigin) return new Response(null, { status: 403 });
  const cors = { 'Access-Control-Allow-Origin': siteOrigin, Vary: 'Origin' };
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
    ...cors, 'Access-Control-Allow-Methods': 'GET, OPTIONS', 'Access-Control-Allow-Headers': 'apikey',
  } });
  if (request.method !== 'GET') return new Response(null, { status: 405, headers: cors });
  const address = new URL(request.url).searchParams.get('url');
  if (!address) return new Response(null, { status: 400, headers: cors });

  try {
    const url = new URL(address);
    if (!isOfficialPdf(url)) return new Response(null, { status: 400, headers: cors });
    const upstream = await fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20000) });
    if (!upstream.ok || !upstream.body || !/^application\/pdf\b/i.test(upstream.headers.get('content-type') ?? '')) {
      await upstream.body?.cancel();
      return new Response(null, { status: 502, headers: cors });
    }
    if (Number(upstream.headers.get('content-length')) > maxDocumentBytes) {
      await upstream.body.cancel();
      return new Response(null, { status: 413, headers: cors });
    }
    let bytes = 0;
    const stream = upstream.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        bytes += chunk.byteLength;
        if (bytes > maxDocumentBytes) controller.error(new Error('PDF exceeds the size limit'));
        else controller.enqueue(chunk);
      },
    }));
    return new Response(stream, { headers: {
      ...cors,
      'Content-Type': 'application/pdf',
      'Cache-Control': 'public, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    } });
  } catch {
    return new Response(null, { status: 502, headers: cors });
  }
});
