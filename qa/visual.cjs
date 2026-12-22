'use strict';

// Local before/after screenshots. Uses the sharp package installed with the main
// Next application; this tool is deliberately independent of functional QA.
const path = require('node:path');
const { fs, browser, make } = require('./utils.cjs');
const { all, origin, localOrigin } = require('./urls.cjs');
let sharp;
try {
  sharp = require('sharp');
} catch {
  throw new Error('visual.cjs requires sharp from the installed Next application');
}

const reference = localOrigin('VISUAL_BASELINE', 48726);
const dimensions = [
  { width: 390, height: 844, touch: true },
  { width: 1440, height: 1000, touch: false },
].filter((size) => !process.argv[2] || String(size.width) === process.argv[2]);
if (!dimensions.length || process.argv.length > 3) throw new Error('Usage: node visual.cjs [390|1440]');
const tolerance = Number(process.env.PIXEL_THRESHOLD ?? 12);
if (!Number.isInteger(tolerance) || tolerance < 0 || tolerance > 255)
  throw new Error('PIXEL_THRESHOLD must be an integer 0–255');
const maxDiff = process.env.MAX_DIFF_PERCENT === undefined ? null : Number(process.env.MAX_DIFF_PERCENT);
if (maxDiff !== null && (!Number.isFinite(maxDiff) || maxDiff < 0 || maxDiff > 100))
  throw new Error('MAX_DIFF_PERCENT must be 0–100');
const routes = Object.entries(all).filter(
  ([id]) => !process.env.CASE || process.env.CASE.split(',').includes(id),
);
if (!routes.length) throw new Error('CASE matched no pages');
const languages = ['zh', 'en'];
const fixedTime = new Date('2026-12-17T04:00:00.000Z');

const dir = path.join(__dirname, 'visual-results');
fs.mkdirSync(dir, { recursive: true });
const runDir = fs.mkdtempSync(path.join(dir, 'run-'));
const rows = [];
const metadata = {
  reference,
  origin,
  tolerance,
  maxDiff,
  fixedTime: fixedTime.toISOString(),
  dimensions,
  routes,
  languages,
  start: new Date().toISOString(),
  pixelMethod: 'Maximum RGB-channel difference per pixel. Exact and thresholded counts are both reported.',
  captureMethod:
    'First viewport and matching middle content anchor or proportional midpoint; reduced motion, fixed wall clock and completed visible images.',
};

function save() {
  const pairs = rows.filter((row) => row.comparison);
  const summary = {
    captured: pairs.length,
    failed: rows.filter((row) => row.error).length,
    exactMatches: pairs.filter((row) => !row.comparison.exactChanged).length,
    thresholdMatches: pairs.filter((row) => !row.comparison.changed).length,
    changedPixels: pairs.reduce((sum, row) => sum + row.comparison.changed, 0),
    totalPixels: pairs.reduce((sum, row) => sum + row.comparison.total, 0),
  };
  const filename = path.join(runDir, 'results.json');
  fs.writeFileSync(filename + '.tmp', JSON.stringify({ metadata, summary, rows }, null, 2) + '\n');
  fs.renameSync(filename + '.tmp', filename);
}

async function comparePixels(oldPng, newPng, diffPath) {
  const decode = (png) =>
    sharp(png).toColourspace('srgb').removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const [before, after] = await Promise.all([decode(oldPng), decode(newPng)]);
  const { width, height, channels } = before.info;
  if (
    width !== after.info.width ||
    height !== after.info.height ||
    channels !== 3 ||
    after.info.channels !== 3
  ) {
    throw new Error('Image shape mismatch: ' + JSON.stringify([before.info, after.info]));
  }
  const total = width * height;
  let exactChanged = 0,
    changed = 0,
    sum = 0;
  let minX = width,
    minY = height,
    maxX = -1,
    maxY = -1;
  const diff = Buffer.alloc(total * 3);
  for (let i = 0; i < total; i++) {
    const offset = i * 3;
    const r = Math.abs(before.data[offset] - after.data[offset]);
    const g = Math.abs(before.data[offset + 1] - after.data[offset + 1]);
    const b = Math.abs(before.data[offset + 2] - after.data[offset + 2]);
    const distance = Math.max(r, g, b);
    sum += r + g + b;
    if (distance > 0) exactChanged++;
    if (distance > tolerance) {
      changed++;
      const x = i % width,
        y = Math.floor(i / width);
      minX = Math.min(x, minX);
      minY = Math.min(y, minY);
      maxX = Math.max(x, maxX);
      maxY = Math.max(y, maxY);
      diff[offset] = 235;
      diff[offset + 1] = 25;
      diff[offset + 2] = 65;
    } else {
      const gray = Math.round(
        210 + (before.data[offset] + before.data[offset + 1] + before.data[offset + 2]) / 18,
      );
      diff[offset] = gray;
      diff[offset + 1] = gray;
      diff[offset + 2] = gray;
    }
  }
  if (changed)
    await sharp(diff, { raw: { width, height, channels: 3 } })
      .png()
      .toFile(diffPath);
  return {
    width,
    height,
    total,
    exactChanged,
    exactPercent: (exactChanged * 100) / total,
    changed,
    percent: (changed * 100) / total,
    meanAbsoluteChannelDifference: sum / (total * 3),
    bounds: changed ? { left: minX, top: minY, right: maxX, bottom: maxY } : null,
  };
}

