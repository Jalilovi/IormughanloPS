const {start,base,assert}=require('./browser.cjs');
const fs=require('node:fs');
(async()=>{
 const {browser,page,errors}=await start();
 const issues=[];
 try{
 await page.goto(base);await page.waitForSelector('.hero');
 for(const lang of ['az','tr','ka','en']){
   await page.selectOption('#lang-select',lang);
   await page.waitForFunction(l=>document.documentElement.lang===l,lang);
   for(const w of [320,390,768,1440]){
    await page.setViewportSize({width:w,height:890});
    await page.evaluate(()=>document.fonts.ready);
    if(lang==='ka'&&[390,1440].includes(w))await page.screenshot({path:'../ips-evidence/ka-'+w+'.png',fullPage:true});
    const menu=page.locator('.nav-toggle');
    if(await menu.isVisible()){
      await menu.focus();await page.keyboard.press('Enter');
      await page.waitForSelector('#site-nav.is-open a:focus');
      assert.equal(await page.evaluate(()=>document.activeElement.closest('nav')?.id),'site-nav');
      await page.keyboard.press('Escape');
      assert.ok(await menu.evaluate(n=>document.activeElement===n));
    }
    for(const route of ['home','subjects','programs','practice']){
      if(route!=='home')await page.evaluate(r=>location.hash='#/'+(r==='programs'?'programs/archive':r),route);
      await page.waitForSelector({home:'.hero',subjects:'.tile',programs:'#program-search',practice:'.practice-page'}[route]);
      if(route==='subjects')await page.locator('summary').last().click();
      const size=await page.evaluate(()=>document.documentElement.scrollWidth);
      if(size>w)issues.push([lang,w,route,size]);
    }
    await page.evaluate(()=>location.hash='#/');
    await page.waitForSelector('.hero');
   }
   console.log(lang,'checked');
 }
 await page.evaluate(()=>document.documentElement.style.fontSize='200%');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.evaluate(()=>document.documentElement.style.fontSize='');
 await page.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'),'utf8'));
 const v=await page.evaluate(async()=>(await axe.run({runOnly:['wcag2a','wcag2aa','wcag21aa','wcag22aa']})).violations.map(v=>[v.id,v.nodes[0].target]));
 console.log('axe home',v,'layout',issues,'errors',errors.slice(0,2));
 assert.deepEqual([...issues,...v,...errors],[]);
 }finally{await browser.close()}
})();
