const { browser, make, wrap, save } = require('./utils.cjs');
const { routes, catalog, origin } = require('./urls.cjs');
const home = require('../content/home.json');
const assert = require('node:assert/strict');
const results = [];
const engine = process.argv[2] || 'chrome',
  mobile = engine === 'webkit';
const suffix = 'paths-' + engine;
wrap(async () => {
  const b = await browser(engine);
  let p, rec;
  const click = async (sel, i = 0) => {
    await p.clickUI(sel, i);
    await p.wait(110);
  };
  const wait = async (url) => {
    await p.waitForURL(origin + url, { timeout: 4000 });
    await p.waitForFunction(() => !!history.state?.xslView);
    await p.wait(80);
  };
  const path = async (url) => {
    await p.goto(origin + url, { waitUntil: 'domcontentloaded' });
    await wait(url);
  };
  async function check(key, fn) {
    if (process.env.CASE && !key.includes(process.env.CASE)) return;
    rec = { key, ok: false };
    p = await make(b, mobile ? 390 : 1440, mobile ? 844 : 900, mobile, { reducedMotion: 'reduce' });
    try {
      await fn();
      assert.deepEqual(p.err, []);
      rec.ok = true;
    } catch (e) {
      rec.error = e.message.slice(0, 295);
      rec.url = p.url();
      rec.line = e.stack.split('\n').find((s) => s.includes('paths.cjs'));
      rec.events = p.err.slice(0, 5);
      console.log(key, rec.error.slice(0, 150));
      await p.shot('error-' + suffix + '-' + key).catch(() => {});
    } finally {
      results.push(rec);
      save(suffix, results);
      await p.context().close();
    }
  }
  const back = async (url) => {
    await click('#detailBack');
    await wait(url);
  };
  const where = () => p.evaluate(() => scrollY);
  const checkFocus = async (selector) =>
    assert(await p.evaluate((s) => document.activeElement.matches(s), selector), selector);
  try {
    for (const [f, folder] of home.folders.entries())
      for (const [index, card] of folder.cards.entries()) {
        if (!card.id) continue;
        await check('work-' + card.id, async () => {
          await path('/#work');
          await click('.fd-open', f);
          for (let i = 0; i < index; i++) await click('#stageNext');
          const active = '#stage a[data-pos="0"]';
          assert.equal(await p.locator(active).getAttribute('href'), routes[card.id]);
          await click(index % 2 ? '#stageCap a' : active);
          await wait(routes[card.id]);
          if (index === 1) {
            await p.reload();
            await wait(routes[card.id]);
          }
          if (card.id === 'babi' || card.id === 'onvideo') {
            const link = p.locator('[data-team-ai-zoom]').last();
            await link.scrollIntoViewIfNeeded();
            await click(link);
            await p.locator('#teamAiZoom img').evaluate((i) => i.decode());
            await p.keyboard.press('Escape');
            await p.wait(80);
            assert(await link.evaluate((el) => el === document.activeElement));
          }
          await back('/#work');
          await p.locator('#stage[open]').waitFor();
          assert.equal(await p.locator(active).getAttribute('href'), routes[card.id]);
          await checkFocus(active);
          await p.keyboard.press('Escape');
          await p.wait(110);
          assert(
            await p.evaluate(
              (i) => document.activeElement === document.querySelectorAll('.fd-open')[i],
              f,
            ),
          );
          assert.equal(await p.evaluate(() => document.body.style.overflow), '');
        });
      }
    for (const id of home.groups.flatMap((g) => g.items.map((t) => t.id))) {
      await check('writing-' + id, async () => {
        await path('/#writing');
        await click('#writingToggle');
        const link = '#post-' + id;
        await p.locator(link).scrollIntoViewIfNeeded();
        const y = await where();
        await click(link);
        await wait(routes[id]);
        assert.equal(await p.locator('h1').first().textContent(), catalog[id].title.zh);
        await back('/#writing');
        assert.equal(await p.locator('#writingList a:visible').count(), home.groups.flatMap(g=>g.items).length);
        await checkFocus(link);
        rec.offset = Math.abs((await where()) - y);
        assert(rec.offset < 4);
      });
    }
    for (const id of catalog.paige.related) {
      await check('paige-' + id, async () => {
        await path(routes.paige);
        const link = '#related-' + id;
        // Playwright may scroll again to make the target clickable. Capture the actual departure.
        rec.preparedY = await p.locator(link).evaluate((a) => {
          a.scrollIntoView({ block: 'center', behavior: 'instant' });
          a.addEventListener('click', () => {
            sessionStorage.setItem('qa-departure', JSON.stringify({
              y: scrollY, top: a.getBoundingClientRect().top, id: a.id,
            }));
          }, {once: true, capture: true});
          return scrollY;
        });
        await click(link);
        await wait(routes[id]);
        await back(routes.paige);
        await checkFocus(link);
        rec.departure = await p.evaluate(() => JSON.parse(sessionStorage.getItem('qa-departure')));
        assert.equal(rec.departure.id, link.slice(1));
        rec.returned = await p.locator(link).evaluate((a) => ({
          y: scrollY, top: a.getBoundingClientRect().top, recordedY: history.state?.xslView?.y,
        }));
        rec.offset = Math.abs(rec.returned.y - rec.departure.y);
        assert(rec.offset < 4, 'Reading position moved by ' + rec.offset + ' px');
        assert(Math.abs(rec.returned.top - rec.departure.top) < 4, 'Link moved in the viewport');
      });
    }
    for (const id of ['resource-workshop', 'signal-agent', 'island', 'colophon']) {
      await check('direct-' + id, async () => {
        await p.goto(origin + '/#project/' + id, { waitUntil: 'commit' }).catch((e) => {
          if (!/aborted|cancelled|interrupt/i.test(e.message)) throw e;
        });
        await wait(routes[id]);
        await back(catalog[id].group === 'writing' ? '/?all=1#writing' : '/#work');
        if (catalog[id].group === 'writing') assert(await p.locator('#post-' + id).isVisible());
      });
    }
    await check('zoom-recovery', async () => {
      await path(routes['resource-workshop']);
      const imgs = p.locator('a[data-team-ai-zoom]'),
        first = imgs.first();
      const src = await first.evaluate((a) => a.href);
      await p.route(src, (r) => r.abort('failed'), { times: 1 });
      await click(first);
      const retry = p.locator('#teamAiZoom .zoom-error button');
      await retry.waitFor();
      await click(retry);
      const img = p.locator('#teamAiZoom img');
      await img.evaluate((i) => i.decode());
      assert.equal(await img.evaluate((i) => i.currentSrc), src);
      await p.locator('.zoom-viewport').evaluate((n) => n.scrollTo(n.scrollWidth, n.scrollHeight));
      await p.wait(130);
      assert(
        await img.evaluate(
          (i) =>
            i.width > document.querySelector('[data-team-ai-zoom] img').getBoundingClientRect().width,
        ),
      );
      await click('#teamAiZoom button');
      assert(await first.evaluate((a) => a === document.activeElement));
      rec.induced = p.err.filter((m) => m.includes(src.slice(0, 75)));
      p.err = p.err.filter((m) => !rec.induced.includes(m));
    });
    await check('clipboard', async () => {
      await path('/');
      await p.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: {
            writeText: (v) => {
              window.testText = v;
              return Promise.resolve();
            },
          },
        }),
      );
      await click('[data-copy]');
      assert(
        await p.evaluate(() => window.testText === document.querySelector('[data-copy]').dataset.copy),
      );
      await p.evaluate(() =>
        Object.defineProperty(navigator, 'clipboard', {
          configurable: true,
          value: { writeText: () => Promise.reject(new Error('denied')) },
        }),
      );
      await click('[data-copy]');
      await p.locator('#copyFallback[open]').waitFor();
      assert(
        await p.evaluate(() => document.querySelector('#copyFallback input').value === window.testText),
      );
    });
    await check('zoom-back', async () => {
      await path('/#work');
      await click('.fd-open');
      await click('#stageNext');
      await click('#stageCap a');
      await wait(routes['resource-workshop']);
      await click('[data-team-ai-zoom]');
      await p.goBack();
      await wait('/#work');
      await p.locator('#stage[open]').waitFor();
      await click('#stageClose');
      assert.equal(await p.locator('dialog[open]').count(), 0);
    });
    await check('keyboard', async () => {
      await path('/');
      await p.locator('.fd-open').first().focus();
      await p.keyboard.press('Space');
      await p.wait(100);
      for (let i = 0; i < 10; i++) {
        await p.keyboard.press(i < 5 ? 'Tab' : 'Shift+Tab');
        await checkFocus('#stage *');
      }
      await p.keyboard.press('Escape');
      await checkFocus('.fd-open');
      await path('/archive/');
      await p.locator('.project-card').first().focus();
      await p.keyboard.press('Enter');
      await wait(routes.onvideo);
      await back('/archive/');
      await checkFocus('#archive-onvideo');
    });
  } finally {
    await b.close();
  }
  console.log(suffix, results.filter((r) => r.ok).length + '/' + results.length);
  if (results.some((r) => !r.ok)) process.exitCode = 1;
});