async function prepare(page, allowedOrigin) {
  await page.clock.setFixedTime(fixedTime);
  await page.addInitScript(() => {
    if (window === window.top) {
      try {
        localStorage.setItem('xsl-lang', 'zh');
      } catch {}
    }
  });
  await page.context().route('**/*', (intercepted) => {
    const target = new URL(intercepted.request().url());
    return /^https?:$/.test(target.protocol) && target.origin !== allowedOrigin
      ? intercepted.abort('blockedbyclient')
      : intercepted.continue();
  });
}

async function open(page, url) {
  page.err.length = 0;
  const response = await page.goto(url, { waitUntil: 'domcontentloaded' });
  if (!response?.ok()) throw new Error('Navigation failed: ' + url + ' ' + response?.status());
  await page.locator('#langBtn').waitFor({ state: 'visible' });
  await page.addStyleTag({
    content:
      'html{scroll-behavior:auto!important} *,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}',
  });
  await page.wait(150);
}

async function setLanguage(page, lang) {
  const actual = await page.locator('html').getAttribute('lang');
  if (!actual?.startsWith(lang)) await page.clickUI('#langBtn');
  await page.waitForFunction((expected) => document.documentElement.lang.startsWith(expected), lang);
  await page.evaluate(() => {
    document.activeElement?.blur();
    scrollTo({ top: 0, behavior: 'instant' });
  });
  await page.mouse.move(1, 1);
  await page.wait(100);
}

// Pick a stable content landmark near the middle, even on long case studies.
// Match the same original image path or heading ID in the new page.
function findLandmark() {
  const root = document.documentElement;
  const maxScroll = Math.max(0, root.scrollHeight - innerHeight);
  if (maxScroll < innerHeight * 0.25) return null;
  const fraction = 0.5;
  const target = maxScroll * fraction + innerHeight / 2;
  const scope =
    document.querySelector('#detail-content') || document.querySelector('main') || document.body;
  const candidates = [];
  const occurrences = new Map();
  for (const element of scope.querySelectorAll('img, h2[id], h3[id]')) {
    const box = element.getBoundingClientRect();
    if (box.width < 50 || box.height < 20 || getComputedStyle(element).visibility === 'hidden') continue;
    if (box.top + scrollY < innerHeight * 0.6) continue;
    const kind = element.tagName === 'IMG' ? 'image' : 'heading';
    const token =
      kind === 'image' ? element.dataset.mediaOriginal || element.getAttribute('src') : element.id;
    if (!token) continue;
    const key = kind === 'image' ? new URL(token, location.href).pathname : token;
    const occurrence = occurrences.get(kind + key) || 0;
    occurrences.set(kind + key, occurrence + 1);
    const center = box.top + scrollY + box.height / 2;
    candidates.push({ kind, key, occurrence, center, distance: Math.abs(center - target), fraction });
  }
  candidates.sort((a, b) => a.distance - b.distance || (a.kind === 'image' ? -1 : 1));
  const closestImage = candidates.find((candidate) => candidate.kind === 'image');
  if (closestImage && closestImage.distance < innerHeight * 1.5) return closestImage;
  return candidates[0] || { kind: 'fraction', fraction };
}

function moveToLandmark(landmark) {
  const scope =
    document.querySelector('#detail-content') || document.querySelector('main') || document.body;
  let found = null;
  if (landmark.kind === 'heading') found = document.getElementById(landmark.key);
  if (landmark.kind === 'image') {
    const matching = [...scope.querySelectorAll('img')].filter((element) => {
      const box = element.getBoundingClientRect();
      const source = element.dataset.mediaOriginal || element.getAttribute('src');
      return (
        source &&
        box.width >= 50 &&
        box.height >= 20 &&
        getComputedStyle(element).visibility !== 'hidden' &&
        box.top + scrollY >= innerHeight * 0.6 &&
        new URL(source, location.href).pathname === landmark.key
      );
    });
    found = matching[landmark.occurrence];
  }
  const max = Math.max(0, document.documentElement.scrollHeight - innerHeight);
  if (found) {
    const rect = found.getBoundingClientRect();
    scrollTo({
      top: Math.max(0, rect.top + scrollY + rect.height / 2 - innerHeight / 2),
      behavior: 'instant',
    });
  } else {
    scrollTo({ top: max * landmark.fraction, behavior: 'instant' });
  }
  return { matched: !!found || landmark.kind === 'fraction', scrollY, max };
}

