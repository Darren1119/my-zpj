const { make, browser, wrap, save, gesture, fs } = require('./utils.cjs');
const assert = require('node:assert/strict');
const { origin } = require('./urls.cjs');
const homepage=require('../content/home.json');
const posts=homepage.groups.flatMap(group=>group.items);
const folderSize=homepage.folders[0].cards.length;
const configs = [
  ['chrome', 1440, 1000],
  ['chrome', 390, 844],
  ['webkit', 390, 844],
  ['firefox', 1366, 768],
  ['webkit', 1280, 800],
];
const all = [],
  exceptions = [];
async function test(b, engine, w, h) {
  const mobile = w < 500;
  let p;
  async function scenario(title, body) {
    if (process.env.CASE && !title.includes(process.env.CASE)) return;
    p = await make(b, w, h, mobile, { reducedMotion: 'reduce' });
    p.setDefaultTimeout(4500);
    const messages = [];
    p.on('console', (m) => {
      if (m.type() === 'error') messages.push(m.text().slice(0, 135));
    });
    p.on('request', (r) => {
      if (
        !r.url().startsWith(origin + '/') &&
        !r.url().startsWith('data:') &&
        !r.url().startsWith('blob:')
      )
        messages.push(r.url().slice(0, 137));
    });
    let rec = { engine, w, title, ok: false };
    try {
      await body(rec);
      assert.deepEqual(p.err, []);
      assert.deepEqual(messages, []);
      rec.ok = true;
    } catch (e) {
      rec.error = e.message.slice(0, 300);
      rec.url = p.url();
      rec.events = p.err.slice(0, 4);
      rec.console = messages.slice(0, 3);
      rec.line = e.stack
        .split('at ')
        .find((s) => s.includes('journey.cjs'))
        ?.slice(-46);
      console.log('FAIL', engine, w, title, JSON.stringify(rec).slice(0, 565));
      try {
        await p.shot(engine + '-' + w + '-' + title);
      } catch {}
    } finally {
      all.push(rec);
      save(process.env.DEST || 'journey', all);
      await p.context().close();
    }
  }
  const to = async (r) => {
    await p.goto(origin + r, { waitUntil: 'domcontentloaded' });
    await p.wait(240);
  };
  const click = async (s, i = 0) => {
    await p.clickUI(s, i);
    await p.wait(235);
  };
  const check = async (s) => p.locator(s).first().waitFor({ state: 'visible' });
  const pos = () => p.evaluate(() => scrollY);
  const lang = async (l) => assert.equal(await p.locator('html').getAttribute('lang'), l);
  const here = async (r) => {
    await p.waitForURL(origin + r);
    await p.wait(125);
  };
  const active = '.st-card[data-pos="0"]';
  await scenario('folders', async (rec) => {
    await to('/');
    await click('.fd-open');
    await check('#stage[open]');
    assert.equal(await p.locator('#stagePosition').innerText(), '1 / ' + folderSize);
    if (mobile && engine === 'chrome') {
      await gesture(p, 330, 350, -205, 3);
      await p.setViewportSize({ width: 844, height: 390 });
      await p.wait(180);
      rec.rotate = await p.evaluate(() => [
        document.querySelector('#stageNext').getBoundingClientRect().bottom,
        innerHeight,
      ]);
      assert(rec.rotate[0] <= rec.rotate[1]);
      await p.setViewportSize({ width: w, height: h });
    } else await click('#stageNext');
    assert.equal(await p.locator('#stagePosition').innerText(), '2 / ' + folderSize);
    await p.keyboard.press('ArrowLeft');
    await p.wait(180);
    await click(active);
    await here('/work/paige/');
    await check('.detail-title');
    await click('#detailBack');
    await here('/');
    await check('#stage[open]');
    assert.equal(await p.locator(active).getAttribute('href'), '/work/paige/');
    await p.keyboard.press('Escape');
    await p.wait(150);
    assert(await p.evaluate(() => document.activeElement.matches('.fd-open')));
  });
  await scenario('history', async (rec) => {
    await to('/#home');
    await click('.mh-navright a[href="/#work"]');
    await click('.fd-open');
    await click('#stageNext');
    await p.goBack();
    await here('/#home');
    await p.wait(250);
    assert.equal(await p.locator('#stage[open]').count(), 0);
    assert.equal(await p.evaluate(() => document.body.style.overflow), '');
    assert((await pos()) < 3);
    await p.goForward();
    await here('/#work');
    await check('#stage[open]');
    assert.equal(await p.locator('#stagePosition').innerText(), '2 / ' + folderSize);
    await click('#stageClose');
  });
  await scenario('roundtrip', async (rec) => {
    await to('/#work');
    await click('.fd-open');
    await click('#stageCap a');
    await here('/work/paige/');
    await p.locator('#related-metrics').evaluate((a) => a.scrollIntoView({ block: 'center' }));
    await p.wait(150);
    rec.y = await pos();
    await click('#related-metrics');
    await here('/writing/metrics/');
    await check('h1.detail-title');
    await click('#detailBack');
    await here('/work/paige/');
    rec.back = await pos();
    assert(Math.abs(rec.y - rec.back) < 4);
    await click('#detailBack');
    await here('/#work');
    await check('#stage[open]');
    assert.equal(await p.locator('#stagePosition').innerText(), '1 / ' + folderSize);
  });
  await scenario('writing', async (rec) => {
    await to('/');
    assert.equal(await p.locator('#writingList a:visible').count(), posts.filter(item=>item.featured).length);
    await click('.mh-navright a[href="/#writing"]');
    await click('#writingToggle');
    assert.equal(await p.locator('#writingList a:visible').count(), posts.length);
    await click('#post-metrics');
    await here('/writing/metrics/');
    await click('#detailBack');
    await here('/#writing');
    assert.equal(await p.locator('#writingList a:visible').count(), posts.length);
    rec.active = await p.evaluate(() => document.activeElement.id);
    assert.equal(rec.active, 'post-metrics');
    await click('#langBtn');
    await lang('en');
    await p.reload();
    await p.wait(300);
    await lang('en');
    assert.equal(await p.locator('#writingList a:visible').count(), posts.length);
  });
  await scenario('legacy', async (rec) => {
    await to('/#project/metrics/mx-en-02');
    await here('/writing/metrics/#mx-02');
    rec.zy = await p.locator('#mx-02').evaluate((el) => el.getBoundingClientRect().top);
    assert(rec.zy > 30 && rec.zy < 146);
    assert.equal(await p.evaluate(() => document.activeElement.id), 'mx-02');
    await click('#langBtn');
    await lang('en');
    rec.ey = await p.locator('#mx-en-02').evaluate((el) => el.getBoundingClientRect().top);
    assert(rec.ey > 30 && rec.ey < 146);
    await p.reload({ waitUntil: 'load' });
    await p.wait(300);
    await lang('en');
    rec.reload = await p.locator('#mx-en-02').evaluate((el) => el.getBoundingClientRect().top);
    assert(rec.reload > 30 && rec.reload < 146);
    await to('/#paige-20261104-02');
    await here('/work/paige/#paige-20261104-02');
    await to('/#project/island/island-search');
    await here('/work/island/#island-structure');
    await check('#island-structure');
  });
  await scenario('island', async (rec) => {
    await to('/work/island/');
    assert.equal(await p.locator('iframe').count(), 0);
    const first = '.island-comparison button[data-view="0"]';
    await click(first);
    await click('#langBtn');
    assert.equal(await p.locator(first).first().getAttribute('aria-pressed'), 'true');
    await p.reload({ waitUntil: 'domcontentloaded' });
    await p.wait(220);
    assert.equal(await p.locator(first).first().getAttribute('aria-pressed'), 'true');
    await lang('en');
    assert.equal(await p.locator('iframe').count(), 0);
  });
  await scenario('workshop', async (rec) => {
    await to('/');
    await click('.fd-open');
    await click('#stageNext');
    await click('#stageCap a');
    await here('/work/resource-workshop/');
    await check('#page-detail.active h1');
    await click('#detailBack');
    await here('/');
    await check('#stage[open]');
    assert.equal(await p.locator('#stagePosition').innerText(), '2 / ' + folderSize);
  });
  await scenario('media', async (rec) => {
    const vids = [];
    p.on('request', (r) => {
      if (r.url().includes('.mp4')) vids.push(r.url());
    });
    await to('/work/paige/');
    assert.equal(vids.length, 0);
    const img = p.locator('[data-team-ai-zoom]').first();
    await img.scrollIntoViewIfNeeded();
    await p.wait(150);
    rec.y = await pos();
    await click(img);
    await check('#teamAiZoom[open]');
    await p.locator('.zoom-viewport img').evaluate((i) => i.decode());
    await click('#teamAiZoom button');
    rec.back = await pos();
    assert(Math.abs(rec.y - rec.back) < 4);
    await click('[data-video-play]');
    await p.waitForFunction(() => document.querySelector('video').currentTime > 0);
    assert(vids.length);
    await p.wait(185);
    const video = await p
      .locator('video')
      .first()
      .evaluate((v) => ({ time: v.currentTime, error: v.error?.code || null, playing: !v.paused }));
    assert(!video.error && video.time > 0 && video.playing);
    rec.video = video;
    // Firefox can satisfy a media seek from its decoder cache after a successful range request.
    if (engine === 'firefox') {
      rec.cache = p.err.filter((msg) => msg === 'NS_ERROR_PARSED_DATA_CACHED ' + vids[0]);
      p.err = p.err.filter((msg) => !rec.cache.includes(msg));
    }
  });
  await scenario('album', async (rec) => {
    await to('/');
    await click('.life-link', 1);
    await check('#album[open]');
    await click('.al-sec:nth-of-type(2) .al-photo-button');
    await check('#stage[open]');
    await click('#stageNext');
    assert.equal(await p.locator('#stagePosition').innerText(), '2 / 13');
    await click('#stageClose');
    await click('#albumClose');
    await p.evaluate(() =>
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true }),
    );
    await click('.mh-quick-link[data-copy]');
    await check('#copyFallback[open]');
    await click('#copyFallback button');
    assert.equal(await p.locator('dialog[open]').count(), 0);
  });
  console.log('done', engine, w, all.filter((r) => r.ok).length + '/' + all.length);
}
wrap(async () => {
  for (const [engine, w, h] of configs) {
    if (process.env.ONE && w !== 1440) continue;
    const b = await browser(engine);
    try {
      await test(b, engine, w, h);
    } finally {
      await b.close();
    }
  }
  if (all.some((x) => !x.ok)) process.exitCode = 1;
});
