import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import {
  checkAnonymous,
  checkCloud,
  hasAutomation,
  previewOrigin,
  validateDeployment,
  verifyResponse,
} from '../scripts/check-cloud.mjs';

const base = 'https://one-test.vercel.app';
const project = { id: 'prj_expected' };
const info = { url: new URL(base).hostname, projectId: project.id, readyState: 'READY' };
test('公开检查匿名请求，不跟随外站跳转，也不接受登录页', async () => {
  const body = Buffer.from('test');
  const sha = createHash('sha256').update(body).digest('hex');
  const paths = [
    'index.html',
    'work/paige/index.html',
    'robots.txt',
    'sitemap.xml',
    'v2.html',
    'assets/island/index.html',
    'assets/island/harbor.svg',
    'personal-info.pdf',
    'assets/og-v2.png',
    'assets/favicon-v2.png',
  ];
  const record = { routes: ['/', '/work/paige/'], files: Object.fromEntries(paths.map((p) => [p, sha])) };
  const target = 'https://xsl-design.com';
  let redirectHost = target;
  const fixture = async (url, options) => {
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'manual');
    assert.deepEqual(
      Object.keys(options.headers).filter((k) => k !== 'Accept'),
      [],
    );
    const path = new URL(url);
    assert.equal(path.origin, target);
    if (path.pathname === '/work/paige')
      return new Response(null, {
        status: 308,
        headers: { Location: redirectHost + '/work/paige/' + path.search },
      });
    if (path.pathname.includes('unknown-') || path.pathname.includes('missing-'))
      return new Response('<a href="/">返回</a>', { status: 404 });
    return new Response(body);
  };
  assert.equal(await checkAnonymous(target, record, null, fixture), 14);
  redirectHost = 'https://other.invalid';
  await assert.rejects(checkAnonymous(target, record, null, fixture), /Cross-origin/);
  await assert.rejects(
    checkAnonymous(target, record, null, async () => new Response(null, { status: 302 })),
  );
});
test('云端探测只允许预期项目的独立就绪地址', () => {
  assert.equal(previewOrigin(base + '/'), base);
  validateDeployment(base, info, project.id);
  for (const url of [
    'https://xsl-design.com',
    'http://one-test.vercel.app',
    'https://one-test.vercel.app.example.org',
    base + '/path',
    base + '?a=1',
    'https://x@one-test.vercel.app',
  ]) {
    assert.throws(() => previewOrigin(url));
  }
  for (const change of [
    { url: 'other.vercel.app' },
    { projectId: 'prj_other' },
    { readyState: 'BUILDING' },
    { alias: ['xsl-design.com'] },
  ]) {
    assert.throws(() => validateDeployment(base, { ...info, ...change }, project.id));
  }
});
test('缺少既有自动化访问权限时不发起受保护请求', async () => {
  let called = false;
  assert(!hasAutomation(project));
  assert(!hasAutomation({ protectionBypass: { example: { scope: 'share' } } }));
  assert(hasAutomation({ protectionBypass: { example: { scope: 'automation-bypass' } } }));
  await assert.rejects(
    checkCloud({
      base,
      project,
      info,
      cli: async () => {
        called = true;
      },
    }),
    /No existing automation/,
  );
  assert(!called);
});
test('脚本多出一个字节或返回登录页均不能通过', () => {
  const item = { route: '/script.js', file: 'script.js', status: 200 };
  const exact = Buffer.from('window.ok=true');
  const record = { files: { [item.file]: createHash('sha256').update(exact).digest('hex') } };
  const result = { status: 200 };
  verifyResponse(item, result, exact, record);
  assert.equal(result.sha256, record.files[item.file]);
  assert.throws(
    () => verifyResponse(item, { status: 200 }, Buffer.concat([exact, Buffer.from(' ')]), record),
    /Hosted file changed/,
  );
  assert.throws(() => verifyResponse(item, { status: 302 }, exact, record));
});
test('跳转须保留查询参数，异常页须能回到首页', () => {
  const item = { route: '/work/paige?xsl=qa', redirect: '/work/paige/?xsl=qa', status: 308 };
  verifyResponse(item, item);
  assert.throws(
    () => verifyResponse(item, { status: 308, redirect: '/work/paige/' }),
    /Unexpected redirect/,
  );
  const missing = { route: '/unknown/', status: 404 };
  verifyResponse(missing, missing, Buffer.from('<a href="/">首页</a>'));
  assert.throws(() => verifyResponse(missing, missing, Buffer.from('404')), /Missing home link/);
});
