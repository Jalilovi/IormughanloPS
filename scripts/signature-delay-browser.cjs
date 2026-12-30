const {start,base,assert}=require('./browser.cjs');
(async()=>{
  const {browser,page,errors}=await start();
  let resume;
  const held=new Promise(resolve=>{resume=resolve});
  try {
    await page.setViewportSize({width:390,height:844});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.route('**/locales/az.json',async route=>{
      await held;
      await route.fallback();
    });
    await page.goto(base,{waitUntil:'domcontentloaded'});
    await page.locator('html[data-ips-signature-slow]').waitFor({timeout:9000});
    assert.ok(await page.locator('.ips-signature').isVisible());
    assert.ok(await page.locator('.ips-startup-loading [role=status]').isVisible());
    resume();
    await page.locator('.ips-signature').waitFor({state:'hidden'});
    assert.equal(await page.locator('.hero h1').innerText(),'İmtahana pulsuz hazırlıq');
    assert.equal(await page.locator('.hero-cards .card').count(),6);
    assert.equal(await page.locator('[data-ips-signature-slow], .ips-startup-loading').count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS held AZ locale beyond 6500 ms, complete home after release');
  } finally {
    resume();
    await browser.close();
  }
})().catch(e=>{console.error(e);process.exitCode=1});
