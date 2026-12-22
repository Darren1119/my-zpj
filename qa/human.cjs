const { make, browser, wrap, save } = require('./utils.cjs');
const { origin } = require('./urls.cjs');
const assert = require('node:assert/strict');
const rows = [];
wrap(async () => {
  for (const [engine, width, height] of [
    ['chrome', 390, 844],
    ['chrome', 1440, 1000],
    ['webkit', 320, 568],
    ['chrome', 768, 1024],
    ['webkit', 844, 390],
  ]) {
    const b = await browser(engine);
    const p = await make(b, width, height, width < 1100, { reducedMotion: 'reduce' });
    const rec = { engine, width, height, ok: false, errors: p.err, console: [], audio: [], rooms: [] };
    p.on('console', (m) => {
      if (m.type() === 'error' || m.type() === 'warning') rec.console.push(m.text().slice(0, 175));
    });
    p.on('request', (q) => {
      if (q.url().includes('/audio/')) rec.audio.push(q.url().split('/').at(-1));
    });
    const click = async (s) => {
      await p.clickUI(s);
      await p.wait(120);
    };
    try {
      await p.goto(origin + '/human/');
      await p.wait(300);
      assert.equal(rec.audio.length, 0);
      await click('#campMode');
      assert(await p.locator('#campStage.night').count());
      await click('#campMode');
      for (let action of ['#campShaker', '#campFire', '#campMap', '#campScreen']) {
        await click(action);
        await p.locator('#roomPop.open').waitFor({ timeout: 1800 });
        const cards = p.locator('#roomPopStack .room-card[data-full]');
        const info = await p.evaluate(() => {
          const box = (id) => {
            const r = document.querySelector(id).getBoundingClientRect();
            return [r.top, r.bottom, r.width].map(Math.round);
          };
          return {
            title: document.querySelector('#roomPopTitle').innerText,
            text: box('.room-pop-copy'),
            stack: box('#roomPopStack'),
            close: box('#roomPopClose'),
          };
        });
        rec.rooms.push({ action, count: await cards.count(), ...info });
        if (action === '#campShaker') await p.shot('room-' + engine + width);
        if (await cards.count()) {
          await click(cards.first());
          await p.locator('#roomLightbox.open').waitFor({ timeout: 1500 });
          await p.locator('#roomLightbox img').evaluate((el) => el.decode());
          if (action === '#campShaker') await p.shot('room-image-' + engine + width);
          const first = await p.locator('#roomLightbox img').getAttribute('src');
          await click('#roomLightboxNext');
          if ((await cards.count()) > 1)
            assert.notEqual(await p.locator('#roomLightbox img').getAttribute('src'), first);
          await p.keyboard.press('ArrowLeft');
          await p.wait(120);
          assert.equal(await p.locator('#roomLightbox img').getAttribute('src'), first);
          await click('#roomLightboxClose');
          assert(await p.evaluate(() => document.activeElement.matches('.room-card')));
        }
        const count = await cards.count();
        if (action === '#campMap') await p.shot('room-map-' + engine + width);
        rec.rooms.at(-1).viewed = 1;
        for (let i = 1; i < count; i++) {
          const item = cards.nth(i);
          await p.clickUI(item);
          await p.locator('#roomLightbox.open').waitFor({ timeout: 1600 });
          await p.locator('#roomLightbox img').evaluate((el) => el.decode());
          assert.equal(
            await p.locator('#roomLightbox img').getAttribute('src'),
            await item.getAttribute('data-full'),
          );
          await p.keyboard.press('Escape');
          rec.rooms.at(-1).viewed++;
        }
        if (width < 1100) await click('#roomPopClose');
        else await p.keyboard.press('Escape');
        assert.equal(await p.locator('#roomPop.open').count(), 0);
        assert(await p.evaluate((selector) => document.activeElement.matches(selector), action));
      }
      await click('#langBtn');
      await click('[data-panel="explore"]');
      assert(await p.locator('#panel-explore.on').isVisible());
      assert.equal(rec.audio.length, 0);
      await click('#campSound');
      await p.wait(800);
      assert(rec.audio.some((v) => v.includes('room-day')));
      await click('#campMode');
      await p.wait(450);
      assert(rec.audio.some((v) => v.includes('room-night')));
      await click('#campSound');
      assert.equal(await p.locator('#campSound').getAttribute('aria-pressed'), 'false');
      assert.deepEqual(p.err, []);
      assert.deepEqual(rec.console, []);
      rec.ok = true;
    } catch (e) {
      rec.reason = e.message.slice(0, 350);
      rec.line = e.stack.split('\n').find((s) => s.includes('human.cjs'));
      await p.shot('room-fail-' + engine + width).catch(() => {});
    } finally {
      rows.push(rec);
      save('human', rows);
      console.log(engine, width, rec.ok, rec.reason?.slice(0, 140));
      await b.close();
    }
  }
  if (rows.some((x) => !x.ok)) process.exitCode = 1;
});
