'use strict';

const { browser, make, fs } = require('./utils.cjs');
const { localOrigin, catalog } = require('./urls.cjs');
process.chdir(__dirname);

const origin = localOrigin('ORIGIN', 48736);
const viewports = [
  { width: 375, height: 812, dpr: 2, touch: true, label: 'phone-2x' },
  { width: 430, height: 932, dpr: 3, touch: true, label: 'phone-3x' },
  ...[759, 760, 761].map((width) => ({ width, height: 900, dpr: 2, touch: true, label: 'tablet-760' })),
  ...[1023, 1024, 1025].map((width) => ({
    width,
    height: 800,
    dpr: 1,
    touch: false,
    label: 'desktop-1024',
  })),
  ...[1279, 1280, 1281].map((width) => ({
    width,
    height: 900,
    dpr: 1,
    touch: false,
    label: 'desktop-1280',
  })),
  { width: 1920, height: 1080, dpr: 1, touch: false, label: 'large' },
  { width: 844, height: 390, dpr: 3, touch: true, label: 'landscape' },
  { width: 720, height: 500, dpr: 2, touch: false, label: 'desktop-200pct-equivalent' },
];
const wantedEngines = (process.env.ENGINES || 'chrome,webkit').split(',');
const wantedWidths = process.env.WIDTHS?.split(',').map(Number);
const sizes = viewports.filter((size) => !wantedWidths || wantedWidths.includes(size.width));
if (!sizes.length || !wantedEngines.every((engine) => ['chrome', 'webkit'].includes(engine))) {
  throw new Error('ENGINES=chrome,webkit and WIDTHS=375,760,... select a subset of the breakpoint matrix.');
}
const data = {
  origin,
  started: new Date().toISOString(),
  notes: [
    'CSS breakpoints at 760, 1024 and 1280 are checked on both sides. No 820 breakpoint applies to these three pages.',
    '720x500/DPR2 approximates the CSS layout area of 1440x1000 at 200% desktop zoom; it is not a native browser zoom operation.',
    'Memory counters are Chromium CDP observations after garbage collection, intended as leak indicators only.',
  ],
  matrix: [],
  memory: null,
};

function save() {
  fs.writeFileSync('breakpoints.json.tmp', JSON.stringify(data, null, 2) + '\n');
  fs.renameSync('breakpoints.json.tmp', 'breakpoints.json');
}
const short = (e) => String(e?.message || e).slice(0, 350);
const issue = (result, kind, detail) => result.issues.push({ kind, detail });
const check = (result, condition, kind, detail) => {
  if (!condition) issue(result, kind, detail);
};

async function go(page, route) {
  const response = await page.goto(origin + route, { waitUntil: 'domcontentloaded' });
  if (!response?.ok()) throw new Error('Navigation failed: ' + route + ' ' + response?.status());
  await page.locator('#langBtn').waitFor({ state: 'visible' });
  await page.wait(120);
}

async function language(page, lang) {
  if (!(await page.locator('html').getAttribute('lang'))?.startsWith(lang)) await page.clickUI('#langBtn');
  await page.waitForFunction((expected) => document.documentElement.lang.startsWith(expected), lang, {
    timeout: 4000,
  });
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.wait(80);
}

// This checks the actual site navigation only. The old hidden .nav-links
// and #navToggle controls are intentionally omitted.
async function navigation(page) {
  return page.evaluate(() => {
    const box = (element) => {
      const r = element.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      };
    };
    const width = document.documentElement.clientWidth;
    const controls = [...document.querySelectorAll('body > nav .nav-logo, .mh-navright a, #langBtn')].map(
      (el) => {
        const rect = box(el);
        const hit = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
        return {
          text: el.innerText.trim(),
          rect,
          visible: rect.width > 0 && rect.height > 0 && getComputedStyle(el).visibility === 'visible',
          inBounds:
            rect.left >= -1 && rect.right <= width + 1 && rect.top >= -1 && rect.bottom <= innerHeight + 1,
          hit: Boolean(hit && (hit === el || el.contains(hit))),
        };
      },
    );
    const overlaps = [];
    for (let a = 0; a < controls.length; a++) {
      for (let b = a + 1; b < controls.length; b++) {
        const first = controls[a].rect,
          second = controls[b].rect;
        const x = Math.min(first.right, second.right) - Math.max(first.left, second.left);
        const y = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
        if (x > 2 && y > 2)
          overlaps.push([controls[a].text, controls[b].text, Math.round(x), Math.round(y)]);
      }
    }
    return {
      width,
      scrollWidth: document.documentElement.scrollWidth,
      viewportWidth: innerWidth,
      dpr: devicePixelRatio,
      controls,
      overlaps,
    };
  });
}

