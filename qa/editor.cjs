const { make, browser, wrap, save, fs } = require('./utils.cjs');
const assert = require('node:assert/strict'),
  path = require('node:path'),
  net = require('node:net');
const { spawn } = require('node:child_process'),
  { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');
async function free() {
  const s = net.createServer();
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  const { port } = s.address();
  s.close();
  await once(s, 'close');
  return port;
}
wrap(async () => {
  const { state, snapshot, copy, file } = await import('../scripts/staging.mjs');
  fs.mkdirSync(state, { recursive: true });
  const test = fs.mkdtempSync(path.join(state, 'ui-test-'));
  const children = [],
    browsers = [],
    checks = [];
  const ok = (message) => {
    checks.push(message);
    save('editor', { checks });
    console.log('OK', message);
  };
  let active;
  try {
    snapshot(test);
    copy(file('out'), path.join(test, 'out'));
    function launch(script, args, env) {
      const child = spawn(process.execPath, ['scripts/' + script, ...args], {
        cwd: test,
        env: { ...process.env, ...env },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      children.push(child);
      return new Promise((resolve, reject) => {
        child.once('exit', (c) => reject(Error('Exited ' + c)));
        child.stderr.on('data', (b) => console.log(b.toString().slice(0, 200)));
        child.stdout.once('data', (buf) => resolve(buf.toString().trim()));
        child.stdout.on('data', () => {});
      });
    }
    const site = await launch('serve.mjs', ['0'], {});
    const port = await free();
    const base = await launch('studio/server.mjs', [], {
      EDITOR_PORT: port,
      PREVIEW_PORT: new URL(site).port,
    });
    assert.equal((await fetch(base + 'listing', { method: 'POST', body: '{}' })).status, 403);
    assert.equal((await fetch(site + 'content/paige/zh.md')).status, 404);
    assert.equal((await fetch(site + 'scripts/studio/index.html')).status, 404);
    ok('编辑操作需要本机页面授权，站点目录不提供编辑器与稿源');
    const chrome = await browser('chrome');
    browsers.push(chrome);
    const webkit = await browser('webkit');
    browsers.push(webkit);
    async function open(b, w) {
      const p = await make(b, w, w === 1440 ? 980 : 844, w < 1000);
      active = p;
      await p.goto(base);
      await p.locator('#render p').first().waitFor({ state: 'attached', timeout: 5000 });
      assert(await p.locator('#body').isVisible());
      await p.wait(300);
      return p;
    }
    async function fit(p) {
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
      assert.deepEqual(
        p.err.filter((e) => !/422/.test(e)),
        [],
      );
    }
    const p = await open(chrome, 1440);
    await p.shot('editor-1440');
    await fit(p);
    await p.fill('#search', 'paige');
    await p.clickUI('[data-id="paige"]');
    await p.waitForFunction(() => document.querySelector('#title').value.includes('这一年'));
    await p.clickUI('[data-lang="en"]');
    await p.wait(320);
    await p.waitForFunction(() =>
      document.querySelector('#render').textContent.includes('Project overview'),
    );
    await p.clickUI('[data-mode="read"]');
    await fit(p);
    await p.clickUI('[data-mode="both"]');
    ok('桌面编辑器可搜索、打开现有作品、切换双语并预览复杂插图');
    for (const [b, w] of [
      [webkit, 390],
      [chrome, 320],
      [chrome, 768],
    ]) {
      const q = await open(b, w);
      await fit(q);
      await q.shot('editor-' + w);
      await q.clickUI('[data-mode="read"]');
      await q.locator('#render p').first().waitFor();
      await fit(q);
      await q.clickUI('#create');
      await q.locator('#slug').fill('test-mobile');
      await q.selectOption('#kind', 'work');
      await q.wait(200);
      await fit(q);
      await q.shot('editor-work-' + w);
      await q.context().close();
      ok(w + 'px 编辑控件和预览无横向溢出');
    }
    active = p;
    const siteP = await make(chrome, 390, 844, true);
    const click = async (e) => {
      await p.clickUI(e);
      await p.wait(170);
    };
    const status = async (s) =>
      p.waitForFunction((s) => document.getElementById('status').textContent.includes(s), s, {
        timeout: 48000,
      });
    await p.fill('#search', '');
    await click('#create');
    await p.fill('#slug', 'new-test-note');
    await p.fill('#title', '编辑器本机体验');
    await p.check('#featured');
    await p.fill('#body', '## 初稿\n\n第一段\n\n## 简短结论\n\n结论。');
    await click('#save');
    await status('草稿已保存');
    await p.reload();
    await p.locator('[data-id="new-test-note"]').waitFor();
    await click('[data-id="new-test-note"]');
    await status('已载入');
    assert.equal(await p.inputValue('#title'), '编辑器本机体验');
    const siteHome = await fetch(site);
    assert(!(await siteHome.text()).includes('new-test-note'));
    ok('中文单语草稿可保存和重开，站点及公开文件保持不变');
    await click('#archive');
    await status('草稿已归档');
    assert.equal(await p.locator('[data-id="new-test-note"]').count(), 0);
    await click('#archives summary');
    await click('#archiveList button');
    await p.locator('#archiveReader[open]').waitFor();
    assert((await p.inputValue('#archiveText')).includes('编辑器本机体验'));
    await click('#dismiss');
    await click('#archiveList button:last-child');
    await status('已恢复本机草稿');
    assert.equal(await p.inputValue('#title'), '编辑器本机体验');
    ok('新稿归档后可预览副本、恢复原始内容');
    await click('#apply');
    await status('写完中英文');
    assert(!fs.existsSync(path.join(test, 'content/new-test-note')));
    await click('[data-lang="en"]');
    await p.fill('#title', 'Local editorial tools');
    await p.fill('#body', '## A draft\n\nHello\n\n## Takeaway\n\nText.');
    await p.locator('#body').press('ControlOrMeta+End');
    await p.locator('#body').evaluate((t) => t.setSelectionRange(t.value.length, t.value.length));
    await p.setInputFiles('#imageFile', file('public/assets/favicon-v2.png'));
    await status('已插入');
    await p.wait(410);
    const pic = await p
      .locator('#render img')
      .first()
      .evaluate((el) => el.decode().then(() => el.naturalWidth));
    assert(pic > 0);
    await click('#apply');
    await status('已更新');
    await siteP.goto(site + 'writing/new-test-note/');
    await siteP.wait(300);
    assert.equal(await siteP.locator('h1').textContent(), '编辑器本机体验');
    await siteP.clickUI('#langBtn');
    await siteP.wait(240);
    assert.equal(await siteP.locator('h1').textContent(), 'Local editorial tools');
    await siteP.locator('a.author-image').first().scrollIntoViewIfNeeded();
    await siteP.clickUI('a.author-image');
    await siteP.locator('#teamAiZoom img').evaluate((el) => el.decode());
    await fit(siteP);
    ok('补齐双语后，本机新页面、插图、手机切换语言和图片放大均正常');
    p.once('dialog', (d) => d.accept());
    await click('#undo');
    await status('恢复上一份');
    assert.equal((await fetch(site + 'writing/new-test-note/')).status, 404);
    await fit(p);
    ok('在界面撤销后，测试文章不再出现在本机预览');
    await p.locator('#archives').evaluate((el) => {
      el.open = true;
    });
    await click('#archiveList button:last-child');
    await status('已恢复本机草稿');
    assert((await p.inputValue('#body')).includes('{#new-test-note-02}'));
    ok('撤销的文章可从归档恢复，章节编号随稿件保留');
    const second = await open(chrome, 1440);
    await second.clickUI('[data-id="new-test-note"]');
    await second.wait(270);
    await p.fill('#title', 'A 窗口修改');
    await click('#save');
    await status('草稿已保存');
    await second.fill('#title', 'B 窗口内容');
    await second.clickUI('#save');
    await second.locator('#keepCopy').waitFor();
    await second.clickUI('#keepCopy');
    await second.waitForFunction(() =>
      document.querySelector('#status').textContent.includes('另存到归档'),
    );
    assert.equal(await second.inputValue('#title'), 'A 窗口修改');
    assert((await second.locator('#archiveList').textContent()).includes('B 窗口内容'));
    await second.context().close();
    active = p;
    ok('两窗口编辑冲突可另存副本，两个版本都能找回');
    save('editor', { passed: true, checks });
  } catch (e) {
    if (active && !active.isClosed()) {
      console.log(
        'At',
        await active
          .locator('#status')
          .textContent()
          .catch(() => ''),
        active.err,
      );
      await active.shot('editor-error').catch(() => {});
    }
    save('editor', { checks, error: e.message });
    throw e;
  } finally {
    for (const b of browsers) await b.close();
    for (const c of children) {
      if (c.exitCode === null) c.kill('SIGTERM');
    }
    await delay(180);
    fs.rmSync(test, { force: true, recursive: true });
  }
});
