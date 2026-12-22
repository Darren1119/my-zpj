import fs from 'node:fs';
import path from 'node:path';
import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { controller, prepare } from './server.mjs';
const { make, browser } = createRequire(import.meta.url)('../qa/utils.cjs');
const root = path.resolve(import.meta.dirname, '../.local/device-simulation');
fs.mkdirSync(root, { recursive: true });
const { work, revision, kind } = await prepare();
const proc = spawn(process.execPath, ['scripts/serve.mjs', '0'], {
  cwd: work,
  stdio: ['ignore', 'pipe', 'inherit'],
});
const checks = [];
let desktop, desk, webkit;
try {
  assert.equal(kind, '已验收静态包');
  const text = String((await once(proc.stdout, 'data'))[0]).trim();
  const upstream = new URL(text).origin;
  const reports = [];
  desk = await controller({
    upstream,
    revision,
    kind,
    record: (d) => reports.push(d),
    list: () => [{ name: '本机演练', ip: '127.0.0.1' }],
  });
  desktop = await browser('chrome');
  webkit = await browser('webkit');
  const p = await make(desktop, 1340, 910, false);
  await p.goto(desk.origin + '/');
  await p.waitForFunction(() => !document.getElementById('start').disabled);
  await p.screenshot({ path: path.join(root, 'desk.png') });
  for (const [b, engine, w, h] of [
    [webkit, 'webkit', 390, 844],
    [desktop, 'chrome', 320, 568],
    [desktop, 'chrome', 844, 390],
  ]) {
    const start = reports.length;
    await p.clickUI('#start');
    await p.locator('#qr').waitFor();
    assert(
      await p.locator('#qr').evaluate(async (e) => {
        await e.decode();
        return e.naturalWidth >= 400;
      }),
    );
    await p.clickUI('#copy');
    const link = await p.locator('#link').innerText();
    assert.equal(new URL(link).hostname, '127.0.0.1');
    const phone = await make(b, w, h, true);
    assert.equal((await fetch(link)).status, 200);
    await phone.goto(link);
    await phone.locator('#pair').waitFor();
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await phone.clickUI('#pair');
    await phone.locator('#checks .choices').first().waitFor({ state: 'visible' });
    const base = new URL(link).origin;
    assert.equal(phone.url(), base + '/__check/');
    assert.equal(await phone.locator('#checks h2').count(), 7);
    assert.equal(await phone.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
    await phone.screenshot({ path: path.join(root, 'phone-' + w + '.png') });
    const context = phone.context();
    assert.equal((await context.request.get(base + '/scripts/studio/index.html')).status(), 404);
    assert.equal((await context.request.get(base + '/device/desk.html')).status(), 404);
    assert.equal((await context.request.get(base + '/content/metrics/zh.md')).status(), 404);
    assert.equal((await context.request.get(base + '/.local/device-results/')).status(), 404);
    const video = await context.request.get(base + '/assets/videos/paige/paige-20261104.mp4', {
      headers: { Range: 'bytes=32-255' },
    });
    assert.equal(video.status(), 206);
    assert.equal((await video.body()).length, 224);
    const [child] = await Promise.all([context.waitForEvent('page'), phone.clickUI('#checks a')]);
    await child.waitForURL(base + '/#work');
    await child.locator('.fd-open').first().waitFor();
    await child.locator('.fd-open').first().tap();
    await child.locator('#stage[open]').waitFor();
    const tap = async (s) => {
      await child.locator(s).first().tap();
      await child.waitForTimeout(180);
    };
    const at = async (path) => {
      await child.waitForURL(base + path);
      await child.waitForFunction(() => !!history.state?.xslView);
    };
    await tap('#stageCap a');
    await at('/work/paige/');
    await child
      .locator('#related-metrics')
      .evaluate((a) => a.scrollIntoView({ behavior: 'instant', block: 'center' }));
    await child.waitForTimeout(200);
    const y = await child.evaluate(() => scrollY);
    await tap('#related-metrics');
    await at('/writing/metrics/');
    await tap('#detailBack');
    await at('/work/paige/');
    await child.waitForFunction(() => document.activeElement?.id === 'related-metrics');
    assert(Math.abs((await child.evaluate(() => scrollY)) - y) < 4);
    await tap('#detailBack');
    await at('/#work');
    await child.locator('#stage[open]').waitFor();
    await child.close();
    await phone.clickUI('#save');
    await phone.wait(120);
    assert.equal(reports.length, start);
    await phone.clickUI('.choices .pass');
    await phone.clickUI('.choices .issue', 1);
    await phone.selectOption('#os', engine === 'webkit' ? 'iOS' : 'Android');
    await phone.fill('#remark', '模拟结果，未写入正式记录');
    await phone.clickUI('#real');
    await phone.reload();
    await phone.locator('#checks h2').first().waitFor();
    assert(await phone.isChecked('#real'));
    assert.equal(await phone.locator('#os').inputValue(), engine === 'webkit' ? 'iOS' : 'Android');
    assert.equal(await phone.locator('#remark').inputValue(), '模拟结果，未写入正式记录');
    assert.equal(await phone.locator('#checks .pass[aria-pressed=true]').count(), 1);
    assert.equal(await phone.locator('#checks .issue[aria-pressed=true]').count(), 1);
    await phone.clickUI('#save');
    await phone.waitForFunction(() => document.getElementById('note').textContent.includes('保存在电脑'));
    assert.equal(reports.length, start + 1);
    assert(await phone.locator('#save').isDisabled());
    await phone.reload();
    assert(await phone.locator('#save').isDisabled());
    assert(!reports.at(-1).passed && !reports.at(-1).complete);
    await p.waitForFunction(() => document.getElementById('last').textContent.includes('模拟结果'));
    await p.clickUI('#stop');
    await p.locator('#start').waitFor();
    await assert.rejects(fetch(base));
    assert.deepEqual(phone.err, []);
    checks.push({
      engine,
      width: w,
      height: h,
      layout: true,
      openSite: true,
      range: true,
      isolation: true,
      relatedArticleReturn: true,
      folderRestored: true,
      consent: true,
      draftRestored: true,
      noDoubleSubmit: true,
      receiptInMemory: true,
      closed: true,
    });
    console.log(engine, w, 'OK');
    await context.close();
  }
  assert.deepEqual(p.err, []);
  fs.writeFileSync(
    path.join(root, 'phone-flow.json'),
    JSON.stringify({ revision, scope: 'loopback-tests-only', checks }, null, 2),
  );
} finally {
  if (webkit) await webkit.close();
  if (desktop) await desktop.close();
  desk?.close();
  proc.kill('SIGTERM');
  fs.rmSync(work, { recursive: true, force: true });
}