function checkNavigation(result, nav) {
  check(result, nav.controls.length === 6, 'navigation-controls-count', nav.controls);
  check(
    result,
    nav.controls.every((control) => control.visible && control.inBounds && control.hit),
    'navigation-unreachable',
    nav.controls,
  );
  check(result, nav.overlaps.length === 0, 'navigation-overlap', nav.overlaps);
  check(result, nav.scrollWidth <= nav.width + 2, 'horizontal-overflow', {
    width: nav.width,
    scrollWidth: nav.scrollWidth,
  });
}

async function stageGeometry(page) {
  return page.evaluate(() => {
    const root = document.querySelector('#stage[open]');
    const box = (selector) => {
      const el = root.querySelector(selector);
      const rect = el?.getBoundingClientRect();
      if (!rect) return null;
      const hit = document.elementFromPoint((rect.left + rect.right) / 2, (rect.top + rect.bottom) / 2);
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        bottom: rect.bottom,
        hit: Boolean(hit && (el === hit || el.contains(hit))),
        disabled: Boolean(el.disabled),
      };
    };
    return {
      viewport: {
        width: document.documentElement.clientWidth,
        height: innerHeight,
        scrollWidth: document.documentElement.scrollWidth,
      },
      position: root.querySelector('#stagePosition').innerText,
      card: box('.st-card[data-pos="0"]'),
      caption: box('#stageCap'),
      close: box('#stageClose'),
      previous: box('#stagePrev'),
      next: box('#stageNext'),
      controls: box('.stage-controls'),
    };
  });
}

function checkStage(result, state) {
  const { viewport, card, caption, close, previous, next, controls } = state;
  const within = (rect) =>
    rect &&
    rect.left >= -2 &&
    rect.right <= viewport.width + 2 &&
    rect.top >= -2 &&
    rect.bottom <= viewport.height + 2;
  for (const [name, rect] of Object.entries({ card, caption, controls, close, previous, next })) {
    check(result, within(rect), 'stage-outside-viewport', { name, rect, viewport });
  }
  for (const [name, rect] of Object.entries({ close, previous, next })) {
    if (!rect?.disabled) check(result, rect?.hit, 'stage-control-obscured', { name, rect });
  }
  if (card && caption && controls) {
    check(result, card.bottom <= caption.top + 2, 'stage-card-caption-overlap', { card, caption });
    check(result, caption.bottom <= controls.top + 2, 'stage-caption-controls-overlap', {
      caption,
      controls,
    });
  }
  check(result, viewport.scrollWidth <= viewport.width + 2, 'stage-horizontal-overflow', viewport);
}

async function home(page, result) {
  await go(page, '/');
  result.languages = {};
  for (const lang of ['zh', 'en']) {
    const entry = { issues: [] };
    result.languages[lang] = entry;
    try {
      await language(page, lang);
      entry.before = await navigation(page);
      checkNavigation(entry, entry.before);
      const opener = page.locator('.fd-open').first();
      await page.clickUI(opener);
      await page.locator('#stage[open]').waitFor();
      entry.firstStage = await stageGeometry(page);
      checkStage(entry, entry.firstStage);
      await page.clickUI('#stageNext');
      await page.wait(90);
      entry.nextStage = await stageGeometry(page);
      check(
        entry,
        entry.nextStage.position !== entry.firstStage.position,
        'stage-not-advanced',
        entry.nextStage.position,
      );
      checkStage(entry, entry.nextStage);
      await page.clickUI('#stageClose');
      await page.locator('#stage[open]').waitFor({ state: 'detached' });
      entry.closed = await page.evaluate(() => ({
        focused: document.activeElement?.className,
        scrollY,
        bodyOverflow: document.body.style.overflow,
        rootOverflow: getComputedStyle(document.documentElement).overflowY,
      }));
      check(
        entry,
        String(entry.closed.focused).includes('fd-open'),
        'stage-focus-not-restored',
        entry.closed,
      );
      check(
        entry,
        entry.closed.rootOverflow !== 'hidden' && entry.closed.bodyOverflow !== 'hidden',
        'stage-scroll-locked',
        entry.closed,
      );
      await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
      entry.after = await navigation(page);
      checkNavigation(entry, entry.after);
    } catch (error) {
      issue(entry, 'home-interaction', short(error));
      // Recover via a new navigation before the other language.
      await go(page, '/').catch(() => {});
    }
    result.issues.push(...entry.issues.map((item) => ({ lang, ...item })));
  }
}

