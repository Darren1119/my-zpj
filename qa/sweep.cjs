'use strict';

const path = require('node:path');
const { fs, browser, make } = require('./utils.cjs');
const { catalog, origin } = require('./urls.cjs');

const engine = process.argv[2] || 'chrome';
const width = Number(process.argv[3] || 1440);
const height = Number(process.argv[4] || 1000);
const touch = process.env.TOUCH === undefined ? width < 1100 : process.env.TOUCH === '1';
const dest =
  process.env.DEST || ['sweep', engine, width + 'x' + height, touch ? 'touch' : 'pointer'].join('-');
if (
  !['chrome', 'webkit', 'firefox'].includes(engine) ||
  ![width, height].every((n) => Number.isSafeInteger(n) && n > 0)
) {
  throw new Error('Usage: node sweep.cjs [chrome|webkit|firefox] [width] [height]');
}
if (!/^[\w.-]+$/.test(dest) || dest === '.' || dest === '..')
  throw new Error('DEST must be a plain filename prefix');

const routes = [
  { id: 'home', url: '/', title: { zh: '谢松伦', en: 'Xie Songlun' } },
  { id: 'archive', url: '/archive/', title: { zh: 'Archive', en: 'Archive' } },
  { id: 'signal', url: '/signal/', title: { zh: 'Signal', en: 'Signal' } },
  { id: 'human', url: '/human/', title: { zh: 'Human', en: 'Human' } },
  ...Object.entries(catalog).map(([id, item]) => {
    if (id !== 'colophon' && !['writing', 'work'].includes(item.group))
      throw new Error('Missing catalog group: ' + id);
    return {
      id,
      url: id === 'colophon' ? '/colophon/' : '/' + item.group + '/' + id + '/',
      title: item.title,
      detail: true,
    };
  }),
];
const filtered = routes.filter((route) => !process.env.CASE || route.id.includes(process.env.CASE));
const shotDir = path.join('shots', dest);
fs.mkdirSync(shotDir, { recursive: true });

const records = [];
const metadata = {
  origin,
  engine,
  width,
  height,
  touch,
  startedAt: new Date().toISOString(),
  routes: filtered.map((r) => r.url),
};
const brief = (s, n = 350) => String(s ?? '').slice(0, n);
const normalize = (s) =>
  String(s || '')
    .replace(/\s+/g, ' ')
    .trim()
    .normalize('NFC');
const unique = (array) => [...new Set(array)];

function issue(rec, kind, detail) {
  rec.errors.push({ kind, detail });
}

function save() {
  const filename = dest + '.json';
  const temp = filename + '.tmp';
  fs.writeFileSync(
    temp,
    JSON.stringify(
      {
        metadata,
        pages: records,
        summary: {
          pages: records.length,
          languages: records.flatMap((r) => r.languages).length,
          errors: records.flatMap((r) => r.languages).reduce((sum, r) => sum + r.errors.length, 0),
          pageErrors: records.reduce((sum, r) => sum + r.errors.length, 0),
        },
      },
      null,
      2,
    ) + '\n',
  );
  fs.renameSync(temp, filename);
}

