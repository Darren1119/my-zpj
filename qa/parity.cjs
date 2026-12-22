const { browser, make, wrap, save, fs } = require('./utils.cjs');
const { origin, routes, localOrigin } = require('./urls.cjs');
const baseline = localOrigin('BASELINE', 48715);
const rows = [];
function content() {
  const root = document.getElementById('detail-content');
  const text = (e) => e?.textContent.replace(/\s+/g, '').normalize('NFC') || '';
  const list = (s, fn) => [...root.querySelectorAll(s)].map(fn);
  const path = (u) => u && new URL(u, location.href).pathname;
  return {
    title: text(root.querySelector('h1')),
    copy: text(root.querySelector('.detail-body,.island-essay')),
    meta: text(root.querySelector('.detail-meta')),
    intro: text(root.querySelector('.case-subtitle,.resource-subtitle')),
    longform: list('.detail-flow-item', text),
    headings: list('h2[id]', (h) => [h.id, text(h)]),
    notes: list('.detail-toc a', (a) => [a.dataset.target, text(a)]),
    images: list('img', (i) => [
      path(i.getAttribute('src')),
      i.alt,
      +i.getAttribute('width'),
      +i.getAttribute('height'),
    ]),
    illustrations: list('.detail-body [data-team-ai-zoom]', (a) => path(a.href)),
    video: list('video', (v) => [path(v.dataset.src), path(v.poster)]),
    further: list('.further-reading a', text),
  };
}
wrap(async () => {
  const b = await browser('chrome');
  try {
    const p = await make(b, 1440, 1000, false, { reducedMotion: 'reduce' }),
      q = await make(b, 1440, 1000, false, { reducedMotion: 'reduce' });
    for (const [id, route] of Object.entries(routes)) {
      for (const [page, url] of [
        [p, baseline + '/#project/' + id],
        [q, origin + route],
      ]) {
        await page.goto(url, { waitUntil: 'domcontentloaded' });
        await page.wait(95);
      }
      for (const lang of ['zh', 'en']) {
        await Promise.all(
          [p, q].map(async (page) => {
            if (!(await page.locator('html').getAttribute('lang')).startsWith(lang))
              await page.clickUI('#langBtn');
            await page.waitForFunction((l) => document.documentElement.lang.startsWith(l), lang);
            await page.wait(70);
          }),
        );
        const [old, next] = await Promise.all([p.evaluate(content), q.evaluate(content)]);
        const differences = Object.keys(old).filter(
          (k) => JSON.stringify(old[k]) !== JSON.stringify(next[k]),
        );
        const row = {
          id,
          lang,
          ok: !differences.length,
          characters: next.copy.length,
          images: next.images.length,
          headings: next.headings.length,
          steps: next.longform.length,
          differences,
        };
        if (differences.length)
          for (const key of differences) {
            let a = JSON.stringify(old[key]),
              n = JSON.stringify(next[key]),
              i = 0;
            while (i < a.length && a[i] === n[i]) i++;
            console.log(id, lang, key, i, a.slice(i, i + 72), n.slice(i, i + 72));
          }
        rows.push(row);
        save('parity', rows);
      }
    }
  } finally {
    await b.close();
  }
  console.log('Matching original details', rows.filter((x) => x.ok).length + '/' + rows.length);
  if (rows.some((r) => !r.ok)) process.exitCode = 1;
});
