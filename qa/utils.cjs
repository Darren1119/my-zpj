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
  page.shot = async (name) =>
    page.screenshot({ path: 'shots/' + name + '.png', scale: 'css', timeout: 8000 });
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
module.exports = { fs, pw, browser, make, save, wrap, gesture };
