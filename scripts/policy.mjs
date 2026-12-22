import fs from 'node:fs';
import { strict as assert } from 'node:assert';
import { readJson, file } from './staging.mjs';
import { digest } from './output.mjs';

export const matrix = [
  ['chrome', 320, 568],
  ['chrome', 390, 844],
  ['chrome', 768, 1024],
  ['chrome', 1440, 1000],
  ['webkit', 390, 844],
  ['webkit', 844, 390],
  ['webkit', 1280, 800],
  ['firefox', 1366, 768],
];

export const suites = [
  ...matrix.map(([engine, w, h]) => [
    'sweep-' + engine + '-' + w + 'x' + h + '-' + (w < 1100 ? 'touch' : 'pointer'),
    'sweep',
    engine,
    w,
    h,
  ]),
  ['journey', 'journey'],
  ['human', 'human'],
  ['paths-chrome', 'paths', 'chrome'],
  ['paths-webkit', 'paths', 'webkit'],
  ['links-chrome', 'links', 'chrome'],
  ['links-webkit', 'links', 'webkit'],
  ['edge', 'edge'],
  ['access-390', 'access', 390],
  ['access-1440', 'access', 1440],
  ['load', 'load'],
  ['island', 'island'],
  ['recovery', 'recovery'],
];

export function policyStamp() {
  const files = [
    'scripts/quality.mjs',
    'scripts/policy.mjs',
    'scripts/check-host.mjs',
    'scripts/package.mjs',
    'scripts/source.mjs',
    'scripts/validate.mjs',
    'scripts/check-styles.mjs',
    'scripts/output.mjs',
    'scripts/serve.mjs',
    'qa/bookmarks.json',
    'qa/package-lock.json',
    ...fs
      .readdirSync(file('qa'))
      .filter(
        (p) =>
          p.endsWith('.cjs') &&
          !['visual.cjs', 'breakpoints.cjs', 'editor.cjs', 'soak.cjs', 'parity.cjs'].includes(p),
      )
      .sort()
      .map((p) => 'qa/' + p),
  ];
  return digest(files.map((p) => [p, fs.readFileSync(file(p), 'utf8')]));
}
export function expectedCount(name, pageCount) {
  if (name.startsWith('sweep-')) return pageCount * 2;
  if (name.startsWith('access-')) return pageCount * 2 + 6;
  if (name.startsWith('paths-'))
    return pageCount - 5 + readJson(file('content/catalog.json')).paige.related.length + 8;
  if (name.startsWith('links-'))
    return pageCount - 4 + Object.keys(readJson(file('qa/bookmarks.json'))).length + 16;
  const counts = { journey: 45, human: 5, edge: 5, island: 3, recovery: 2, load: pageCount * 2 };
  assert(Object.hasOwn(counts, name), 'Unknown suite ' + name);
  return counts[name];
}
export function review(name, result, pageCount) {
  if (name.startsWith('sweep-')) {
    assert.equal(result.summary.pages, pageCount);
    assert.equal(result.summary.languages, pageCount * 2);
    assert.equal(result.summary.errors, 0);
    assert.equal(result.summary.pageErrors, 0);
    assert.deepEqual(
      result.pages.map((p) => p.id).sort(),
      ['home', 'archive', 'signal', 'human', ...Object.keys(readJson(file('content/catalog.json')))].sort(),
    );
    for (const p of result.pages) {
      assert.deepEqual(p.languages.map((l) => l.lang).sort(), ['en', 'zh']);
      assert(!p.errors?.length && p.languages.every((l) => !l.errors.length));
    }
    return result.summary.languages;
  }
  const n = result.length;
  assert.equal(n, expectedCount(name, pageCount), 'Incomplete checks in ' + name);
  if (name.startsWith('access-')) {
    assert(result.every((row) => row.pass > 0 && row.violations.length === 0));
  } else
    assert(
      result.every((row) => row.ok),
      'Failed checks in ' + name,
    );
  return n;
}
export function approve(record, receipt) {
  assert.equal(receipt.revision, record.revision, 'QA belongs to a different artifact');
  assert.equal(receipt.policy, policyStamp(), 'QA rules changed. Run release:qa again');
  assert.equal(receipt.candidate, true, 'Missing release check');
  assert.equal(receipt.complete, true, 'Browser tests incomplete');
  assert.deepEqual(Object.keys(receipt.suites).sort(), suites.map(([name]) => name).sort());
  assert.equal(receipt.http, true, 'Missing HTTP checks');
  for (const [name, s] of Object.entries(receipt.suites)) {
    assert.equal(s.status, 'passed', 'Failed suite ' + name);
    assert.equal(s.count, expectedCount(name, record.routes.length - 2), 'Incomplete suite ' + name);
  }
  return true;
}
