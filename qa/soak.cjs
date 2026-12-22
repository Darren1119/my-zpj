const { browser, make, wrap, save } = require('./utils.cjs');
const { origin } = require('./urls.cjs');
const { strict: assert } = require('node:assert');
const rounds = Number(process.env.ROUNDS || 61),
  period = Number(process.env.INTERVAL_MS || 60000);
assert(Number.isInteger(rounds) && rounds > 0 && rounds <= 181 && period >= 1500 && period <= 120000);
const state = { origin, start: new Date().toISOString(), rounds, period, cases: [] };
function checkpoint() {
  save('soak', {
    ...state,
    updated: new Date().toISOString(),
    passed: state.cases.filter((t) => t.ok).length,
  });
}
async function exercise(engine, width, height) {
  const b = await browser(engine);
  try {
    const p = await make(b, width, height, width < 1000, { reducedMotion: 'reduce' });
    p.setDefaultTimeout(12000);
    const at = async (url) => {
      await p.waitForURL(origin + url, { waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => !!history.state?.xslView);
      await p.wait(150);
    };
    const click = async (selector) => {
      await p.clickUI(selector);
      await p.wait(200);
    };
    await p.goto(origin + '/#work');
    await at('/#work');
    let lastStart = Date.now();
    for (let i = 0; i < rounds; i++) {
      if (i) await p.wait(Math.max(1, lastStart + period - Date.now()));
      const gap = Date.now() - lastStart;
      lastStart = Date.now();
      const t = { engine, width, round: i + 1, gap, time: new Date().toISOString(), ok: false };
      try {
        if (i % 3 === 0) {
          await click('.fd-open');
          await p.locator('#stage[open]').waitFor();
          await click('#stageNext');
          await click('#stagePrev');
          await click('#stageCap a');
          await at('/work/paige/');
          await p
            .locator('#related-metrics')
            .evaluate((a) => a.scrollIntoView({ block: 'center', behavior: 'instant' }));
          await p.wait(180);
          const y = await p.evaluate(() => scrollY);
          await click('#related-metrics');
          await at('/writing/metrics/');
          await click('#detailBack');
          await at('/work/paige/');
          t.scrollDelta = Math.abs(y - (await p.evaluate(() => scrollY)));
          assert(t.scrollDelta < 4);
          await click('#detailBack');
          await at('/#work');
          await p.locator('#stage[open]').waitFor();
          await click('#stageClose');
        } else if (i % 3 === 1) {
          await p.goto(origin + '/#project/metrics/mx-en-02', { waitUntil: 'commit' }).catch((e) => {
            if (!/interrupted|aborted|ERR_ABORTED|cancelled/i.test(e.message)) throw e;
          });
          await at('/writing/metrics/#mx-02');
          await click('#langBtn');
          await p.reload({ waitUntil: 'load' });
          await p.wait(250);
          assert.equal(await p.locator('html').getAttribute('lang'), 'en');
          const top = await p.locator('#mx-en-02').evaluate((e) => e.getBoundingClientRect().top);
          assert(top > 30 && top < 148);
          await click('#langBtn');
          await p.goto(origin + '/#work');
          await at('/#work');
        } else {
          await click('.fd-open');
          await click('#stageNext');
          await p.goBack();
          await p.wait(320);
          assert.equal(await p.locator('#stage[open]').count(), 0);
          await p.goForward();
          await p.wait(300);
          await p.locator('#stage[open]').waitFor();
          assert.equal(
            await p.locator('#stage a[data-pos="0"]').first().getAttribute('href'),
            '/work/resource-workshop/',
          );
          await click('#stageClose');
        }
        await p.wait(240);
        assert.equal(await p.locator('#stage[open]').count(), 0);
        assert.equal(await p.evaluate(() => document.body.style.overflow), '');
        assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
        assert.deepEqual(p.err, []);
        assert.equal(await p.locator('html').getAttribute('lang'), 'zh-CN');
        t.ok = true;
      } catch (e) {
        t.error = e.message.slice(0, 300);
        t.url = p.url();
        t.duration = Date.now() - lastStart;
        t.pageErrors = p.err.slice(0, 6);
        console.log('issue', JSON.stringify(t));
        p.err.length = 0;
        await p.shot('soak-' + engine + '-' + i).catch(() => {});
        state.cases.push(t);
        checkpoint();
        await p.goto(origin + '/');
        await p.wait(300);
        if ((await p.locator('html').getAttribute('lang')) === 'en') await click('#langBtn');
        await p.goto(origin + '/#work');
        await at('/#work');
      }
      t.duration = Date.now() - lastStart;
      if (t.ok) state.cases.push(t);
      checkpoint();
      if (i % 5 === 0) console.log(engine, 'round', i + 1, 'of', rounds, t.ok);
    }
  } finally {
    await b.close();
  }
}
wrap(async () => {
  await Promise.all([exercise('chrome', 1440, 1000), exercise('webkit', 390, 844)]);
  state.end = new Date().toISOString();
  checkpoint();
  console.log('Finished', state.cases.length, 'checks');
  if (state.cases.some((t) => !t.ok)) process.exitCode = 1;
});
