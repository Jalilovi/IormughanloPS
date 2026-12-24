const {start,base,assert}=require('./browser.cjs');
(async()=>{
  const {browser,page,errors}=await start();
  try{
    await page.addInitScript(()=>{
      window.signatureEvents=[];
      for(const type of ['animationstart','animationend','animationcancel']){
        document.addEventListener(type,e=>{
          if(e.animationName.startsWith('ips-signature-'))window.signatureEvents.push({type,name:e.animationName,elapsed:e.elapsedTime});
        });
      }
    });
    await page.goto(base);
    // Simulate the production race: a script can run well before its CSS.
    await page.route('**/*.css',async route=>{
      if(!route.request().url().startsWith(base))return route.fallback();
      await new Promise(resolve=>setTimeout(resolve,450));
      return route.fallback();
    });
    for(const width of [390,1440]){
      await page.setViewportSize({width,height:900});
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.evaluate(()=>sessionStorage.removeItem('ips-signature-v1'));
      await page.goto('about:blank');
      await page.goto(base);
      await page.locator('.hero h1').waitFor();
      await page.waitForFunction(()=>window.signatureEvents.filter(e=>e.type==='animationend'&&e.name==='ips-signature-write').length===2);
      await page.waitForFunction(()=>!document.documentElement.hasAttribute('data-ips-signature'));
      assert.ok(await page.evaluate(()=>window.signatureEvents.some(e=>e.type==='animationend'&&e.name==='ips-signature-fade')),'fade must finish naturally');
      const state=await page.evaluate(()=>({
        events:window.signatureEvents,
        pointer:getComputedStyle(document.querySelector('.ips-signature')).pointerEvents,
        display:getComputedStyle(document.querySelector('.ips-signature')).display,
        overflow:document.documentElement.scrollWidth>innerWidth
      }));
      assert.equal(state.display,'none');
      assert.equal(state.overflow,false);
      assert.ok(state.events.filter(e=>e.type==='animationend'&&e.name==='ips-signature-write').every(e=>Math.abs(e.elapsed-.9)<.02));
      await page.reload();
      await page.locator('.hero h1').waitFor();
      assert.equal(await page.evaluate(()=>window.signatureEvents.length),0,'warm load must not replay');
      await page.evaluate(()=>sessionStorage.removeItem('ips-signature-v1'));
      await page.emulateMedia({reducedMotion:'reduce'});
      await page.goto('about:blank'); await page.goto(base);
      await page.locator('.hero h1').waitFor();
      assert.equal(await page.evaluate(()=>window.signatureEvents.length),0,'reduced motion skips');
      await page.emulateMedia({reducedMotion:'no-preference'});
      await page.goto('about:blank'); await page.goto(base+'#/practice');
      await page.locator('.view-host').waitFor();
      assert.equal(await page.evaluate(()=>window.signatureEvents.length),0,'deep link skips');
      await page.goto('about:blank'); await page.goto(base+'#/account');
      assert.equal(await page.evaluate(()=>document.documentElement.hasAttribute('data-ips-signature')),false,'account skips');
      await page.goto('about:blank'); await page.goto(base);
      await page.locator('.hero h1').waitFor();
      await page.locator('.hero .btn').focus();
      assert.equal(await page.evaluate(()=>document.documentElement.hasAttribute('data-ips-signature')),false,'focus dismisses');
      await page.locator('.hero .btn').click();
      await page.waitForURL(/#\/practice$/);
      console.log('PASS',width,'900 ms stroke, warm/reduced/deep/account skips, focus dismisses, CTA navigation');
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
