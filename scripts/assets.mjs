import {cpSync, mkdirSync, writeFileSync} from 'node:fs';
for (const dir of ['assets','data','locales']) cpSync(dir,'public/'+dir,{recursive:true,filter:p=>!p.endsWith('.ini')});
mkdirSync('public/pdf',{recursive:true});
for(const name of ['pdf.min.mjs','pdf.worker.min.mjs']) cpSync('node_modules/pdfjs-dist/legacy/build/'+name,'public/pdf/'+name);
for(const name of ['LICENSE','cmaps','standard_fonts','wasm']) cpSync('node_modules/pdfjs-dist/'+name,'public/pdf/'+name,{recursive:true});
writeFileSync('public/.nojekyll','');
