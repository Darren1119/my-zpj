const fs = require('fs');
const pw = require('playwright');
process.chdir(__dirname);
fs.mkdirSync('shots', { recursive: true });
async function browser(engine = 'chrome', options = {}) {
  return await (engine == 'chrome' ? pw.chromium : pw[engine]).launch({
    ...(engine === 'chrome'
      ? {
          ...(process.env.CHROMIUM_BUNDLED === '1' ? {} : { channel: 'chrome' }),
          args: ['--mute-audio'],
        }
      : {}),
    ...options,
  });
}
async function make(b, width = 390, height = 844, touch = width < 1100, opts = {}) {
  const engine = b.browserType().name();
  const page = await b.newPage({
    viewport: { width, height },
    screen: { width, height },
    locale: 'zh-CN',
    deviceScaleFactor: 1,
    ...(touch
      ? {
          hasTouch: true,
          ...(engine === 'firefox' ? {} : { isMobile: true }),
          userAgent: pw.devices[engine == 'webkit' ? 'iPhone 13' : 'Pixel 5'].userAgent,
        }
      : {}),
    ...opts,
  });
  page.setDefaultTimeout(4500);
  page.setDefaultNavigationTimeout(18000);
  page.err = [];
  page.on('pageerror', (e) => page.err.push('JS ' + e.message.slice(0, 140)));
  page.on('response', (r) => {
    if (r.status() >= 400) page.err.push(r.status() + ' ' + r.url().slice(0, 150));
  });
  page.on('requestfailed', (r) => {
    if (!/ABORTED|cancelled|canceled|NS_BINDING_ABORTED/i.test(r.failure().errorText))
      page.err.push(r.failure().errorText + ' ' + r.url().slice(0, 150));
  });
  page.clickUI = async (selector, ind = 0, opts = {}) => {
    const el = typeof selector === 'string' ? page.locator(selector).nth(ind) : selector;
    await el[touch ? 'tap' : 'click'](opts);
  };
  page.wait = async (ms = 330) => page.waitForTimeout(ms);
  page.shot = async (name, timeout = 8000) =>
    page.screenshot({ path: 'shots/' + name + '.png', scale: 'css', timeout });
  return page;
}
function wrap(f) {
  f().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
function save(name, data) {
  fs.writeFileSync(name + '.json', JSON.stringify(data, null, 2));
}
async function gesture(p, x, y, dx, dy, n = 10) {
  const cdp = await p.context().newCDPSession(p);
  const go = (type, i) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints:
        i < 0
          ? []
          : [
              {
                x: Math.round(x + (dx * i) / n),
                y: Math.round(y + (dy * i) / n),
                radiusX: 3,
                radiusY: 3,
              },
            ],
    });
  await go('touchStart', 0);
  for (let i = 1; i <= n; i++) {
    await go('touchMove', i);
    await p.wait(17);
  }
  await go('touchEnd', -1);
  await cdp.detach();
  await p.wait(440);
}
// innerWidth includes a classic scrollbar. The two root widths measure the same content area.
function horizontalOverflow() {
  const root = document.documentElement;
  return Math.max(0, root.scrollWidth - root.clientWidth);
}

async function waitForIsland(page) {
  // The outer page has its own 45s load watchdog. Keep load failures distinct
  // from a busy child renderer during the first software-rendered WebGL frame.
  await page.locator('.island-scene iframe:not([inert]), .island-status button:visible')
    .first().waitFor({ timeout: 52000 });
  if (await page.locator('.island-status button').isVisible()) throw Error('Island failed to load');
  const canvas = page.frameLocator('.island-scene iframe').locator('.canvas-wrap canvas').first();
  await canvas.waitFor({ state: 'visible', timeout: 45000 });
  if (!(await canvas.evaluate((el) => el.width > 0 && el.height > 0, undefined, { timeout: 30000 })))
    throw Error('Island canvas has no drawing buffer');
}

module.exports = { fs, pw, browser, make, save, wrap, gesture, horizontalOverflow, waitForIsland };
