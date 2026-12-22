import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { copy, exchange, exclusive, file, readJson, writeJson, state } from './staging.mjs';
import { fingerprints, verifyCandidate, digest } from './output.mjs';
import { sourceFingerprint } from './source.mjs';
import { approve } from './policy.mjs';
import { pathToFileURL } from 'node:url';

export function routing(urls) {
  const redirects = urls
    .filter((p) => p !== '/')
    .map((p) => ({ src: '^' + p.slice(0, -1) + '$', status: 308, headers: { Location: p } }));
  const pages = urls.map((p) => ({ src: '^' + p + '$', dest: p + 'index.html' }));
  return {
    version: 3,
    routes: [
      ...redirects,
      ...pages,
      { handle: 'filesystem' },
      { src: '^/.*$', dest: '/404.html', status: 404 },
    ],
  };
}
export function checkPackage(dir, record, receipt) {
  assert.equal(record.source, sourceFingerprint(file()), 'Source changed after candidate build');
  assert(receipt.http, 'Missing HTTP smoke tests');
  approve(record, receipt);
  assert.deepEqual(
    readJson(path.join(dir, 'config.json')),
    routing(record.routes),
    'Unexpected hosting configuration',
  );
  const actual = fingerprints(path.join(dir, 'static'));
  assert.deepEqual(actual, record.files, 'Packaging changed the candidate');
  assert.equal(digest({ source: record.source, routes: record.routes, files: actual }), record.revision);
  assert.deepEqual(fs.readdirSync(dir).sort(), ['config.json', 'static']);
  return true;
}
export async function prepare() {
  await exclusive(() => {
    const record = verifyCandidate();
    const receipt = readJson(file('.releases/candidate/quality.json'));
    approve(record, receipt);
    const temp = fs.mkdtempSync(path.join(state, 'verified-'));
    const stage = path.join(temp, 'output');
    try {
      copy(file('.releases/candidate/site'), path.join(stage, 'static'));
      writeJson(path.join(stage, 'config.json'), routing(record.routes));
      checkPackage(stage, record, receipt);
      const target = file('.releases/ready/.vercel/output');
      fs.mkdirSync(path.dirname(target), { recursive: true });
      exchange(stage, target, path.join(temp, 'old'));
      console.log('Ready for manual release. Local package only.', record.revision);
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await prepare();