async function readScreen(page, resetImageTracking = false) {
  return page.evaluate((reset) => {
    const box = (el) => {
      const r = el.getBoundingClientRect();
      return {
        top: Math.round(r.top),
        left: Math.round(r.left),
        right: Math.round(r.right),
        bottom: Math.round(r.bottom),
        width: Math.round(r.width),
        height: Math.round(r.height),
      };
    };
    function shown(el) {
      for (let node = el; node instanceof Element; node = node.parentElement) {
        const css = getComputedStyle(node);
        if (css.display === 'none' || css.visibility === 'hidden' || +css.opacity === 0) return false;
      }
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    function onscreen(el) {
      if (!shown(el)) return false;
      const r = el.getBoundingClientRect();
      if (r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || r.top >= innerHeight) return false;
      for (let node = el.parentElement; node && node !== document.body; node = node.parentElement) {
        const css = getComputedStyle(node);
        const clip = node.getBoundingClientRect();
        if (
          /(hidden|clip|scroll|auto)/.test(css.overflowX) &&
          (r.right <= clip.left || r.left >= clip.right)
        )
          return false;
        if (
          /(hidden|clip|scroll|auto)/.test(css.overflowY) &&
          (r.bottom <= clip.top || r.top >= clip.bottom)
        )
          return false;
      }
      return true;
    }

    if (reset || !window.__sweepImages) window.__sweepImages = new Set();
    for (const img of document.images) {
      if ((img.currentSrc || img.getAttribute('src') || img.getAttribute('srcset')) && onscreen(img)) {
        window.__sweepImages.add(img);
      }
    }

    const root = document.documentElement;
    const nav = document.querySelector('#langBtn')?.closest('nav');
    const heading = [
      ...document.querySelectorAll(
        'main h1, main .page-heading, .page.active h1, .page.active .page-heading',
      ),
    ].find(shown);
    const controls = nav
      ? [...nav.querySelectorAll('a,button')].filter(shown).map((el) => {
          const bounds = box(el);
          const x = (bounds.left + bounds.right) / 2;
          const y = (bounds.top + bounds.bottom) / 2;
          const hit = document.elementFromPoint(x, y);
          return {
            name: (el.innerText || el.getAttribute('aria-label') || el.id || '').trim(),
            box: bounds,
            reachable: Boolean(hit && (hit === el || el.contains(hit))),
          };
        })
      : [];

    return {
      url: location.href,
      htmlLang: root.lang,
      title: document.title,
      heading: heading
        ? { text: heading.textContent.trim(), rendered: heading.innerText.trim(), box: box(heading) }
        : null,
      nav: nav ? { box: box(nav), controls } : null,
      scroll: {
        y: scrollY,
        height: root.scrollHeight,
        viewportHeight: innerHeight,
        width: root.clientWidth,
        scrollWidth: root.scrollWidth,
        bodyScrollWidth: document.body.scrollWidth,
      },
      imagesSeen: window.__sweepImages.size,
    };
  }, resetImageTracking);
}

async function scrollPage(page, rec) {
  const first = await readScreen(page, true);
  const step = Math.max(180, Math.floor(first.scroll.viewportHeight * 0.8));
  let screen = first;
  let segments = 0;
  let maxOverflowPx = Math.max(0, first.scroll.scrollWidth - first.scroll.width);
  while (screen.scroll.y + screen.scroll.viewportHeight < screen.scroll.height - 2 && segments < 400) {
    const oldY = screen.scroll.y;
    await page.evaluate((y) => {
      window.scrollTo({ top: y, behavior: 'instant' });
    }, oldY + step);
    await page.wait(45);
    screen = await readScreen(page);
    segments++;
    maxOverflowPx = Math.max(maxOverflowPx, screen.scroll.scrollWidth - screen.scroll.width);
    if (screen.scroll.y <= oldY + 1) break;
  }
  await page.wait(220);
  screen = await readScreen(page);
  maxOverflowPx = Math.max(maxOverflowPx, screen.scroll.scrollWidth - screen.scroll.width);
  const images = await page.evaluate(() => {
    const list = [...(window.__sweepImages || [])].filter((img) => img.isConnected);
    function info(img) {
      return {
        src: (img.currentSrc || img.getAttribute('src') || '').slice(0, 400),
        alt: img.alt,
        loading: img.loading,
      };
    }
    return {
      encountered: list.length,
      broken: list.filter((img) => img.complete && img.naturalWidth === 0 && img.currentSrc).map(info),
      pending: list.filter((img) => !img.complete).map(info),
    };
  });
  rec.scroll = {
    segments,
    height: screen.scroll.height,
    lastY: screen.scroll.y,
    reachedBottom: screen.scroll.y + screen.scroll.viewportHeight >= screen.scroll.height - 3,
    maxOverflowPx,
  };
  rec.images = images;
  if (maxOverflowPx > 2)
    issue(rec, 'horizontal-overflow', {
      px: maxOverflowPx,
      bodyScrollWidth: screen.scroll.bodyScrollWidth,
    });
  if (images.broken.length) issue(rec, 'broken-visible-images', images.broken);
  if (images.pending.length) rec.warnings.push({ kind: 'image-pending', detail: images.pending });
  if (!rec.scroll.reachedBottom) rec.warnings.push({ kind: 'scroll-incomplete', detail: rec.scroll });
}

function checkNav(rec, screen) {
  if (!screen.nav) {
    issue(rec, 'navigation-missing', 'Language button has no containing nav');
    return;
  }
  const { controls, box } = screen.nav;
  const obscured = controls.filter(
    (control) =>
      !control.reachable || control.box.left < -2 || control.box.right > screen.scroll.width + 2,
  );
  if (obscured.length) issue(rec, 'navigation-controls-obscured', obscured);
  if (screen.heading && screen.heading.box.top < box.bottom - 2 && screen.heading.box.bottom > box.top) {
    issue(rec, 'heading-under-navigation', { heading: screen.heading, nav: box });
  }
}

async function lastChapter(page, rec) {
  const headings = await page.locator('#detail-content h2[id]').all();
  if (!headings.length) {
    rec.chapter = { status: 'none' };
    return;
  }
  const last = headings[headings.length - 1];
  const heading = await last.evaluate((el) => ({ id: el.id, text: el.innerText.trim() }));
  const escaped = await page.evaluate((id) => CSS.escape(id), heading.id);
  const selectors = [
    '#detailToc a[data-target="' + escaped + '"]',
    '.detail-toc-inline a[data-target="' + escaped + '"]',
    '#detail-content a[href="#' + escaped + '"]',
  ];
  const canonical = heading.id.replace(/-en-(\d+)$/, '-$1');
  let clicked = false;
  for (const selector of selectors) {
    const links = page.locator(selector);
    for (const link of await links.all()) {
      const details = await link.evaluate((a) => a.closest('details')?.open ?? null);
      if (details === false) {
        const summary = link.locator('xpath=ancestor::details[1]/summary');
        if (await summary.isVisible()) await summary.click();
      }
      if (await link.isVisible()) {
        await link[touch ? 'tap' : 'click']();
        clicked = true;
        break;
      }
    }
    if (clicked) break;
  }

  if (!clicked)
    await page.evaluate((id) => {
      if (location.hash === '#' + id)
        history.replaceState(history.state, '', location.pathname + location.search);
      location.hash = id;
    }, canonical);
  await page.wait(250);
  const position = await last.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const nav = document.querySelector('#langBtn')?.closest('nav')?.getBoundingClientRect();
    return {
      top: r.top,
      bottom: r.bottom,
      navBottom: nav?.bottom ?? 0,
      viewportHeight: innerHeight,
      scrollY,
      hash: decodeURIComponent(location.hash.slice(1)),
      focused: document.activeElement === el,
    };
  });
  rec.chapter = {
    status: 'checked',
    count: headings.length,
    heading,
    action: clicked ? 'toc' : 'hash',
    position,
  };
  if (![heading.id, canonical].includes(position.hash)) issue(rec, 'chapter-url', rec.chapter);
  if (position.top < position.navBottom - 3 || position.top >= position.viewportHeight - 3)
    issue(rec, 'chapter-obscured', rec.chapter);
}

