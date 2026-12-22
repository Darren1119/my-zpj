const { make, browser, wrap, save } = require('./utils.cjs');
const { origin, routes, catalog } = require('./urls.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const tests = [];
const add = (source, target, chapter, lang = 'zh') => tests.push({ source, target, chapter, lang });
for (const [id, url] of Object.entries(routes)) add('/#project/' + id, url);
const keys = JSON.parse(fs.readFileSync('bookmarks.json', 'utf8'));
for (const [key, id] of Object.entries(keys)) {
  const chapter = key.replace(/-en-(\d+)$/, '-$1');
  add('/#' + key, id ? routes[id] + '#' + chapter : '/#work', id ? chapter : null);
}
for (const [id, key] of [
  ['resource-workshop', 'resource-workshop-20261104-02'],
  ['paige', 'paige-20261104-04'],
  ['metrics', 'mx-en-02'],
  ['babi', 'flowsec-3'],
  ['island', 'island-search'],
]) {
  const name = key === 'island-search' ? 'island-structure' : key.replace(/-en-(\d+)$/, '-$1');
  add('/#project/' + id + '/' + key, routes[id] + '#' + name, name, 'en');
}
for (const name of ['human', 'archive', 'signal']) add('/#' + name, '/' + name + '/');
add('/#next', '/#work');
add('/#project/not-a-project', '/#work');
add('/#flowsec-99', '/#work');
add('/v2.html#project/metrics/mx-02', '/writing/metrics/#mx-02', 'mx-02');
add('/index.html#project/paige', '/work/paige/');
const engine = process.argv[2] || 'chrome';
const result = [];
wrap(async () => {
  const b = await browser(engine);
  const desktop = engine === 'chrome';
  const p = await make(b, desktop ? 1440 : 390, desktop ? 1000 : 844, !desktop, {
    reducedMotion: 'reduce',
  });

  try {
    for (const t of tests) {
      const item = { ...t, ok: false };
      p.err.length = 0;
      try {
        if (p.url().startsWith(origin))
          await p.evaluate((lang) => localStorage.setItem('xsl-lang', lang), t.lang);
        if (p.url().startsWith(origin + '/#')) await p.goto('about:blank');
        await p.goto(origin + t.source, { waitUntil: 'commit' }).catch((e) => {
          if (!/interrupted|aborted|ERR_ABORTED|cancelled/i.test(e.message)) throw e;
        });
        await p.waitForURL(origin + t.target, { timeout: 4000, waitUntil: 'domcontentloaded' });
        await p.waitForFunction(
          (l) =>
            location.pathname !== '/'
              ? document.documentElement.lang.startsWith(l) && !!history.state?.xslView
              : !!history.state?.xslView,
          t.lang,
          { timeout: 2400 },
        );
        await p.wait(85);
        item.page = await p.evaluate(() => ({
          h1: document.querySelector('.page.active h1')?.textContent,
          focus: document.activeElement?.id,
          y: scrollY,
          top: document.activeElement?.getBoundingClientRect().top,
          parent: history.state?.xslView?.parent,
        }));
        if (t.chapter) {
          assert.equal(item.page.focus.replace(/-en-(\d+)$/, '-$1'), t.chapter);
          assert(
            item.page.top >= 42 && item.page.top < (desktop ? 1000 : 844),
            'Heading outside viewport: ' + item.page.top,
          );
        }
        if (t.target === '/#work')
          assert(await p.locator('#work').evaluate((e) => e.getBoundingClientRect().top <= 145));
        const targetId = Object.keys(routes).find((id) => routes[id] === t.target.split('#')[0]);
        if (targetId) {
          assert.equal(item.page.h1, catalog[targetId].title[t.lang]);
          if (t.lang === 'en') {
            item.page.title = await p.title();
            assert.equal(item.page.title, item.page.h1 + ' · Xie Songlun');
          }
          assert.equal(item.page.parent, false);
        }
        assert.deepEqual(p.err, []);
        item.ok = true;
      } catch (e) {
        item.error = e.message.slice(0, 260);
        item.actual = p.url();
        console.log(t.source, item.error.slice(0, 110));
      }
      result.push(item);
      save('links-' + engine, result);
    }
    for (const path of ['/missing-page/', '/work/undefined/', '/writing/paige/']) {
      const item = { source: path, ok: false };
      try {
        const res = await p.goto(origin + path);
        assert.equal(res.status(), 404);
        await p.wait(250);
        assert(await p.locator('.missing a[href="/"]').isVisible());
        await p.clickUI('.missing a');
        await p.waitForURL(origin + '/');
        item.ok = true;
      } catch (e) {
        item.error = e.message.slice(0, 240);
      }
      result.push(item);
      save('links-' + engine, result);
    }
  } finally {
    await b.close();
  }
  console.log(engine, result.filter((r) => r.ok).length + '/' + result.length);
  if (result.some((r) => !r.ok)) process.exitCode = 1;
});
