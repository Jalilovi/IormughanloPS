export const limit = 32 * 1024 * 1024;
export function official(url: URL) {
  return url.protocol === 'https:' && !url.port && !url.username && !url.password
    && ['naec.ge','www.naec.ge'].includes(url.hostname)
    && /^\/uploads\/postData\/.+\.pdf$/i.test(url.pathname)
    && !url.search && !url.hash && !/%(?:2f|5c|00|25)/i.test(url.pathname);
}

export async function download(url: URL, request: typeof fetch = fetch) {
  if (!official(url)) return new Response(null,{status:400});
  const upstream=await request(url,{redirect:'error',signal:AbortSignal.timeout(20000)});
  const length=Number(upstream.headers.get('content-length'));
  if (upstream.status!==200 || !upstream.body || !/^application\/pdf(?:;|$)/i.test(upstream.headers.get('content-type')??'') || length>limit) {
    console.warn('naec-paper upstream response',upstream.status,Boolean(upstream.body),/^application\/pdf(?:;|$)/i.test(upstream.headers.get('content-type')??''),length>limit);
    await upstream.body?.cancel();
    return new Response(null,{status:length>limit?413:502});
  }
  const reader=upstream.body.getReader();
  let total=0;
  const head:number[]=[];
  const chunks:Uint8Array<ArrayBuffer>[]=[];
  try {
    while(true){
      const {done,value}=await reader.read();
      if(done)break;
      total+=value.byteLength;
      if(total>limit)return new Response(null,{status:413});
      if(head.length<5){
        head.push(...value.subarray(0,5-head.length));
        if(head.length===5 && String.fromCharCode(...head)!=='%PDF-'){ console.warn('naec-paper invalid signature');return new Response(null,{status:502}); }
      }
      chunks.push(new Uint8Array(value));
    }
    if(total<5)return new Response(null,{status:502});
    return new Response(new Blob(chunks,{type:'application/pdf'}),{headers:{
      'Cache-Control':'public, max-age=3600','X-Content-Type-Options':'nosniff',
      'Content-Disposition':'attachment; filename="exam.pdf"'
    }});
  }finally{await reader.cancel().catch(()=>{});}
}