async function paige(page, result) {
  await go(page, '/work/paige/');
  result.languages = {};
  for (const lang of ['zh', 'en']) {
    const entry = { issues: [] };
    result.languages[lang] = entry;
    try {
      await language(page, lang);
      entry.title = await page.locator('h1.detail-title').evaluate((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const box = el.getBoundingClientRect(),
          root = document.documentElement;
        return {
          text: el.innerText.trim(),
          left: box.left,
          right: box.right,
          top: box.top,
          bottom: box.bottom,
          textLines: [...range.getClientRects()].map((r) => ({
            left: r.left,
            right: r.right,
            top: r.top,
            bottom: r.bottom,
          })),
          width: root.clientWidth,
          scrollWidth: root.scrollWidth,
          navBottom: document.querySelector('body > nav').getBoundingClientRect().bottom,
        };
      });
      check(entry, entry.title.text === catalog.paige.title[lang], 'paige-title', entry.title.text);
      check(
        entry,
        entry.title.textLines.every((line) => line.left >= -2 && line.right <= entry.title.width + 2),
        'title-text-overflow',
        entry.title,
      );
      check(entry, entry.title.top >= entry.title.navBottom - 2, 'title-obscured-by-nav', entry.title);
      check(
        entry,
        entry.title.scrollWidth <= entry.title.width + 2,
        'paige-horizontal-overflow',
        entry.title,
      );
      const inline = page.locator('.detail-toc-inline');
      const toc = (await inline.isVisible()) ? inline : page.locator('#detailToc');
      if ((await inline.isVisible()) && !(await inline.evaluate((el) => el.open)))
        await page.clickUI(inline.locator('summary'));
      const last = toc.locator('a[data-target]').last();
      const target = await last.getAttribute('data-target');
      await page.clickUI(last);
      await page.wait(140);
      entry.chapter = await page.evaluate((id) => {
        const heading = document.getElementById(id);
        const box = heading?.getBoundingClientRect();
        const navBottom = document.querySelector('body > nav').getBoundingClientRect().bottom;
        return {
          id,
          hash: decodeURIComponent(location.hash.slice(1)),
          position: box && { top: box.top, bottom: box.bottom },
          focus: document.activeElement?.id,
          navBottom,
          viewportHeight: innerHeight,
        };
      }, target);
      check(
        entry,
        [target, target?.replace(/-en-(\d+)$/, '-$1')].includes(entry.chapter.hash),
        'chapter-hash',
        entry.chapter,
      );
      check(
        entry,
        entry.chapter.position &&
          entry.chapter.position.top >= entry.chapter.navBottom - 2 &&
          entry.chapter.position.top < entry.chapter.viewportHeight,
        'chapter-obscured',
        entry.chapter,
      );
      await page.evaluate(() =>
        scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' }),
      );
      await page.wait(120);
      entry.bottom = await page.evaluate(() => {
        const footer = document.querySelector('footer');
        const rect = footer?.getBoundingClientRect();
        const root = document.documentElement;
        return {
          top: rect?.top,
          bottom: rect?.bottom,
          scrollY,
          innerHeight,
          height: root.scrollHeight,
          scrollWidth: root.scrollWidth,
          clientWidth: root.clientWidth,
        };
      });
      check(
        entry,
        entry.bottom.scrollY + entry.bottom.innerHeight >= entry.bottom.height - 3 &&
          entry.bottom.bottom <= entry.bottom.innerHeight + 3,
        'footer-unreachable',
        entry.bottom,
      );
      check(
        entry,
        entry.bottom.scrollWidth <= entry.bottom.clientWidth + 2,
        'paige-bottom-overflow',
        entry.bottom,
      );
    } catch (error) {
      issue(entry, 'paige-interaction', short(error));
      await go(page, '/work/paige/').catch(() => {});
    }
    result.issues.push(...entry.issues.map((item) => ({ lang, ...item })));
  }
}

