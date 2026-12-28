// Offline regression against the real exported application. Seed only synthetic local
// attempts to test recovery; this deliberately does not claim PDF readiness or NAEC access.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve('out');
const base = 'http://127.0.0.1:4187/IormughanloPS/';
const start = async (browser, key, seed, locale = 'az') => {
  const page = await browser.newPage({ viewport: { width: 390, height: 850 }, locale });
  let relayReads = 0;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('/functions/v1/naec-paper')) relayReads++;
    if (!url.href.startsWith(base)) return route.abort();
    const file = path.resolve(root, decodeURIComponent(url.pathname.slice(new URL(base).pathname.length)) +
      (url.pathname.endsWith('/') ? 'index.html' : ''));
    if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
      return route.fulfill({ status: 404, body: '' });
    }
    return route.fulfill({ path: file });
  });
  const now = Date.now();
  await page.clock.install({ time: new Date(now) });
  const initial = seed?.(now);
  if (initial) await page.addInitScript(({ key, initial }) => {
    if (localStorage.getItem(key) === null) localStorage.setItem(key, JSON.stringify(initial));
  }, { key, initial });
  return { page, initial, relayRequests: () => relayReads, read: () => page.evaluate(key => JSON.parse(localStorage.getItem(key)), key) };
};

(async () => {
  const browser = await chromium.launch(process.env.IPS_CHROMIUM_PATH
    ? { executablePath: process.env.IPS_CHROMIUM_PATH } : { channel: 'chrome', chromiumSandbox: true });
  try {
    const messages = lang => require('../locales/' + lang + '.json');
    const expectPaperStatus = (page, selector, expected) => page.waitForFunction(
      ({selector,expected}) => document.querySelector(selector)?.textContent === expected, {selector,expected});
    for (const lang of ['az', 'en', 'ka', 'tr']) {
      const key = 'iph:simulation:2026:general-skills:az';
      const { page, read } = await start(browser, key, null, lang);
      await page.goto(base + '#/practice/naec/simulation/general-skills');
      await page.waitForFunction(lang => document.documentElement.lang === lang, lang);
      const errorSelector = '[data-sim-setup] p[role="status"]';
      await expectPaperStatus(page, errorSelector, messages(lang)['practice.focusPaperPreflightError']);
      assert.equal(await page.locator('[data-sim-setup] button.btn').first().isDisabled(), true);
      assert.equal(await page.locator('.exam-paper-local-title').textContent(),messages(lang)['practice.focusPaperLocalTitle']);
      assert.equal(await page.getByLabel('2. '+messages(lang)['practice.localPaper']).count(),1);
      assert.equal(await page.locator('[data-verified-paper-file]').isEnabled(),true);
      assert.equal(await page.locator('[data-sim-clock]').count(), 0);
      assert.equal(await read(), null);
      await page.locator('[data-sim-setup] button.btn-quiet').first().click();
      await expectPaperStatus(page, errorSelector, messages(lang)['practice.focusPaperPreflightError']);
      assert.equal(await read(), null);
      await page.close();
      console.log('PASS failed general exam preflight never starts the clock (including retry):', lang);
    }
    {
      const key = 'iph:simulation:naec:naec-2026-foreign-languages-en-standard-i';
      const {page, read} = await start(browser, key, null);
      await page.goto(base + '#/practice/naec/simulation-exam/naec-2026-foreign-languages-en-standard-i');
      await expectPaperStatus(page, '[data-timed-start] p[role="status"]', messages('az')['practice.focusPaperPreflightError']);
      assert.equal(await page.locator('[data-timed-start] button.btn').first().isDisabled(), true);
      assert.equal(await page.locator('[data-timed-clock]').isVisible(), false);
      assert.equal(await read(), null);
      await page.close();
      console.log('PASS failed individual timed exam preflight does not create an attempt');
    }

    for (const [id, choice, changed] of [
      ['naec-2026-foreign-languages-en-standard-i', 'A', 'B'],
      ['naec-2026-foreign-languages-ru-standard-unlabeled', 'А', 'Б'],
    ]) {
      const key = 'iph:simulation:naec:' + id;
      const { page, initial, read, relayRequests } = await start(browser, key, now => ({
        answers: [choice], formats: {}, notes: {},
        timedState: { phase:'InProgress', id: 'synthetic', startedAt: now, deadline: now + 120_000,
          lastSeenAt: now, awayUntil: null, done: false },
      }));
      await page.goto(base + '#/practice/naec/simulation-exam/' + id);
      const field = page.locator('select[data-row="0"]');
      await field.waitFor({ state: 'visible' });
      await expectPaperStatus(page, '[data-paper-status]', messages('az')['practice.focusPaperError']);
      const relayCount = relayRequests();
      await page.evaluate(() => {
        const status = document.querySelector('[data-paper-status]');
        window.__ipsPaperStatusMutations = 0;
        const observer = new MutationObserver(records => { window.__ipsPaperStatusMutations += records.length; });
        observer.observe(status, {attributes:true,childList:true,characterData:true,subtree:true});
        for(let i=0;i<2;i++) document.querySelector('.practice-paper').dispatchEvent(new Event('ips-paper-timer-state'));
      });
      await page.clock.fastForward(1000);
      assert.equal(await page.evaluate(() => window.__ipsPaperStatusMutations), 0);
      assert.equal(relayRequests(), relayCount);
      assert.equal((await read()).timedState.deadline, initial.timedState.deadline);
      assert.equal(await field.inputValue(), choice);
      await field.selectOption(changed);
      await page.reload();
      await field.waitFor({ state: 'visible' });
      assert.equal(await field.inputValue(), changed);
      assert.equal((await read()).answers[0], changed);
      assert.equal((await read()).timedState.deadline, initial.timedState.deadline);
      await page.clock.fastForward(120_000);
      await page.locator('[data-timed-result]').waitFor({ state: 'visible' });
      await expectPaperStatus(page, '[data-paper-status]', messages('az')['practice.focusPaperReviewError']);
      assert.ok(await field.isDisabled());
      assert.equal(await field.inputValue(), changed);
      assert.equal((await read()).timedState.phase, 'Expired');
      await page.close();
      console.log('PASS foreign answers survive reload and expire without changing deadline:', id);
    }

    const key = 'iph:simulation:2026:general-skills:az';
    const { page, initial, read, relayRequests } = await start(browser, key, now => ({
      mode: 'official', durations: [60_000, 60_000], phase: 'verbal',
      firstEnds: now + 60_000, finalEnds: now + 120_000, current: 1, answers: {},
      metrics: { 1: { active: 0, visits: 1, changes: 0 } }, awayUntil: null, lastSeenAt: now,
    }));
    await page.goto(base + '#/practice/naec/simulation');
    const answer = page.locator('[data-sim-answer]');
    await answer.waitFor({ state: 'visible' });
    await answer.selectOption('a');
    await page.locator('[data-sim-number="40"]').click();
    await answer.selectOption('b');
    await page.reload();
    await answer.waitFor({ state: 'visible' });
    assert.equal(await answer.inputValue(), 'b');
    const before = await read();
    assert.equal(before.firstEnds, initial.firstEnds);
    assert.equal(before.finalEnds, initial.finalEnds);
    await page.clock.fastForward(61_000);
    await page.locator('[data-sim-number="41"]').waitFor({ state: 'visible' });
    assert.equal(await page.locator('[data-sim-number="1"]').count(), 0);
    // This synthetic attempt shortens both endpoints to test expiry and does not
    // model official durations. The state machine's official timing is unit-tested.
    assert.deepEqual((await read()).answers, {1:'a',40:'b'});
    assert.equal((await read()).current, 41);
    await answer.selectOption('a');
    await page.clock.fastForward((await read()).finalEnds - await page.evaluate(() => Date.now()) + 1000);
    await page.locator('#sim-result-title').waitFor();
    assert.equal((await read()).phase, 'done');
    assert.deepEqual((await read()).answers, {1:'a',40:'b',41:'a'});
    await page.close();
    console.log('PASS general skills question navigation, reload, phase lock and final results');
  } finally {
    await browser.close();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
