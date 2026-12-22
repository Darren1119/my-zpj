const { make, browser, wrap, save } = require('./utils.cjs');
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
    const b = await browser(engine),
      p = await make(b, w, h, w < 500),
      r = { engine, w, ok: false, events: [], errs: p.err, scenes: 0 };
    runs.push(r);
    p.setDefaultTimeout(9000);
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
    const click = async (s) => {
      await p.clickUI(s);
      await p.wait(340);
    };
    async function ready() {
      await p
        .locator('iframe:not([inert]), .island-status button:not([hidden])')
        .first()
        .waitFor({ timeout: 52000 });
      if (await p.locator('.island-status button:visible').count()) throw Error('load failed');
      await p.frameLocator('iframe').locator('canvas').first().waitFor({ timeout: 17000 });
      await p.wait(680);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    }
    try {
      await p.goto(url);
      await p.wait(320);
      assert.equal(r.scenes, 0);
      await click('.island-entry [href$="/tour/"]');
      await ready();
      const exit = p.frameLocator('iframe').getByRole('button', { name: '退出展示' });
      await exit.waitFor();
      await p.shot('3d-' + engine + w);
      await click(exit);
      const play = p.locator('.island-tour');
      assert((await play.isVisible()) && (await play.isEnabled()));
      await click('.island-expand');
      assert(
        await p.evaluate(() => !!(document.fullscreenElement || document.querySelector('.island-wide'))),
      );
      await click('.island-expand');
      assert(
        !(await p.evaluate(
          () => !!(document.fullscreenElement || document.querySelector('.island-wide')),
        )),
      );
      await click('#langBtn');
      assert.equal(await play.innerText(), '30s tour');
      assert.equal(r.scenes, 1);
      await click('#detailBack');
      await p.waitForURL(url);
      assert.equal(await p.locator('iframe').count(), 0);
      await click('.island-entry [href$="/explore/"]');
      await ready();
      assert((await play.isVisible()) && (await play.isEnabled()));
      assert.equal(await exit.isVisible(), false);
      assert.equal(r.scenes, 2);
      await click('.island-tour');
      await exit.waitFor();
      await click(exit);
      await click('#detailBack');
      await p.waitForURL(url);
      assert.equal(await p.locator('html').getAttribute('lang'), 'en');
      assert.deepEqual(p.err, []);
      r.ok = true;
    } catch (e) {
      r.reason = e.message.slice(0, 225);
      r.line = e.stack.split('\n').find((t) => t.includes('island.cjs'));
      r.url = p.url();
      await p.shot('3d-fail-' + engine + w).catch(() => {});
    } finally {
      save('island', runs);
      console.log(JSON.stringify(r).slice(0, 560));
      await b.close();
    }
  }
  if (runs.some((r) => !r.ok)) process.exitCode = 1;
});