async function controlGeometry(page, selectors) {
  return page.evaluate((selectors) => {
    const width = document.documentElement.clientWidth;
    return selectors.map((selector) => {
      const el = document.querySelector(selector);
      const r = el?.getBoundingClientRect();
      if (!r) return { selector, visible: false };
      const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
      return {
        selector,
        rect: { top: r.top, bottom: r.bottom, left: r.left, right: r.right },
        visible:
          r.width > 0 &&
          r.height > 0 &&
          getComputedStyle(el).visibility === 'visible' &&
          +getComputedStyle(el).opacity > 0,
        inBounds: r.left >= -2 && r.right <= width + 2 && r.top >= -2 && r.bottom <= innerHeight + 2,
        hit: hit === el || !!(hit && el.contains(hit)),
      };
    });
  }, selectors);
}

async function human(page, result) {
  await go(page, '/human/');
  await language(page, 'zh');
  await page.clickUI('#campMap');
  await page.locator('#roomPop.open').waitFor();
  const photos = page.locator('#roomPopStack .room-card[data-full]');
  result.photoCount = await photos.count();
  check(result, result.photoCount > 0, 'map-no-photos', result.photoCount);
  result.popupControls = await controlGeometry(page, ['#roomPopClose']);
  check(
    result,
    result.popupControls.every((control) => control.visible && control.inBounds && control.hit),
    'map-close-obscured',
    result.popupControls,
  );
  await page.clickUI(photos.first());
  await page.locator('#roomLightbox.open').waitFor();
  const image = page.locator('#roomLightbox img');
  result.picture = await image.evaluate(async (img) => {
    await Promise.race([img.decode().catch(() => {}), new Promise((resolve) => setTimeout(resolve, 2000))]);
    const rect = img.getBoundingClientRect();
    return {
      src: img.getAttribute('src'),
      width: img.naturalWidth,
      complete: img.complete,
      rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
    };
  });
  check(result, result.picture.width > 0, 'map-photo-not-loaded', result.picture);
  check(
    result,
    result.picture.src === (await photos.first().getAttribute('data-full')),
    'wrong-map-photo',
    result.picture,
  );
  result.lightboxControls = await controlGeometry(page, ['#roomLightboxClose']);
  check(
    result,
    result.lightboxControls.every((control) => control.visible && control.inBounds && control.hit),
    'lightbox-close-obscured',
    result.lightboxControls,
  );
  await page.clickUI('#roomLightboxClose');
  await page.locator('#roomLightbox.open').waitFor({ state: 'detached' });
  result.focusAfterLightbox = await page.evaluate(() => document.activeElement?.className);
  check(
    result,
    String(result.focusAfterLightbox).includes('room-card'),
    'lightbox-focus',
    result.focusAfterLightbox,
  );
  await page.clickUI('#roomPopClose');
  await page.locator('#roomPop.open').waitFor({ state: 'detached' });
  result.closed = await page.evaluate(() => ({
    focus: document.activeElement?.id,
    rootOverflow: getComputedStyle(document.documentElement).overflowY,
    scrollWidth: document.documentElement.scrollWidth,
    width: document.documentElement.clientWidth,
  }));
  check(result, result.closed.focus === 'campMap', 'map-focus', result.closed);
  check(result, result.closed.rootOverflow !== 'hidden', 'map-scroll-locked', result.closed);
  check(
    result,
    result.closed.scrollWidth <= result.closed.width + 2,
    'human-horizontal-overflow',
    result.closed,
  );
}

async function localContext(page, record) {
  record.external = [];
  await page.context().route('**/*', (intercepted) => {
    const url = new URL(intercepted.request().url());
    if (/^https?:$/.test(url.protocol) && url.origin !== origin) {
      record.external.push(intercepted.request().url().slice(0, 350));
      return intercepted.abort('blockedbyclient');
    }
    return intercepted.continue();
  });
}

