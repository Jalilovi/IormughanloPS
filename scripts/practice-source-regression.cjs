// Local static browser regression, with all upstream requests blocked.
// No production network, student accounts or PDFs are used.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve('out');
const prefix = '/IormughanloPS/';
const mime = {'.js':'text/javascript','.mjs':'text/javascript','.html':'text/html','.json':'application/json','.css':'text/css','.woff2':'font/woff2','.png':'image/png'};
(async () => {
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://127.0.0.1/');
    const file = path.resolve(root, decodeURIComponent(u.pathname.slice(prefix.length)) + (u.pathname.endsWith('/') ? 'index.html' : ''));
    if (!u.pathname.startsWith(prefix) || !file.startsWith(root + path.sep) || !fs.statSync(file, {throwIfNoEntry:false})?.isFile()) {
      res.writeHead(404).end(); return;
    }
    res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'});
    fs.createReadStream(file).pipe(res);
  }).listen(0, '127.0.0.1');
  await new Promise(resolve => server.once('listening', resolve));
  const origin = 'http://127.0.0.1:' + server.address().port;
  let browser;
  try {
    browser = await chromium.launch(process.env.CHROMIUM_PATH ? {executablePath:process.env.CHROMIUM_PATH} : {});
    for (const width of [1440, 390]) {
      const context = await browser.newContext({viewport:{width,height:900}});
      await context.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
      const page = await context.newPage();
      await page.goto(origin + prefix + 'practice/#/practice/naec/quiz/practice-biology');
      await page.locator('[data-quiz-start="full"]').click();
      // A source question without a separate context passage reliably tests the one-page fallback.
      const q = page.locator('.practice-question').filter({has:page.locator('[data-quiz-paper]')}).filter({hasNot:page.locator('.quiz-material details')}).first();
      await q.scrollIntoViewIfNeeded();
      const choice = q.locator('[data-source-required]').first();
      const fallback = q.locator('[data-quiz-paper-fallback]');
      await fallback.waitFor({state:'visible'});
      assert.equal(await choice.isDisabled(), true);
      const confirm = fallback.locator('[data-quiz-source-confirm]');
      assert.equal(await confirm.isDisabled(), true);
      // No external network is actually fetched; this tests the explicit human acknowledgment.
      const [pop] = await Promise.all([page.waitForEvent('popup'), fallback.locator('a').click()]);
      await pop.close();
      assert.equal(await confirm.isEnabled(), true);
      await confirm.click();
      assert.equal(await choice.isEnabled(), true);
      await choice.check();
      assert.equal(await choice.isChecked(), true);
      assert.equal(await page.locator('.practice-question').filter({has:page.locator('[data-quiz-paper]')}).last().locator('[data-source-required]').first().isDisabled(), true);
      console.log('PASS', width, 'failed source stays locked until direct official page is acknowledged');
      await page.goto(origin + prefix + 'practice/#/practice/naec/quiz/practice-foreign-en');
      await page.locator('[data-quiz-start="full"]').click();
      const withContext = page.locator('.practice-question').filter({has:page.locator('.quiz-material details')}).first();
      const contextChoice = withContext.locator('[data-source-required]').first();
      const panels = withContext.locator('[data-quiz-paper]');
      assert.equal(await panels.count(), 2);
      const ack = async panel => {
        await panel.scrollIntoViewIfNeeded();
        const fallback = panel.locator('[data-quiz-paper-fallback]');
        await fallback.waitFor({state:'visible'});
        const [pop] = await Promise.all([page.waitForEvent('popup'), fallback.locator('a').click()]);
        await pop.close();
        await fallback.locator('[data-quiz-source-confirm]').click();
      };
      await ack(panels.last());
      assert.equal(await contextChoice.isDisabled(), true);
      await withContext.locator('details summary').click();
      await ack(panels.first());
      assert.equal(await contextChoice.isEnabled(), true);
      console.log('PASS', width, 'question with a separate passage stays locked until both pages are acknowledged');
      await context.close();
    }
  } finally {
    await browser?.close();
    server.close();
  }
})().catch(error=> { console.error(error); process.exitCode=1; });
