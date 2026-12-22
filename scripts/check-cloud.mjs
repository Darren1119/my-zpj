// Read-only post-deployment checks. Authentication remains in the Vercel CLI.
// Send credentials only to a verified deployment in the expected project.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import { allowedHost } from './check-host.mjs';
import { checkPackage } from './package.mjs';
import { file, readJson, writeJson, state } from './staging.mjs';

export function previewOrigin(value) {
  const origin = allowedHost(value);
  assert(origin.endsWith('.vercel.app'), 'Use a Vercel deployment URL. Production domains are excluded.');
  return origin;
}
export function validateDeployment(origin, info, projectId) {
  const hostname = new URL(previewOrigin(origin)).hostname;
  assert(
    projectId && info.projectId === projectId && info.url === hostname && info.readyState === 'READY',
    'Unverified or unavailable project URL',
  );
  assert(
    !info.alias?.includes('xsl-design.com'),
    'This deployment is already serving the production domain.',
  );
}
function automationKey(project) {
  return Object.entries(project.protectionBypass || {}).find(
    ([, e]) => e?.scope === 'automation-bypass',
  )?.[0];
}
export function hasAutomation(project) {
  return Boolean(automationKey(project));
}
export function plan(record) {
  const encode = (p) => '/' + p.split('/').map(encodeURIComponent).join('/');
  const files = Object.keys(record.files);
  const assets = [
    'robots.txt',
    'sitemap.xml',
    'v2.html',
    'assets/island/index.html',
    'assets/island/harbor.svg',
    'personal-info.pdf',
    'assets/og-v2.png',
    'assets/favicon-v2.png',
    ...files.filter((k) => /^_next\/static\/.*\.(js|css)$/.test(k)),
  ];
  const checks = [
    ...record.routes.map((route) => ({
      group: 'page',
      route,
      file: route.slice(1) + 'index.html',
      status: 200,
    })),
    ...assets.map((file) => ({ group: 'asset', route: encode(file), file, status: 200 })),
    ...record.routes
      .filter((r) => r !== '/')
      .map((r) => ({ group: 'slash', route: r.slice(0, -1), redirect: r, status: 308 })),
    { group: 'slash', route: '/work/paige?xsl=qa', redirect: '/work/paige/?xsl=qa', status: 308 },
    ...['/unknown-release-test-page/', '/writing/missing-portfolio-review/'].map((route) => ({
      group: '404',
      route,
      status: 404,
    })),
    ...files
      .filter((k) => /\.(mp4|m4a|mp3)$/.test(k))
      .map((file) => ({ group: 'media', route: encode(file), file, status: 206 })),
  ];
  for (const { route, file: name } of checks) {
    assert(/^\/(?!\/)[a-z0-9\/%_.?=\-]+$/i.test(route) || route === '/');
    if (name)
      assert(
        Object.hasOwn(record.files, name) && !name.split('/').includes('..'),
        'Invalid static resource',
      );
  }
  return checks;
}
export function verifyResponse(expected, returned, bytes, record, staticDir) {
  assert.equal(returned.status, expected.status, expected.route);
  if (expected.redirect)
    assert.equal(returned.redirect, expected.redirect, 'Unexpected redirect ' + expected.route);
  else if (expected.status === 404)
    assert(bytes.toString().includes('href="/"'), 'Missing home link on 404');
  else if (expected.status === 206) {
    assert.equal(bytes.length, 224);
    const fd = fs.openSync(path.join(staticDir, expected.file), 'r');
    try {
      const reference = Buffer.alloc(224);
      assert.equal(fs.readSync(fd, reference, 0, 224, 32), 224);
      assert(bytes.equals(reference), 'Media slice differs');
    } finally {
      fs.closeSync(fd);
    }
  } else {
    const sha256 = createHash('sha256').update(bytes).digest('hex');
    assert.equal(sha256, record.files[expected.file], 'Hosted file changed ' + expected.route);
    returned.sha256 = sha256;
  }
}
// Production must pass the same checks without any session or project credentials.
export async function checkAnonymous(base, record, staticDir, request = fetch) {
  base = allowedHost(base);
  const entries = plan(record);
  const queue = entries.slice();
  const abort = new AbortController();
  const deadline = AbortSignal.timeout(90000);
  async function run() {
    while (queue.length) {
      const item = queue.shift();
      const url = new URL(item.route, base);
      assert.equal(url.origin, base);
      const result = await request(url.href, {
        redirect: 'manual',
        credentials: 'omit',
        cache: 'no-store',
        headers:
          item.status === 206
            ? { Range: 'bytes=32-255' }
            : item.status === 404
              ? { Accept: 'text/html' }
              : {},
        signal: AbortSignal.any([abort.signal, deadline, AbortSignal.timeout(18000)]),
      });
      const actual = { status: result.status };
      if (item.redirect) {
        const target = new URL(result.headers.get('location') || '/', url);
        assert.equal(target.origin, base, 'Cross-origin redirect');
        actual.redirect = target.pathname + target.search + target.hash;
      }
      assert.equal(actual.status, item.status, item.route);
      verifyResponse(item, actual, Buffer.from(await result.arrayBuffer()), record, staticDir);
    }
  }
  try {
    await Promise.all(Array.from({ length: 4 }, run));
    console.log(entries.length, 'anonymous checks passed for', base);
    return entries.length;
  } finally {
    abort.abort();
  }
}
export async function checkCloud({ base, record, cli, project, info, staticDir }) {
  base = previewOrigin(base);
  validateDeployment(base, info, project.id);
  assert(hasAutomation(project), 'No existing automation access. Stopping without creating credentials.');
  const entries = plan(record);
  fs.mkdirSync(state, { recursive: true });
  const root = fs.mkdtempSync(file('.local', 'cloud-read-'));
  const receipt = {
    base,
    revision: record.revision,
    deployment: info.id,
    started: new Date().toISOString(),
    checks: [],
  };
  try {
    for (const group of ['page', 'asset', 'slash', '404', 'media']) {
      const groupChecks = entries.filter((i) => i.group === group);
      for (let offset = 0; offset < groupChecks.length; offset += 35) {
        const chunk = groupChecks.slice(offset, offset + 35);
        const args = [
          'curl',
          chunk[0].route,
          '--deployment',
          base,
          '--',
          '--silent',
          '--show-error',
          '--header',
          'x-vercel-skip-toolbar: 1',
          '--compressed',
          '--max-time',
          '32',
          '--connect-timeout',
          '12',
          '--retry',
          '1',
          '--parallel',
          '--parallel-max',
          '4',
          '--write-out',
          '%{url_effective}\t%{http_code}\t%{size_download}\t%{time_total}\t%{redirect_url}\n',
        ];
        if (group === 'media') args.push('--range', '32-255');
        const dest = (i) => path.join(root, group + '-' + (offset + i));
        chunk.forEach(({ route }, i) => {
          const url = new URL(route, base);
          assert.equal(url.origin, base);
          if (i !== 0) args.push('--url', url.href);
          args.push('--output', dest(i));
        });
        // Supply the already-configured value only to this subprocess. Do not ask the CLI to create one.
        const output = await cli(args, { VERCEL_AUTOMATION_BYPASS_SECRET: automationKey(project) });
        const responses = new Map(
          output
            .trimEnd()
            .split('\n')
            .filter((line) => line.startsWith(base + '/'))
            .map((line) => {
              const [url, status, bytes, seconds, location] = line.split('\t');
              const route = url.slice(base.length);
              const item = {
                group,
                route,
                status: Number(status),
                bytes: Number(bytes),
                durationMs: Math.round(Number(seconds) * 1000),
              };
              if (location?.startsWith(base + '/')) item.redirect = location.slice(base.length);
              return [route, item];
            }),
        );
        for (const [i, exp] of chunk.entries()) {
          const actual = responses.get(exp.route);
          assert(actual, 'Missing response ' + exp.route);
          verifyResponse(exp, actual, fs.readFileSync(dest(i)), record, staticDir);
          receipt.checks.push({ ...actual, ok: true });
        }
      }
      console.log(group, groupChecks.length, 'verified');
    }
    assert.equal(receipt.checks.length, entries.length);
    receipt.finished = new Date().toISOString();
    receipt.complete = true;
    return receipt;
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

async function main() {
  const [url, expectedProject] = process.argv.slice(2);
  assert(url && expectedProject, 'Provide the protected preview URL and project name');
  const base = previewOrigin(url);
  const record = readJson(file('.releases/candidate/manifest.json'));
  const bundle = file('.releases/ready/.vercel/output');
  checkPackage(bundle, record, readJson(file('.releases/candidate/quality.json')));
  const exec = promisify(execFile);
  const cli = async (args, scopedEnv = {}) => {
    try {
      const { stdout } = await exec('vercel', args, {
        maxBuffer: 8 * 1024 * 1024,
        timeout: 180000,
        env: { ...process.env, ...scopedEnv, CI: '1', VERCEL_TELEMETRY_DISABLED: '1' },
      });
      return stdout;
    } catch {
      throw Error('Vercel read failed. Confirm your CLI login and project access.');
    }
  };
  const lookup = async (endpoint) => JSON.parse(await cli(['api', endpoint, '--method', 'GET', '--raw']));
  const info = await lookup('/v13/deployments/' + new URL(base).hostname);
  assert(info.target === null || info.target === 'preview', 'This check only accepts Preview deployments.');
  assert(/^prj_[a-zA-Z0-9]+$/.test(info.projectId));
  const project = await lookup('/v9/projects/' + info.projectId);
  assert.equal(project.name, expectedProject);
  assert(project.targets?.production?.id !== info.id);
  const receipt = await checkCloud({
    base,
    record,
    cli,
    project,
    info,
    staticDir: path.join(bundle, 'static'),
  });
  writeJson(file('.local', 'cloud-' + record.revision.slice(0, 12) + '.json'), receipt);
  console.log(receipt.checks.length, 'cloud requests passed for', base);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
