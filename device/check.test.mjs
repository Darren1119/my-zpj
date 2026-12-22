import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { listen, pair, checkReport } from './link.mjs';
import { controller, lastReport } from './server.mjs';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';

const ip = '127.0.0.1';
test('验收记录需要人工确认，部分完成与存在问题的记录不能算通过', () => {
  const good = { physical: true, device: 'Android', answers: Array(7).fill('pass'), note: '' };
  assert(checkReport(good).passed);
  for (const patch of [
    { physical: false },
    { answers: [] },
    { answers: Array(7).fill('todo') },
    { answers: Array(7).fill('issue') },
    { device: 'bot' },
    { note: 'x'.repeat(481) },
  ])
    assert.throws(() => checkReport({ ...good, ...patch }));
  assert.equal(checkReport({ ...good, answers: ['pass', ...Array(6).fill('todo')] }).complete, false);
  assert.equal(
    checkReport({ ...good, note: '返回位置偏移', answers: ['issue', ...Array(6).fill('pass')] }).passed,
    false,
  );
});
test('仅在用户开启后配对、隔离编辑器、核对访问权限、手动停止', async (t) => {
  const upstreamServer = createServer((req, res) => {
    assert(!req.headers.cookie);
    res.end('static ' + req.url);
  });
  const upstream = await listen(upstreamServer, ip);
  const log = [];
  const desk = await controller({
    upstream,
    revision: '0123456789abcdef',
    kind: '测试',
    record: (r) => log.push(r),
    list: () => [{ name: 'test', ip }],
  });
  t.after(() => {
    desk.close();
    upstreamServer.close();
    upstreamServer.closeAllConnections();
  });
  const admin = (await (await fetch(desk.origin)).text()).match(
    /["']X-Local-Desk["']:\s*["']([a-f0-9]+)["']/,
  )[1];
  const control = (url, body = { ip }, key = admin) =>
    fetch(desk.origin + url, {
      method: 'POST',
      headers: { Origin: desk.origin, 'X-Local-Desk': key },
      body: JSON.stringify(body),
    });
  assert.equal((await control('/start', { ip }, 'wrong')).status, 403);
  assert.equal((await (await control('/state')).json()).active, null);
  assert.equal((await control('/start', { ip: '0.0.0.0' })).status, 422);
  const { active } = await (await control('/start')).json();
  assert(active.qr.startsWith('data:image/png;base64,'));
  const base = active.origin;
  assert.equal((await fetch(base)).status, 403);
  assert.equal((await fetch(active.url, { method: 'HEAD' })).status, 200);
  const preview = await fetch(active.url);
  assert((await preview.text()).includes('连接并开始验收'));
  assert(!preview.headers.get('set-cookie'));
  assert.equal((await (await control('/state')).json()).active.used, false);
  const claim = (origin) =>
    fetch(active.url, { method: 'POST', headers: { Origin: origin, 'X-Pair': 'confirm' } });
  assert.equal((await claim(desk.origin)).status, 403);
  const paired = await claim(base);
  assert.equal(paired.status, 204);
  const cookie = paired.headers.get('set-cookie').split(';')[0];
  assert.equal((await fetch(active.url, { redirect: 'manual' })).status, 410);
  assert.equal((await (await control('/state')).json()).active.url, null);
  assert.equal((await control('/start')).status, 409);
  const page = await (await fetch(base + '/__check/', { headers: { cookie } })).text();
  const action = page.match(/["']X-Device-Check["']:\s*["']([a-f0-9]+)["']/)[1];
  const answer = {
    physical: true,
    device: 'Android',
    answers: ['issue', ...Array(6).fill('todo')],
    note: '测试数据，仅保存在内存',
  };
  const submit = (origin) =>
    fetch(base + '/__check/result', {
      method: 'POST',
      headers: { cookie, origin, 'X-Device-Check': action },
      body: JSON.stringify(answer),
    });
  assert.equal((await submit(desk.origin)).status, 403);
  assert.equal((await submit(base)).status, 200);
  assert.equal(log.length, 1);
  assert.equal(log[0].passed, false);
  assert.equal((await fetch(base + '/state', { method: 'POST', headers: { cookie } })).status, 405);
  const reading = await fetch(base + '/work/paige/', { headers: { cookie } });
  assert.equal(reading.headers.get('referrer-policy'), 'same-origin');
  assert.equal(await reading.text(), 'static /work/paige/');
  assert.equal((await (await control('/stop')).json()).active, null);
  await assert.rejects(fetch(base));
});
test('重启后只回读同一版本的有效记录，保留未测状态', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'xsl-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const row = {
    revision: 'old',
    method: 'manual-self-report',
    time: new Date().toISOString(),
    device: 'iOS',
    answers: ['pass', ...Array(6).fill('todo')],
    note: '',
    passed: true,
  };
  fs.writeFileSync(path.join(dir, 'broken.json'), 'oops');
  fs.writeFileSync(path.join(dir, 'test.json'), JSON.stringify(row));
  assert.equal(lastReport(dir, 'fresh'), null);
  const data = lastReport(dir, 'old');
  assert.equal(data.passed, false);
  assert.equal(data.complete, false);
});
test('网络地址白名单和自动过期', async () => {
  const args = { ip, revision: 'abc', upstream: 'http://127.0.0.1:43211', record: () => {} };
  await assert.rejects(pair({ ...args, upstream: 'https://xsl-design.com' }));
  await assert.rejects(pair({ ...args, ip: '0.0.0.0' }));
  const p = await pair({ ...args, ttl: 230 });
  const u = p.state.url;
  await delay(330);
  await assert.rejects(fetch(u));
  p.close();
});
