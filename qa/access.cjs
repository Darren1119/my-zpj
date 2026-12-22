const { browser, make, wrap, save } = require('./utils.cjs');
const { origin, all } = require('./urls.cjs');
const rules = require.resolve('axe-core/axe.min.js');
const w = Number(process.argv[2] || 390);
const cases = Object.entries(all).filter(
  ([id]) => !process.env.CASE || process.env.CASE.split(',').includes(id),
);
const results = [];
wrap(async () => {
  const b = await browser();
  try {
    for (const [id, url] of cases) {
      const p = await make(b, w, w < 500 ? 844 : 1000, w < 500, { reducedMotion: 'reduce' });
      try {
        await p.goto(origin + url, { waitUntil: 'load' });
        await p.wait(100);
        await p.addScriptTag({ path: rules });
        // The five touch hints fade in once, independently of the room cards.
        // Audit the visible labels in both languages, then the settled dialogs.
        const touchHints = id === 'human' && w < 500;
        async function waitForHints(shown) {
          await p.waitForFunction((visible) => {
            const stage = document.getElementById('campStage');
            const hints = [...stage.querySelectorAll('.room-hits .camp-chip')];
            return stage.classList.contains('chips-tease') === visible &&
              hints.length === 5 &&
              hints.every((hint) => getComputedStyle(hint).opacity === (visible ? '1' : '0'));
          }, shown, { timeout: 7000 });
        }
        async function audit(scope, lang) {
          const out = await p.evaluate(async () => {
            const report = await axe.run(document, {
              runOnly: {
                type: 'tag',
                values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'],
              },
              resultTypes: ['violations'],
            });
            return {
              pass: report.passes.length,
              incomplete: report.incomplete.map((x) => x.id),
              violations: report.violations.map((v) => ({
                id: v.id,
                impact: v.impact,
                count: v.nodes.length,
                nodes: v.nodes
                  .slice(0, 6)
                  .map((n) => ({ target: n.target, text: n.failureSummary.slice(0, 270) })),
              })),
            };
          });
          results.push({ id, w, lang, scope, ...out });
          save(process.env.DEST || 'access-' + w, results);
          if (out.violations.length)
            console.log(id, lang, scope, out.violations.map((t) => t.id + '/' + t.count).join(','));
        }
        if (touchHints) await waitForHints(true);
        await audit('page', 'zh');
        await p.clickUI('#langBtn');
        await p.wait(185);
        if (touchHints) await waitForHints(true);
        await audit('page', 'en');
        if (id === 'home') {
          await p.clickUI('.fd-open');
          await p.wait(200);
          await audit('folder', 'en');
          await p.keyboard.press('Escape');
          await p.wait(125);
          await p.clickUI('.life-link');
          await p.wait(160);
          await audit('album', 'en');
          await p.clickUI('.al-photo-button');
          await p.wait(150);
          await audit('photo', 'en');
        }
        if (id === 'human') {
          if (touchHints) await waitForHints(false);
          await p.clickUI('#campShaker');
          // Reduced motion shortens the fades but the cards still have staggered delays.
          await p.locator('#roomPop.open[aria-hidden="false"]').waitFor();
          await p.waitForFunction(() => {
            const cards = [...document.querySelectorAll('#roomPopStack .room-card')];
            return cards.length > 0 && cards.every((el) => getComputedStyle(el).opacity === '1');
          });
          await p.evaluate(async () => {
            await document.fonts.ready;
            const visible = [...document.querySelectorAll('#roomPopStack img')].filter((img) => {
              const { top, bottom } = img.getBoundingClientRect();
              return bottom > 0 && top < innerHeight;
            });
            await Promise.all(visible.map((img) => img.decode()));
          });
          await audit('cocktail', 'en');
          await p.clickUI('#roomPopStack .room-card[data-full]');
          await p.locator('#roomLightbox.open img').evaluate((img) => img.decode());
          await audit('lightbox', 'en');
        }
        if (id === 'resource-workshop') {
          await p.clickUI('[data-team-ai-zoom]');
          await p.wait(210);
          await audit('zoom', 'en');
        }
      } finally {
        await p.context().close();
      }
    }
  } finally {
    await b.close();
  }
  console.log(
    w,
    results.length,
    'views',
    results.filter((r) => r.violations.length).length,
    'with findings',
  );
  if (results.some((r) => r.violations.length)) process.exitCode = 1;
});
