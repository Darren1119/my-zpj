import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { sourceFingerprint } from './source.mjs';
import { parse } from 'parse5';

export function routes(root) {
  const catalog = JSON.parse(fs.readFileSync(path.join(root, 'content/catalog.json'), 'utf8'));
  return [
    '/',
    '/archive/',
    '/human/',
    '/signal/',
    ...Object.entries(catalog).map(([id, a]) =>
      id === 'colophon' ? '/colophon/' : '/' + a.group + '/' + id + '/',
    ),
    '/work/island/tour/',
    '/work/island/explore/',
  ];
}
export function fingerprints(root) {
  const result = {};
  for (const key of fs.readdirSync(root, { recursive: true }).sort()) {
    const file = path.join(root, key);
    const st = fs.lstatSync(file);
    if (st.isDirectory()) continue;
    assert(
      st.isFile() &&
        !/(?:^|\/)(\.env|\.git|\.local|\.studio|qa|node_modules|studio)(?:$|\/|\.)|\.map$|\.md$|(^|\/)(?:legacy\.html|classic\.html|package\.json|bridge\.js)$/i.test(
          key,
        ),
      'Unexpected output ' + key,
    );
    result[key] = createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  }
  return result;
}
export const digest = (rec) => createHash('sha256').update(JSON.stringify(rec)).digest('hex');
export const liveBase = 'https://xsl-design.com';
export const localBase = 'http://127.0.0.1:48736';
const siteMap = (urls) =>
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
  urls.map((url) => '  <url><loc>' + liveBase + url + '</loc></url>').join('\n') +
  '\n</urlset>\n';
const rules = (production) =>
  production
    ? 'User-agent: *\nAllow: /\nSitemap: ' + liveBase + '/sitemap.xml\n'
    : 'User-agent: *\nDisallow: /\n';
export function metadata(dir, urls, prod) {
  fs.writeFileSync(path.join(dir, 'robots.txt'), rules(prod));
  if (prod) fs.writeFileSync(path.join(dir, 'sitemap.xml'), siteMap(urls));
}
export function check(dir, urls, prod) {
  const read = (url) => fs.readFileSync(path.join(dir, url), 'utf8');
  const exists = (url) =>
    fs.statSync(path.join(dir, decodeURIComponent(url)), { throwIfNoEntry: false })?.isFile();
  const base = prod ? liveBase : localBase;
  const sizes = {};
  const crawl = (node, f) => {
    if (node.tagName) f(node.tagName, Object.fromEntries(node.attrs.map((a) => [a.name, a.value])));
    node.childNodes?.forEach((e) => crawl(e, f));
  };
  assert.equal(read('robots.txt'), rules(prod));
  if (prod) assert.equal(read('sitemap.xml'), siteMap(urls));
  else assert(!exists('sitemap.xml'));
  for (const f of ['404.html', 'v2.html', 'assets/island/index.html', 'personal-info.pdf'])
    assert(exists(f), f);
  const errorPage = read('404.html');
  assert(
    /<meta name="robots" content="noindex/.test(errorPage) &&
      !errorPage.includes('name="robots" content="index'),
    'A missing page must not be indexable',
  );
  for (const url of urls) {
    const html = read(url + 'index.html');
    if (prod)
      assert(
        !html.includes('http://127.0.0.1:') && !html.includes('http://localhost:'),
        'Local URL ' + url,
      );
    let canonical,
      robots,
      image,
      ogUrl,
      css = 0;
    crawl(parse(html), (tag, a) => {
      if (tag === 'link' && a.rel === 'canonical') canonical = a.href;
      if (tag === 'meta' && a.property === 'og:image') image = a.content;
      if (tag === 'meta' && a.property === 'og:url') ogUrl = a.content;
      if (tag === 'meta' && a.name === 'robots') robots = a.content;
      for (const v of [a.href, a.src, a.poster, a['data-src']]) {
        if (!v?.startsWith('/')) continue;
        const pathname = v.split(/[?#]/)[0];
        assert(urls.includes(pathname) || exists(pathname), url + ' → ' + v);
      }
      if (tag === 'link' && a.rel === 'stylesheet') {
        assert(a.href?.startsWith('/_next/'), 'Local stylesheets required');
        css += gzipSync(read(a.href)).length;
      }
    });
    assert.equal(canonical, base + url, 'canonical ' + url);
    assert.equal(ogUrl, canonical, 'sharing URL ' + url);
    assert.equal(image, base + '/assets/og-v2.png', 'sharing image ' + url);
    assert.equal(robots, prod ? 'index, follow' : 'noindex, nofollow', url + ' indexing policy');
    assert(css > 0, 'No stylesheets ' + url);
    sizes[url] = css;
  }
  console.log(
    'Verified',
    urls.length,
    'routes and',
    prod ? 'release' : 'preview',
    'metadata and internal resources.',
  );
  return sizes;
}
export function verifyCandidate(dir = '.releases/candidate', root = process.cwd()) {
  const record = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json')));
  const site = path.join(dir, 'site');
  assert.equal(
    record.source,
    sourceFingerprint(root),
    'Source changed after candidate build. Rebuild before releasing.',
  );
  const files = fingerprints(site);
  assert.deepEqual(files, record.files, 'Candidate file inventory or contents changed');
  assert.equal(
    record.revision,
    digest({ source: record.source, routes: record.routes, files }),
    'Version mismatch',
  );
  check(site, record.routes, true);
  return record;
}
