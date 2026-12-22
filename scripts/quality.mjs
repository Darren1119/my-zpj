import { strict as assert } from 'node:assert';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { file, exclusive, run, project, readJson, writeJson } from './staging.mjs';
import { verifyCandidate, check, routes } from './output.mjs';
import { verifyHost } from './check-host.mjs';
import { suites, review, policyStamp, approve } from './policy.mjs';

const preview = process.argv.includes('--preview');
const report = preview ? file('.local/preview-qa.json') : file('.releases/candidate/quality.json');
function log(s) {
  console.log(new Date().toISOString(), s);
}
async function smoke(origin, urls) {
  for (const url of urls) {
    const res = await fetch(origin + url, { headers: { Accept: 'text/html' } });
    assert.equal(res.status, 200, url);
    const html = await res.text();
    assert(html.includes('<title>') && html.includes('/_next/'), url);
    if (url !== '/') {
      const r = await fetch(origin + url.slice(0, -1), { method: 'HEAD', redirect: 'manual' });
      assert.equal(r.status, 308);
      assert.equal(r.headers.get('location'), url);
    }
  }
  for (const url of [
    '/personal-info.pdf',
    '/v2.html',
    '/assets/island/index.html',
    '/robots.txt',
    ...(preview ? [] : ['/sitemap.xml']),
  ]) {
    assert.equal((await fetch(origin + url, { method: 'HEAD' })).status, 200, url);
  }
  for (const url of [
    '/legacy.html',
    '/classic.html',
    '/content/home.json',
    '/scripts/studio/index.html',
    '/.local/drafts',
    '/qa',
    '/package.json',
    '/private-missing/',
  ]) {
    const r = await fetch(origin + url, { headers: { Accept: 'text/html' } });
    assert.equal(r.status, 404, url);
    assert((await r.text()).includes('href="/"'));
  }
  const response = await fetch(origin + '/assets/videos/paige/paige-20261104.mp4', {
    headers: { Range: 'bytes=32-255' },
  });
  assert.equal(response.status, 206);
  assert.equal((await response.arrayBuffer()).byteLength, 224);
}
await exclusive(async () => {
  const urls = routes(project);
  const manifest = !preview ? verifyCandidate() : null;
  if (preview) check(file('out'), urls, false);
  else assert.deepEqual(urls, manifest.routes);
  const initialPolicy = policyStamp();
  const receipt = {
    revision: manifest?.revision ?? 'preview',
    policy: initialPolicy,
    candidate: !preview,
    started: new Date().toISOString(),
    complete: false,
    suites: {},
  };
  const save = () => writeJson(report, receipt);
  save();
  const child = spawn(process.execPath, ['scripts/serve.mjs', '0', ...(preview ? [] : ['--candidate'])], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  try {
    const origin = await Promise.race([
      once(child.stdout, 'data').then(([b]) => new URL(b.toString().trim()).origin),
      once(child, 'exit').then(() => {
        throw Error('Preview did not start');
      }),
    ]);
    await smoke(origin, urls);
    if (manifest) await verifyHost(origin, manifest);
    receipt.http = true;
    save();
    // Both of these suites render the complete island. Software WebGL on CI
    // competes for the same CPU, so give each scene the runner to itself.
    const parallel = [], scenes = [], failures = [];
    for (const suite of suites)
      (['island', 'recovery'].includes(suite[1]) ? scenes : parallel).push(suite);
    async function worker(queue) {
      while (queue.length) {
        const [name, script, ...args] = queue.shift();
        log('Running ' + name);
        const target = file('qa', name + '.json');
        const old = fs.statSync(target, { throwIfNoEntry: false })?.mtimeMs;
        try {
          const virtualDisplay = queue === scenes && process.platform === 'linux' &&
            process.env.GITHUB_ACTIONS === 'true' && fs.existsSync('/usr/bin/xvfb-run');
          const command = virtualDisplay
            ? ['/usr/bin/xvfb-run', '-a', '-s', '-screen 0 1920x1200x24', process.execPath]
            : [process.execPath];
          const [program, ...prefix] = command;
          await run(program, [...prefix, 'qa/' + script + '.cjs', ...args.map(String)], project, {
            QA_SCENE_X11: virtualDisplay ? '1' : '',
            ORIGIN: origin,
            CASE: '',
            DEST: '',
            ONE: '',
            TOUCH: script === 'sweep' ? (args[1] < 1100 ? '1' : '0') : '',
          });
          assert(fs.statSync(target).mtimeMs !== old, 'Result did not update ' + name);
          const count = review(name, readJson(target), urls.length - 2);
          receipt.suites[name] = { status: 'passed', count };
        } catch (e) {
          failures.push(name);
          receipt.suites[name] = { status: 'failed', message: e.message.slice(-660) };
          log('Failed ' + name + ': ' + e.message.slice(-200));
        }
        save();
      }
    }
    const n = Number(process.env.QA_WORKERS || 2);
    assert([1, 2, 3, 4].includes(n));
    await Promise.all(Array.from({ length: n }, () => worker(parallel)));
    await worker(scenes);
    if (failures.length) throw Error('Failed checks: ' + failures.join(', '));
    assert.equal(policyStamp(), initialPolicy);
    receipt.finished = new Date().toISOString();
    receipt.complete = true;
    if (!preview) approve(verifyCandidate(), receipt);
    save();
    log('All ' + suites.length + ' suites passed on ' + receipt.revision);
  } finally {
    child.kill('SIGTERM');
  }
});
