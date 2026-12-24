const {start,base,assert} = require('./browser.cjs');

(async()=>{
  const {browser,page,errors}=await start();
  const selectors=['.hero h1','.hero p','.hero .btn','.hero-drawing','.hero-cards li'];
  try {
    await page.addInitScript(()=>{
      window.introStarts=[];
      document.addEventListener('animationstart',event=>{
        if(event.animationName.startsWith('ips-home-')) {
          window.introStarts.push({name:event.animationName,tag:event.target.tagName});
        }
      });
    });
    for(const width of [390,1440]) {
      await page.setViewportSize({width,height:900});
      for(const reducedMotion of ['no-preference','reduce']) {
        await page.emulateMedia({reducedMotion});
        // A fresh document per case (hash navigation alone does not reset event history).
        await page.goto('about:blank');
        await page.goto(base);
        await page.locator('.hero h1').waitFor();
        const button=page.locator('.hero .btn');
        assert.equal(await button.getAttribute('href'),'#/practice');
        await button.focus();
        assert.equal(await button.evaluate(el=>getComputedStyle(el).pointerEvents),'auto');
        await page.waitForFunction(selectors=>selectors.every(selector=>
          [...document.querySelectorAll(selector)].every(el=>{
            const style=getComputedStyle(el);
            return style.display==='none'||Number(style.opacity)===1;
          })),selectors);
        const settled=await page.evaluate(()=>({
          width:document.documentElement.scrollWidth,
          inner:innerWidth,
          starts:window.introStarts
        }));
        assert.ok(settled.width<=settled.inner,'no horizontal overflow');
        if(reducedMotion==='reduce') assert.equal(settled.starts.length,0);
        else {
          assert.ok(settled.starts.some(e=>e.name==='ips-home-rise'&&e.tag==='H1'));
          assert.ok(settled.starts.some(e=>e.name==='ips-home-rise'&&e.tag==='LI'));
          if(width===1440) assert.ok(settled.starts.some(e=>e.name==='ips-home-book'));
        }
        await button.click();
        await page.waitForURL(/#\/practice$/);
        assert.equal(await page.locator('.hero').count(),0);
        console.log('PASS intro',width,reducedMotion,'animations',settled.starts.length);
      }
    }
    assert.deepEqual(errors,[]);
  } finally {await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
