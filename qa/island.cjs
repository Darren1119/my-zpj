const { make, sceneBrowser, wrap, save, horizontalOverflow, waitForIsland } = require('./utils.cjs');
const assert = require('node:assert/strict');
const { origin } = require('./urls.cjs');
const url = origin + '/work/island/';
const runs = [];
wrap(async () => {
  for (const [engine, w, h] of [
    ['chrome', 1440, 960],
    ['chrome', 390, 844],
    ['webkit', 390, 844],
  ]) {
    const b = await sceneBrowser(engine),
      p = await make(b, w, h, w < 500),
      r = { engine, w, ok: false, events: [], errs: p.err, scenes: 0 };
    runs.push(r);
    p.setDefaultTimeout(60000);
    p.setDefaultNavigationTimeout(60000);
    p.on('console', (m) => {
      if (m.text().startsWith('3d:')) r.events.push(m.text().slice(3));
      if (m.type() === 'error') r.errs.push(m.text().slice(0, 160));
    });
    p.on('request', (req) => {
      if (req.url().endsWith('/assets/island/index.html')) r.scenes++;
    });
    await p.addInitScript(() => {
      if (top === window)
        addEventListener('message', (e) => {
          if (e.data?.type?.startsWith?.('island:'))
            console.log('3d:' + e.data.type + '/' + e.data.active);
        });
    });
    const play = p.locator('.island-tour');
    const exit = p.frameLocator('.island-scene iframe').getByRole('button', { name: '退出展示' });
    const click = (selector) => p.clickUI(selector);
    async function ready() {
      await waitForIsland(p);
      assert.equal(await p.evaluate(horizontalOverflow), 0);
    }
    async function exitTour() {
      // Use the real exit control during the timed tour, before capturing a screenshot.
      await exit.waitFor();
      await p.clickUI(exit, 0, { timeout: 90000 });
      await exit.waitFor({ state: 'hidden' });
      await p.locator('.island-tour:enabled').waitFor();
      assert(await play.isEnabled());
    }
    async function setExpanded(expected) {
      await click('.island-expand');
      await p.waitForFunction(
        (on) => {
          const wrap = document.querySelector('.island-detail .detail-wrap');
          const button = wrap?.querySelector('.island-expand');
          const expanded = document.fullscreenElement === wrap || wrap?.classList.contains('island-wide');
          return expanded === on && button?.getAttribute('aria-label') === (on ? '退出全屏' : '全屏');
        },
        expected,
        { polling: 100 },
      );
    }
    try {
      await p.goto(url);
      await p.wait(320);
      assert.equal(r.scenes, 0);
      await click('.island-entry [href$="/tour/"]');
      await p.waitForURL(url + 'tour/', { waitUntil: 'domcontentloaded' });
      await ready();
      await exitTour();
      await p.shot('3d-' + engine + w, 60000);
      await setExpanded(true);
      await setExpanded(false);
      await click('#langBtn');
      await p.locator('.island-tour').filter({ hasText: '30s tour' }).waitFor();
      assert.equal(await play.innerText(), '30s tour');
      assert.equal(r.scenes, 1);
      await click('#detailBack');
      await p.waitForURL(url);
      assert.equal(await p.locator('iframe').count(), 0);
      await click('.island-entry [href$="/explore/"]');
      await p.waitForURL(url + 'explore/', { waitUntil: 'domcontentloaded' });
      await ready();
      assert((await play.isVisible()) && (await play.isEnabled()));
      assert.equal(await exit.isVisible(), false);
      assert.equal(r.scenes, 2);
      await click('.island-tour');
      await exitTour();
      assert.equal(r.events.filter((entry) => entry === 'island:showcase/true').length, 2);
      await click('#detailBack');
      await p.waitForURL(url);
      await p.waitForFunction(() => document.documentElement.lang === 'en');
      assert.equal(await p.locator('html').getAttribute('lang'), 'en');
      assert.deepEqual(p.err, []);
      r.ok = true;
    } catch (e) {
      r.reason = e.message.slice(0, 1100);
      r.line = e.stack.split('\n').find((t) => t.includes('island.cjs'));
      r.url = p.url();
      await p.shot('3d-fail-' + engine + w).catch(() => {});
    } finally {
      save('island', runs);
      console.log(JSON.stringify(r).slice(0, 1800));
      await b.close();
    }
  }
  if (runs.some((r) => !r.ok)) process.exitCode = 1;
});
