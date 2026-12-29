// Real exported SPA in isolated Chrome. Synthetic PDF fixture tests viewer wiring
// and timing only; it does not represent NAEC availability or verified exam bytes.
const {start,base,assert}=require('./browser.cjs');
function tinyPdf(){
  const parts=['<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>'];
  let text='%PDF-1.4\n',offsets=[];
  for(let i=0;i<parts.length;i++){offsets.push(Buffer.byteLength(text));text+=(i+1)+' 0 obj\n'+parts[i]+'\nendobj\n';}
  const start=Buffer.byteLength(text);
  text+='xref\n0 '+(parts.length+1)+'\n0000000000 65535 f \n'+offsets.map(n=>String(n).padStart(10,'0')+' 00000 n \n').join('')+'trailer\n<< /Size '+(parts.length+1)+' /Root 1 0 R >>\nstartxref\n'+start+'\n%%EOF\n';
  return Buffer.from(text);
}
(async()=>{
  const {verifiedPaperEntries}=await import('../src/logic/verifiedPaper.js');
  const cases=[
    {route:'simulation/general-skills',id:'naec-2026-asset-102',key:'iph:simulation:2026:general-skills:az',start:'[data-sim-setup] button.btn'},
    {route:'simulation-exam/naec-2026-foreign-languages-en-standard-i',id:'naec-2026-asset-62',key:'iph:simulation:naec:naec-2026-foreign-languages-en-standard-i',start:'[data-timed-start] button.btn'}
  ];
  for(const width of [320,390,1366])for(const item of cases){
    const {browser,page,errors}=await start();
    try{
      const meta=verifiedPaperEntries.find(x=>x.id===item.id);
      let relayReads=0;
      page.on('request',request=>{if(new URL(request.url()).pathname.endsWith('/functions/v1/naec-paper'))relayReads++});
      await page.route(url=>url.hostname==='naec.ge'||url.hostname==='www.naec.ge',route=>route.fulfill({status:200,contentType:'application/pdf',body:tinyPdf()}));
      await page.setViewportSize({width,height:850});
      await page.clock.install();
      const initialRelay=page.waitForRequest(request=>new URL(request.url()).pathname.endsWith('/functions/v1/naec-paper'));
      await page.goto(base+'#/practice/naec/'+item.route);
      const link=page.locator('[data-exam-practice-link]');
      await link.waitFor({state:'visible'});
      assert.equal(await page.locator(item.start).first().isDisabled(),true);
      assert.equal(await page.locator('[data-paper-frame]').count(),0);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),null);
      const href=await link.getAttribute('href');
      assert.match(href,/^#\/practice\/naec\/sheet\//);
      // The initial preflight request may be scheduled only after its link renders.
      // Observe it before comparing the separate practice request count.
      await initialRelay;
      const before=relayReads;
      const source=page.waitForRequest(request=>request.url()===meta.url);
      await link.click();
      await source;
      await page.locator('[data-native-practice]').waitFor({state:'visible'});
      const iframe=page.locator('[data-paper-frame]');
      assert.equal(await iframe.getAttribute('src'),meta.url);
      assert.equal(await iframe.getAttribute('referrerpolicy'),'no-referrer');
      assert.equal(await iframe.isVisible(),true);
      assert.equal(await page.locator('[data-paper-open]').getAttribute('href'),meta.url);
      assert.equal(await page.locator('.practice-paper').getAttribute('data-ready'),'false');
      assert.equal(relayReads,before,'native practice must not wait for broken relay');
      assert.equal(await page.locator('[data-row]').count(),item.id==='naec-2026-asset-102'?80:55);
      assert.equal(await page.locator('[data-practice-minutes]').inputValue(),item.id==='naec-2026-asset-102'?'190':'150');
      assert.equal(await page.locator('[data-practice-start]').isDisabled(),true);
      assert.equal(await page.locator('[data-practice-clock]').isVisible(),false);
      await page.locator('[data-practice-minutes]').fill('0');
      await page.locator('[data-practice-confirm]').check();
      assert.equal(await page.locator('[data-practice-start]').isDisabled(),true);
      await page.locator('[data-practice-minutes]').fill('1');
      assert.equal(await page.locator('[data-practice-start]').isEnabled(),true);
      await page.locator('[data-practice-start]').click();
      await page.locator('[data-practice-clock]').waitFor({state:'visible'});
      await page.clock.fastForward(61_000);
      await page.waitForFunction(()=>document.querySelector('[data-practice-clock]').textContent==='0:00');
      assert.equal(await page.locator('[data-row]').first().isEnabled(),true);
      assert.equal(await page.evaluate(key=>localStorage.getItem(key),item.key),null);
      await page.locator('[data-practice-reset]').click();
      assert.equal(await page.locator('[data-practice-start]').isDisabled(),true);
      assert.equal(await page.locator('[data-practice-confirm]').isChecked(),false);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.deepEqual(errors,[]);
      console.log('PASS separate personal source viewer, explicit timer, no official state, no overflow:',item.route,width);
    }finally{await browser.close();}
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
