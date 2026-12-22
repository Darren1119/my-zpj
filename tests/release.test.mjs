import { test } from 'node:test';
import assert from 'node:assert/strict';
import { routing } from '../scripts/package.mjs';
import { allowedHost } from '../scripts/check-host.mjs';
import { approve, policyStamp, suites, review, expectedCount } from '../scripts/policy.mjs';
import { routes } from '../scripts/output.mjs';
import { project } from '../scripts/staging.mjs';

test('生产域名必须是指定正式站或单个 Vercel 候选域名', () => {
  for (const s of ['https://xsl-design.com', 'https://xsl-design-a11.vercel.app'])
    assert.equal(allowedHost(s), s);
  for (const s of [
    'http://xsl-design.com',
    'https://other.example',
    'https://xsl-design.com/other',
    'https://abc.vercel.app.example.com',
  ])
    assert.throws(() => allowedHost(s));
});
test('每个页面保留末尾斜杠，地址精确匹配并提供 404', () => {
  const urls = routes(project),
    config = routing(urls);
  assert.equal(config.version, 3);
  const match = (p) => config.routes.slice(0, -2).filter((r) => new RegExp(r.src).test(p));
  for (const p of urls) {
    assert.equal(match(p).length, 1);
    assert.equal(match(p)[0].dest, p + 'index.html');
    if (p !== '/') assert.equal(match(p.slice(0, -1))[0].headers.Location, p);
  }
  assert.equal(match('/invalid-address/').length, 0);
  assert.equal(config.routes.at(-1).status, 404);
});
test('不接收缺失、失败、过期或其他版本的浏览器检查结果', () => {
  const record = { revision: 'v-one', routes: routes(project) };
  const receipt = {
    revision: 'v-one',
    policy: policyStamp(),
    candidate: true,
    complete: true,
    http: true,
    suites: Object.fromEntries(
      suites.map(([key]) => [
        key,
        { status: 'passed', count: expectedCount(key, record.routes.length - 2) },
      ]),
    ),
  };
  assert(approve(record, receipt));
  for (const patch of [
    { http: false },
    { candidate: false },
    { complete: false },
    { revision: 'old' },
    { suites: {} },
    { policy: 'prior' },
  ])
    assert.throws(() => approve(record, { ...receipt, ...patch }));
  receipt.suites.human.count = 1;
  assert.throws(() => approve(record, receipt), /Incomplete suite/);
  receipt.suites.human.count = 5;
  receipt.suites.human.status = 'failed';
  assert.throws(() => approve(record, receipt));
  assert.throws(() => review('journey', [{ ok: true }], 23));
  assert.throws(() => review('load', Array(46).fill({ ok: false }), 23));
});