async function mediaState(page) {
  return page.evaluate(() => ({
    videos: [...document.querySelectorAll('video')].map((v) => ({
      src: v.currentSrc || v.getAttribute('src') || '',
      deferred: v.dataset.src || '',
      preload: v.preload,
      autoplay: v.autoplay,
      loop: v.loop,
      paused: v.paused,
      readyState: v.readyState,
      error: v.error ? { code: v.error.code, message: v.error.message } : null,
    })),
    iframes: [...document.querySelectorAll('iframe')].map((f) => ({
      src: f.getAttribute('src'),
      deferred: f.dataset.src || '',
      loading: f.loading,
    })),
  }));
}

function collectEvents(page, getCurrent) {
  const record = (key, value) => getCurrent()?.[key].push(value);
  page.on('console', (message) => {
    if (message.type() === 'error') record('consoleErrors', brief(message.text()));
    if (message.type() === 'warning') record('consoleWarnings', brief(message.text()));
  });
  page.on('pageerror', (error) => record('pageErrors', brief(error.message)));
  page.on('request', (request) => {
    const url = request.url();
    if (/^https?:/.test(url) && new URL(url).origin !== origin)
      record('externalRequests', { url: brief(url), type: request.resourceType() });
    if (
      request.resourceType() === 'media' ||
      /\.(mp4|webm|mov|m4v|mp3|ogg|wav|m3u8)([?#]|$)/i.test(url)
    ) {
      record('mediaRequests', { url: brief(url), type: request.resourceType() });
    }
    if (request.isNavigationRequest()) {
      try {
        if (request.frame().parentFrame()) record('iframeRequests', brief(url));
      } catch {}
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400)
      record('httpErrors', { status: response.status(), url: brief(response.url()) });
  });
  page.on('requestfailed', (request) => {
    const error = request.failure()?.errorText || '';
    record('failedRequests', {
      url: brief(request.url()),
      type: request.resourceType(),
      error,
      canceled: /ABORTED|CANCELLED|CANCELED|NS_BINDING_ABORTED|NS_ERROR_PARSED_DATA_CACHED/i.test(error),
    });
  });
}

function newLanguage(lang) {
  return {
    lang,
    errors: [],
    warnings: [],
    consoleErrors: [],
    consoleWarnings: [],
    pageErrors: [],
    externalRequests: [],
    failedRequests: [],
    httpErrors: [],
    mediaRequests: [],
    iframeRequests: [],
  };
}

function reportEvents(rec) {
  rec.consoleErrors = unique(rec.consoleErrors);
  rec.consoleWarnings = unique(rec.consoleWarnings);
  rec.pageErrors = unique(rec.pageErrors);
  if (rec.consoleErrors.length) issue(rec, 'console-errors', rec.consoleErrors);
  if (rec.pageErrors.length) issue(rec, 'page-errors', rec.pageErrors);
  if (rec.externalRequests.length) issue(rec, 'external-requests', rec.externalRequests);
  if (rec.httpErrors.length) issue(rec, 'http-errors', rec.httpErrors);
  const failures = rec.failedRequests.filter((request) => !request.canceled);
  if (failures.length) issue(rec, 'request-failures', failures);
}

function checkDeferredMedia(rec, state) {
  const requested = new Set(rec.mediaRequests.map((request) => request.url));
  for (const video of state.videos.filter((v) => v.deferred && !v.autoplay)) {
    const deferred = new URL(video.deferred, origin).href;
    if (video.src || requested.has(deferred)) issue(rec, 'video-loaded-before-play', video);
  }
  for (const frame of state.iframes.filter((f) => f.deferred)) {
    if (frame.src && new URL(frame.src, origin).href === new URL(frame.deferred, origin).href) {
      issue(rec, 'iframe-loaded-before-activation', frame);
    }
  }
  for (const video of state.videos.filter((v) => v.error)) issue(rec, 'video-error', video);
}

async function exerciseMedia(page, rec) {
  const trigger = page.locator('[data-video-play]:visible').first();
  if (!(await trigger.count())) return;
  await trigger.scrollIntoViewIfNeeded();
  const before = rec.mediaRequests.length;
  await trigger[touch ? 'tap' : 'click']();
  const video = page.locator('video[data-src]').first();
  try {
    await video.waitFor({ state: 'attached' });
    await page.waitForFunction(
      () => {
        const video = document.querySelector('video[data-src]');
        return video && (video.currentTime > 0 || video.error);
      },
      undefined,
      { timeout: 3500 },
    );
  } catch {}
  const state = await video.evaluate((v) => ({
    src: v.currentSrc || v.getAttribute('src'),
    time: v.currentTime,
    readyState: v.readyState,
    paused: v.paused,
    error: v.error ? { code: v.error.code, message: v.error.message } : null,
  }));
  rec.media.activated = { ...state, newRequests: rec.mediaRequests.length - before };
  if (!state.src || state.error) issue(rec, 'on-demand-video-failed', rec.media.activated);
  else if (!state.time)
    rec.warnings.push({ kind: 'video-play-not-confirmed', detail: rec.media.activated });
  await video.evaluate((v) => v.pause());
}

async function checkTableWords(page, rec) {
  // A narrow cell can split a word even when the whole page fits the viewport.
  const split = await page.locator('.team-ai-table tbody :is(th, td)').evaluateAll((cells) => {
    const words = [];
    const range = document.createRange();
    for (const cell of cells) {
      const walker = document.createTreeWalker(cell, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const text = walker.currentNode;
        for (const match of text.data.matchAll(/[a-z]{4,}/gi)) {
          range.setStart(text, match.index);
          range.setEnd(text, match.index + match[0].length);
          const lines = [...range.getClientRects()].map((rect) => Math.round(rect.top));
          if (new Set(lines).size > 1) words.push(match[0]);
        }
      }
    }
    return words;
  });
  if (split.length) issue(rec, 'broken-table-words', split);
}

async function inspectLanguage(page, route, rec) {
  await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
  await page.wait(180);
  const screen = await readScreen(page, true);
  rec.url = screen.url;
  rec.firstScreen = screen;
  if (!screen.htmlLang.toLowerCase().startsWith(rec.lang)) issue(rec, 'language', screen.htmlLang);
  if (new URL(screen.url).pathname !== route.url) issue(rec, 'route', screen.url);
  const expected = normalize(route.title[rec.lang]);
  if (normalize(screen.heading?.text) !== expected)
    issue(rec, 'heading', { expected, actual: screen.heading?.text });
  if (!normalize(screen.title).includes(expected))
    issue(rec, 'document-title', { expected, actual: screen.title });
  checkNav(rec, screen);
  rec.media = {
    firstScreen: await mediaState(page),
    requestsBeforeScroll: rec.mediaRequests.slice(),
    iframeRequestsBeforeScroll: rec.iframeRequests.slice(),
  };
  const imageFile = path.join(shotDir, route.id + '-' + rec.lang + '.png');
  try {
    await page.screenshot({ path: imageFile, scale: 'css', timeout: 6000 });
    rec.screenshot = imageFile;
  } catch (error) {
    issue(rec, 'screenshot', brief(error.message));
  }
  await scrollPage(page, rec);
  if (route.id === 'signal-ai-team' && rec.lang === 'en') await checkTableWords(page, rec);
  if (route.detail) await lastChapter(page, rec);
  rec.media.beforeActivation = await mediaState(page);
  rec.media.requestsBeforeActivation = rec.mediaRequests.slice();
  rec.media.iframeRequestsBeforeActivation = rec.iframeRequests.slice();
  checkDeferredMedia(rec, rec.media.beforeActivation);
  if (route.id === 'island' && rec.media.beforeActivation.iframes.length)
    issue(rec, 'island-story-iframe', rec.media.beforeActivation.iframes);
  await exerciseMedia(page, rec);
}

async function visit(b, route) {
  const record = { id: route.id, route: route.url, errors: [], languages: [] };
  const p = await make(b, width, height, touch, { reducedMotion: 'reduce', serviceWorkers: 'block' });
  let current = newLanguage('zh');
  record.languages.push(current);
  collectEvents(p, () => current);
  try {
    await p.context().route('**/*', (route) => {
      const url = new URL(route.request().url());
      return /^https?:$/.test(url.protocol) && url.origin !== origin
        ? route.abort('blockedbyclient')
        : route.continue();
    });
    await p.goto(origin + route.url, { waitUntil: 'domcontentloaded' });
    await p.locator('#langBtn').waitFor({ state: 'visible' });
    await p.wait(100);
    if (
      !String(await p.locator('html').getAttribute('lang'))
        .toLowerCase()
        .startsWith('zh')
    ) {
      issue(current, 'default-language', await p.locator('html').getAttribute('lang'));
      await p.clickUI('#langBtn');
    }
    try {
      await inspectLanguage(p, route, current);
    } catch (error) {
      issue(current, 'inspection-exception', brief(error.message));
    }
    reportEvents(current);

    await p.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    current = newLanguage('en');
    record.languages.push(current);
    try {
      await p.clickUI('#langBtn');
      await p.waitForFunction(() => document.documentElement.lang === 'en');
      await inspectLanguage(p, route, current);
    } catch (error) {
      issue(current, 'inspection-exception', brief(error.message));
    }
    reportEvents(current);
  } catch (error) {
    record.errors.push({ kind: 'visit-exception', detail: brief(error.message) });
    reportEvents(current);
  } finally {
    if (!current.url) current.url = p.url();
    current = null;
    await p.context().close();
  }
  return record;
}

async function main() {
  const b = await browser(engine);
  try {
    for (const route of filtered) {
      const record = await visit(b, route);
      records.push(record);
      save();
      const errors =
        record.errors.length + record.languages.reduce((sum, rec) => sum + rec.errors.length, 0);
      console.log(route.url, errors ? errors + ' issue(s)' : 'OK');
    }
  } finally {
    await b.close();
  }
  const failures = records.filter((r) => r.errors.length || r.languages.some((l) => l.errors.length));
  console.log(dest + '.json', records.length + ' pages, ' + failures.length + ' pages with issues');
  if (failures.length) process.exitCode = 1;
}

main().catch((error) => {
  console.error(brief(error.stack, 1000));
  process.exitCode = 1;
});
