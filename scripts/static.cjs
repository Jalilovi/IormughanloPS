// Test only. No dynamic fallback or server-side route resolution.
const http=require('node:http');
const {createGzip}=require('node:zlib');
const fs=require('node:fs');
const path=require('node:path');
const root=path.resolve('out');
const prefix='/IormughanloPS/';
const mime={'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.woff2':'font/woff2'};
function serve(){
 const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://127.0.0.1');
  let relative;
  try{relative=decodeURIComponent(u.pathname.slice(prefix.length))}catch{res.writeHead(400);res.end();return}
  const file=path.resolve(root,relative+(u.pathname.endsWith('/')?'index.html':''));
  if(relative.includes('\0')||!u.pathname.startsWith(prefix)||!file.startsWith(root+path.sep)||!fs.statSync(file,{throwIfNoEntry:false})?.isFile()){
    res.writeHead(404);res.end();return;
  }
  const type=mime[path.extname(file)]||'application/octet-stream';
  const gzip=/^(text\/|application\/json)/.test(type)&&/\bgzip\b/.test(req.headers['accept-encoding']||'');
  res.writeHead(200,{'Content-Type':type,Vary:'Accept-Encoding',...(gzip?{'Content-Encoding':'gzip'}:{})});
  const stream=fs.createReadStream(file);
  (gzip?stream.pipe(createGzip()):stream).pipe(res);
 });
 return server.listen(4173,'127.0.0.1');
}
module.exports=serve;
if(require.main===module)serve();
