// A post-deployment probe. Local QA calls this with a loopback URL. Outside CI the CLI is disabled.
import { createHash } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function allowedHost(text) {
  const u = new URL(text);
  assert(
    u.href === u.origin + '/' && u.protocol === 'https:' && !u.port && !u.username && !u.password,
    'Expected a plain HTTPS deployment origin',
  );
  assert(
    u.hostname === 'xsl-design.com' || /^[a-z0-9-]+\.vercel\.app$/.test(u.hostname),
    'Unexpected deployment origin',
  );
  return u.origin;
}
export async function verifyHost(base, record, request = fetch) {
  const get = async (p, headers = {}) => {
    const r = await request(base + p, {
      headers,
      redirect: 'manual',
      signal: AbortSignal.timeout(20000),
      cache: 'no-store',
    });
    return r;
  };
  const verify = async (url, path) => {
    const r = await get(url);
    assert.equal(r.status, 200, url);
    const actual = createHash('sha256')
      .update(new Uint8Array(await r.arrayBuffer()))
      .digest('hex');
    assert.equal(actual, record.files[path], 'Unexpected hosted content ' + url);
  };
  for (const page of record.routes) await verify(page, page.slice(1) + 'index.html');
  const references = [
    'robots.txt',
    'sitemap.xml',
    'v2.html',
    'assets/island/index.html',
    'personal-info.pdf',
    ...Object.keys(record.files).filter((k) => k.startsWith('_next/static/') && /\.(css|js)$/.test(k)),
  ];
  for (const p of references) await verify('/' + p, p);
  const range = await get('/assets/videos/paige/paige-20261104.mp4', { Range: 'bytes=32-255' });
  assert.equal(range.status, 206);
  assert.equal((await range.arrayBuffer()).byteLength, 224);
  const missing = await get('/unknown-release-test-page/', { Accept: 'text/html' });
  assert.equal(missing.status, 404);
  assert((await missing.text()).includes('href="/"'));
  console.log('Verified routes, assets, PDF, 404 and video on', base);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.env.GITHUB_ACTIONS !== 'true' || process.env.GITHUB_EVENT_NAME !== 'workflow_dispatch')
    throw Error('Remote checks run only inside the manual deployment job');
  const base = allowedHost(process.argv[2]);
  const record = JSON.parse(readFileSync('.releases/candidate/manifest.json'));
  await verifyHost(base, record);
}
