const { make, browser, wrap, save } = require('./utils.cjs');
const assert = require('node:assert/strict');
const { origin: base } = require('./urls.cjs');
const records = [];
wrap(async () => {
  for (const [eng, w, h] of [
    ['chrome', 320, 568],
    ['webkit', 390, 844],
    ['chrome', 568, 320],
    ['chrome', 768, 1024],
    ['chrome', 1440, 1000],
  ]) {
    const b = await browser(eng);
    const p = await make(b, w, h, w <= 768, { reducedMotion: 'reduce' });
    const r = { eng, w, h, errs: p.err, ok: false };
    records.push(r);
    const to = async (u) => {
      await p.goto(base + u, { waitUntil: 'domcontentloaded' });
      await p.wait(300);
    };
    const click = async (selector) => {
      await p.clickUI(selector);
      await p.wait(185);
    };
    try {
      let widths = [];
      for (const path of ['/', '/work/paige/', '/writing/metrics/', '/work/island/']) {
        await to(path);
        for (const lang of ['zh', 'en']) {
          const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
          widths.push(overflow);
          await click('#langBtn');
        }
      }
      r.overflow = widths;
      assert.equal(Math.max(...widths), 0);
      await to('/work/paige/#paige-20261104-02');
      await click('#langBtn');
      const english = await p.title();
      assert.match(english, /Xie Songlun/);
      await p.reload({ waitUntil: 'load' });
      await p.waitForFunction(() => document.documentElement.lang === 'en');
      await p.wait(300);
      r.reloadedTitle = await p.title();
      assert.equal(r.reloadedTitle, english);
      assert.equal(await p.locator('head title').count(), 1);
      assert.equal(new URL(p.url()).hash, '#paige-20261104-02');
      await click('#langBtn');
      assert.match(await p.title(), /谢松伦/);
      await to('/#work');
      await click('.fd-open');
      await click('#stageNext');
      const fit = await p.evaluate(() => {
        const box = (s) => document.querySelector(s).getBoundingClientRect();
        const img = box('.st-card[data-pos="0"]'),
          caption = box('#stageCap'),
          btn = box('#stageNext');
        return [img.bottom, caption.top, caption.bottom, btn.top, btn.bottom, innerHeight];
      });
      r.fit = fit;
      assert(fit[0] <= fit[1] + 1 && fit[2] <= fit[3] && fit[4] <= fit[5]);
      await click('#stageClose');
      await click('.mh-navright a[href="/#about"]');
      await p.reload();
      await p.wait(300);
      r.about = await p.locator('#about').evaluate((el) => el.getBoundingClientRect().top);
      assert(r.about < 155 && r.about >= -1);
      await click('.nav-logo');
      assert(await p.evaluate(() => scrollY < 2));
      await to('/work/paige/');
      const inline = await p.locator('.detail-toc-inline').isVisible();
      async function choose(n) {
        const root = inline ? '.detail-toc-inline' : '#detailToc';
        if (inline && !(await p.locator(root).evaluate((e) => e.open))) await click(root + ' summary');
        const link = p.locator(root + ' a').nth(n);
        await click(link);
        return await link.getAttribute('href');
      }
      r.first = await choose(1);
      await click('#langBtn');
      r.second = await choose(4);
      await click('#langBtn');
      r.returned = new URL(p.url()).hash;
      assert.equal(r.returned, r.first);
      await p.reload();
      await p.wait(350);
      assert.equal(await p.evaluate(() => document.activeElement.id), r.first.substring(1));
      if (w > 1200) {
        await to('/writing/metrics/');
        const links = p.locator('#detailToc a');
        for (const link of [links.last(), links.nth(-2), links.last()]) {
          await click(link);
          assert.equal(await link.getAttribute('aria-current'), 'location');
        }
      }
      assert.deepEqual(p.err, []);
      r.ok = true;
    } catch (e) {
      r.reason = e.message.slice(0, 300);
      r.line = e.stack.split('\n').find((t) => t.includes('edge.cjs'));
      await p.shot('edge-' + eng + w).catch(() => {});
    } finally {
      save('edge', records);
      console.log(JSON.stringify(r).slice(0, 620));
      await b.close();
    }
  }
  if (records.some((r) => !r.ok)) process.exitCode = 1;
});
