import { strict as assert } from 'node:assert';
import { readFileSync, statSync, existsSync, readdirSync } from 'node:fs';
import { articleIDs, chapterOwners, readArticle } from '../lib/article.mjs';
import { urls } from '../lib/routes.mjs';

const load = (file) => JSON.parse(readFileSync('content/' + file + '.json', 'utf8'));
const home = load('home'),
  catalog = load('catalog'),
  indexes = load('indexes'),
  notes = load('notes');
const label = (value) => typeof value === 'string' && value.trim().length > 0;
const localized = (value) => label(value?.zh) && label(value?.en);
for (const group of home.groups)
  for (const link of group.items)
    assert(typeof link.featured === 'boolean', 'No featured setting for ' + link.id);
for (const folder of home.folders)
  for (const item of folder.cards)
    assert(localized(item.caption), 'Missing thumbnail description ' + item.id);
const listed = {
  work: home.folders.flatMap((f) => f.cards.filter((c) => !c.external).map((c) => c.id)),
  writing: home.groups.flatMap((g) => g.items.map((a) => a.id)),
};
const seen = new Set(),
  paths = new Set();
const asset = (value) => {
  const path = decodeURIComponent(value.split(/[?#]/)[0]);
  if (paths.has(path)) return;
  assert(
    path.startsWith('/assets/') &&
      !path.includes('..') &&
      statSync('public' + path, { throwIfNoEntry: false })?.isFile(),
    'Missing asset ' + value,
  );
  paths.add(path);
};
function validateAssets(data) {
  if (typeof data === 'string') {
    for (const [, val] of data.matchAll(/(?:^|["'= ,(])(\/assets\/[^,\s"')<>]+)/g)) asset(val);
  } else if (data && typeof data === 'object') Object.values(data).forEach(validateAssets);
}
for (const [kind, keys] of Object.entries(listed)) {
  for (const id of keys) {
    assert(!seen.has(id), 'Repeated entry ' + id);
    assert.equal(catalog[id]?.group, kind, 'Bad listing for ' + id);
    seen.add(id);
  }
}
for (const [id, entry] of Object.entries(catalog)) {
  assert(/^[a-z0-9-]+$/.test(id), 'Unsafe slug ' + id);
  assert(id === 'colophon' || seen.has(id), 'Unlisted entry ' + id);
  assert(localized(entry.title), 'Translation missing: ' + id);
  if (id !== 'island')
    assert(
      localized(entry.tag) &&
        Array.isArray(entry.meta) &&
        entry.meta.every((m) => localized(m.label) && (label(m.value) || localized(m.value))),
      'Incomplete metadata ' + id,
    );
  for (const k of entry.related || [])
    assert(k !== id && Object.hasOwn(catalog, k), 'Invalid related item ' + k);
}
for (const page of Object.values(indexes))
  for (const card of page.cards) assert(Object.hasOwn(catalog, card.id), 'Unknown card ' + card.id);
const owners = chapterOwners();
for (const [key, owner] of Object.entries(JSON.parse(readFileSync('qa/bookmarks.json', 'utf8'))))
  assert.equal(owners[key], owner, '已分享的旧章节不可删除或移至其他页面 ' + key);
for (const dir of readdirSync('content', { withFileTypes: true })) {
  if (!dir.isDirectory()) continue;
  assert(articleIDs.includes(dir.name), '未登记的正文目录 ' + dir.name);
  assert(
    !readdirSync('content/' + dir.name).some((f) => f.endsWith('.html')),
    '正文仅保留 Markdown，避免两份内容不同步',
  );
}
assert.equal(new Set(Object.values(urls)).size, Object.keys(catalog).length);
assert.equal(articleIDs.length + 1, Object.keys(catalog).length);
for (const id of articleIDs) {
  const data = readArticle(id);
  validateAssets(data);
  for (const lang of ['zh', 'en']) {
    const html = data[lang].body;
    assert(!/legacy\.html|classic\.html|(?:href|src)="assets\//.test(html), 'Nonportable URL in ' + id);
    for (const m of html.matchAll(/href="(\/[^"]*)"/g)) {
      if (
        !m[1].startsWith('/assets/') &&
        ![
          '/',
          '/human/',
          '/archive/',
          '/signal/',
          '/work/island/tour/',
          '/work/island/explore/',
          '/personal-info.pdf',
        ].includes(m[1].split('#')[0])
      )
        assert(Object.values(urls).includes(m[1].split('#')[0]), 'Internal href ' + m[1]);
    }
  }
}
for (const n of notes)
  for (const block of n.blocks)
    for (const [file] of block.images || [])
      asset('/assets/images/optimized/images/projects/island/' + file + '-1200.webp');
[home, indexes, catalog, load('human'), load('island')].forEach(validateAssets);
[
  '/assets/island/index.html',
  '/assets/island/harbor.svg',
  '/assets/audio/音乐修正/room-day.m4a',
  '/assets/audio/音乐修正/room-night.mp3',
  '/assets/og-v2.png',
  '/assets/favicon-v2.png',
].forEach(asset);
assert(existsSync('public/personal-info.pdf') && existsSync('public/v2.html'));
for (const old of ['legacy.html', 'classic.html', 'bridge.js']) assert(!existsSync('public/' + old));
console.log(
  'Validated',
  listed.work.length,
  'works,',
  listed.writing.length,
  'articles, colophon,',
  Object.keys(owners).length,
  'section names,',
  paths.size,
  'asset files.',
);