async function capture(page, file) {
  await page.evaluate(async () => {
    const onScreen = [...document.images].filter((image) => {
      const box = image.getBoundingClientRect();
      return (
        box.width > 0 &&
        box.height > 0 &&
        box.top < innerHeight &&
        box.bottom > 0 &&
        getComputedStyle(image).visibility !== 'hidden'
      );
    });
    const pending = [document.fonts.ready, ...onScreen.map((image) => image.decode().catch(() => {}))];
    await Promise.race([Promise.allSettled(pending), new Promise((resolve) => setTimeout(resolve, 2500))]);
  });
  await page.wait(80);
  const info = await page.evaluate(() => ({
    url: location.href,
    title: document.title,
    lang: document.documentElement.lang,
    scrollY,
    height: document.documentElement.scrollHeight,
    viewportWidth: innerWidth,
    viewportHeight: innerHeight,
  }));
  const png = await page.screenshot({ path: file, animations: 'disabled', scale: 'css', timeout: 8000 });
  return { info, png };
}

async function compareCapture(pages, size, id, lang, point, anchor = null) {
  const key = size.width + 'x' + size.height + '-' + id + '-' + lang + '-' + point;
  const filenames = { before: key + '-before.png', after: key + '-after.png', diff: key + '-diff.png' };
  const row = { id, lang, size: [size.width, size.height], point, anchor, files: filenames };
  try {
    const [before, after] = await Promise.all([
      capture(pages.before, path.join(runDir, filenames.before)),
      capture(pages.after, path.join(runDir, filenames.after)),
    ]);
    row.before = before.info;
    row.after = after.info;
    row.comparison = await comparePixels(before.png, after.png, path.join(runDir, filenames.diff));
    if (!row.comparison.changed) delete row.files.diff;
  } catch (error) {
    row.error = String(error.message).slice(0, 400);
  }
  rows.push(row);
  save();
  return row;
}

async function runSize(b, size) {
  const before = await make(b, size.width, size.height, size.touch, {
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const after = await make(b, size.width, size.height, size.touch, {
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  });
  const pages = { before, after };
  try {
    await Promise.all([prepare(before, reference), prepare(after, origin)]);
    for (const [id, route] of routes) {
      try {
        await Promise.all([open(before, reference + route), open(after, origin + route)]);
      } catch (error) {
        rows.push({
          id,
          size: [size.width, size.height],
          point: 'navigation',
          error: String(error.message).slice(0, 400),
        });
        save();
        continue;
      }
      for (const lang of languages) {
        try {
          await Promise.all([setLanguage(before, lang), setLanguage(after, lang)]);
          await compareCapture(pages, size, id, lang, 'top');
          const landmark = await before.evaluate(findLandmark);
          if (landmark) {
            const [a, b] = await Promise.all([
              before.evaluate(moveToLandmark, landmark),
              after.evaluate(moveToLandmark, landmark),
            ]);
            await compareCapture(pages, size, id, lang, 'middle', { landmark, before: a, after: b });
          }
        } catch (error) {
          rows.push({
            id,
            lang,
            size: [size.width, size.height],
            point: 'page',
            error: String(error.message).slice(0, 400),
          });
          save();
        }
      }
      console.log(size.width, id, 'finished');
    }
  } finally {
    await Promise.all([before.context().close(), after.context().close()]);
  }
}

(async () => {
  console.log('Visual results directory: ' + runDir);
  const b = await browser('chrome');
  try {
    await Promise.all(dimensions.map((size) => runSize(b, size)));
  } finally {
    await b.close();
  }
  save();
  const failures = rows.filter(
    (row) => row.error || (maxDiff !== null && row.comparison?.percent > maxDiff),
  );
  console.log(
    'Captured ' + rows.filter((row) => row.comparison).length + ' pairs; ' + failures.length + ' failed',
  );
  if (failures.length) process.exitCode = 1;
})().catch((error) => {
  console.error(String(error.stack || error).slice(0, 1000));
  process.exitCode = 1;
});