async function testViewport(b, engine, size) {
  const rec = { engine, ...size, results: {} };
  const page = await make(b, size.width, size.height, size.touch, {
    reducedMotion: 'reduce',
    deviceScaleFactor: size.dpr,
    serviceWorkers: 'block',
  });
  const consoleErrors = [];
  page.on('console', (message) => {
    if (message.type() === 'error') consoleErrors.push(message.text().slice(0, 250));
  });
  await localContext(page, rec);
  try {
    for (const [name, test] of Object.entries({ home, paige, human })) {
      const entry = { issues: [] };
      rec.results[name] = entry;
      const startErrors = page.err.length;
      const startConsole = consoleErrors.length;
      try {
        await test(page, entry);
      } catch (error) {
        issue(entry, 'interaction-exception', short(error));
      }
      entry.pageErrors = page.err.slice(startErrors);
      entry.consoleErrors = consoleErrors.slice(startConsole);
      if (entry.pageErrors.length || entry.consoleErrors.length)
        issue(entry, 'browser-errors', { errors: entry.pageErrors, console: entry.consoleErrors });
      entry.ok = entry.issues.length === 0;
    }
    rec.ok = Object.values(rec.results).every((entry) => entry.ok) && !rec.external.length;
  } finally {
    await page.context().close();
  }
  return rec;
}

async function memoryProbe(b) {
  const result = { cycles: 25, samples: [], warnings: [] };
  const page = await make(b, 1440, 1000, false, { reducedMotion: 'reduce', serviceWorkers: 'block' });
  await localContext(page, result);
  try {
    const cdp = await page.context().newCDPSession(page);
    await go(page, '/');
    const opener = page.locator('.fd-open').first();
    const cycle = async () => {
      await page.clickUI(opener);
      await page.locator('#stage[open]').waitFor();
      await page.clickUI('#stageClose');
      await page.locator('#stage[open]').waitFor({ state: 'detached' });
    };
    await cycle(); // establish warmed state
    const sample = async (cycles) => {
      await page.wait(70);
      await cdp.send('HeapProfiler.collectGarbage');
      const dom = await cdp.send('Memory.getDOMCounters');
      const heap = await cdp.send('Runtime.getHeapUsage').catch(() => null);
      result.samples.push({
        cycles,
        ...dom,
        heapUsed: heap?.usedSize ?? null,
        documentElements: await page.locator('*').count(),
      });
    };
    await sample(0);
    for (let i = 1; i <= result.cycles; i++) {
      await cycle();
      if (i % 5 === 0) await sample(i);
    }
    const first = result.samples[0],
      end = result.samples.at(-1);
    result.growth = {
      nodes: end.nodes - first.nodes,
      jsEventListeners: end.jsEventListeners - first.jsEventListeners,
      documents: end.documents - first.documents,
      documentElements: end.documentElements - first.documentElements,
      heapUsed: first.heapUsed !== null && end.heapUsed !== null ? end.heapUsed - first.heapUsed : null,
    };
    for (const [key, threshold] of Object.entries({
      nodes: Math.max(100, first.nodes * 0.2),
      jsEventListeners: Math.max(20, first.jsEventListeners * 0.2),
      documents: 1,
      documentElements: 30,
    })) {
      if (result.growth[key] > threshold)
        result.warnings.push({ kind: 'counter-growth', key, delta: result.growth[key], threshold });
    }
    result.pageErrors = page.err.slice();
  } catch (error) {
    result.error = short(error);
  } finally {
    await page.context().close();
  }
  return result;
}

(async () => {
  for (const engine of wantedEngines) {
    const b = await browser(engine);
    try {
      for (const size of sizes) {
        const row = await testViewport(b, engine, size);
        data.matrix.push(row);
        save();
        const failed = Object.entries(row.results)
          .filter(([, result]) => !result.ok)
          .map(([name]) => name);
        console.log(
          engine,
          size.width + 'x' + size.height,
          size.label,
          row.ok ? 'OK' : 'ISSUES ' + failed.join(','),
        );
      }
      if (engine === 'chrome' && process.env.SKIP_MEMORY !== '1') {
        data.memory = await memoryProbe(b);
        save();
        console.log(
          'memory',
          JSON.stringify(data.memory.growth || data.memory.error),
          'warnings',
          data.memory.warnings.length,
        );
      }
    } finally {
      await b.close();
    }
  }
  data.finished = new Date().toISOString();
  data.summary = {
    configurations: data.matrix.length,
    passed: data.matrix.filter((row) => row.ok).length,
    failures: data.matrix
      .filter((row) => !row.ok)
      .map((row) => ({ engine: row.engine, width: row.width, height: row.height, label: row.label })),
  };
  save();
  console.log('breakpoints.json', data.summary.passed + '/' + data.summary.configurations);
  if (data.summary.failures.length) process.exitCode = 1;
})().catch((error) => {
  data.fatal = short(error);
  save();
  console.error(data.fatal);
  process.exitCode = 1;
});
