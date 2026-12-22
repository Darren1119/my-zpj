import fs from 'node:fs';
import path from 'node:path';
import { sourceFingerprint } from './source.mjs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { check, metadata, routes, fingerprints, digest } from './output.mjs';

export const project = fileURLToPath(new URL('../', import.meta.url));
export const state = path.join(project, '.local');
export const file = (...parts) => path.join(project, ...parts);
export const readJson = (filename) => JSON.parse(fs.readFileSync(filename, 'utf8'));
export function writeJson(name, value) {
  fs.mkdirSync(path.dirname(name), { recursive: true });
  const tmp = name + '.tmp-' + process.pid;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2) + '\n', { mode: 0o600 });
  fs.renameSync(tmp, name);
}
export function copy(from, to) {
  fs.cpSync(from, to, {
    recursive: true,
    mode: fs.constants.COPYFILE_FICLONE,
    filter: (f) => !['.DS_Store', 'Thumbs.db'].includes(path.basename(f)),
  });
}
export function exclusive(fn) {
  fs.mkdirSync(state, { recursive: true });
  const lock = path.join(state, 'workflow.lock');
  try {
    fs.writeFileSync(lock, '' + process.pid, { flag: 'wx' });
  } catch (e) {
    if (e.code !== 'EEXIST') throw e;
    const pid = Number(fs.readFileSync(lock, 'utf8'));
    if (pid > 0)
      try {
        process.kill(pid, 0);
      } catch (error) {
        if (error.code === 'ESRCH') {
          fs.unlinkSync(lock);
          return exclusive(fn);
        }
      }
    throw Error('正在处理另一项构建或还原，请稍后再试。');
  }
  return Promise.resolve()
    .then(fn)
    .finally(() => fs.unlinkSync(lock));
}
export function run(command, args, cwd, env = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn(command, args, {
      cwd,
      env: { ...process.env, PWD: cwd, NEXT_TELEMETRY_DISABLED: '1', ...env },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let log = '';
    for (const s of [p.stdout, p.stderr])
      s.on('data', (chunk) => {
        process.stdout.write(chunk);
        log = (log + chunk).slice(-4800);
      });
    p.on('error', reject);
    p.on('close', (code) =>
      code === 0 ? resolve() : reject(Error(log.trim() || 'Command failed ' + command)),
    );
  });
}
export function snapshot(dir) {
  fs.mkdirSync(dir, { recursive: true });
  for (const name of [
    'app',
    'components',
    'lib',
    'scripts',
    'content',
    'public',
    'package.json',
    'package-lock.json',
    'next.config.mjs',
    'qa/bookmarks.json',
  ]) {
    const target = path.join(dir, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    copy(file(name), target);
  }
  fs.symlinkSync(file('node_modules'), path.join(dir, 'node_modules'), 'dir');
}
export async function compileIn(dir, production = false) {
  const env = { XSL_BUILD: production ? 'candidate' : 'preview' };
  for (const script of ['check-styles.mjs', 'validate.mjs'])
    await run(process.execPath, ['scripts/' + script], dir, env);
  await run(process.execPath, [file('node_modules/next/dist/bin/next'), 'build', '--webpack'], dir, env);
  const site = path.join(dir, 'out'),
    urls = routes(dir);
  metadata(site, urls, production);
  const cssBytes = check(site, urls, production);
  return { site, urls, cssBytes };
}
export function exchange(staged, existing, previous) {
  fs.mkdirSync(path.dirname(previous), { recursive: true });
  const hadPrevious = fs.existsSync(existing);
  if (hadPrevious) fs.renameSync(existing, previous);
  try {
    fs.renameSync(staged, existing);
  } catch (err) {
    if (hadPrevious) fs.renameSync(previous, existing);
    throw err;
  }
}
export async function build(production) {
  return exclusive(async () => {
    const temp = fs.mkdtempSync(path.join(state, 'compile-'));
    try {
      snapshot(temp);
      const { site, urls, cssBytes } = await compileIn(temp, production);
      if (production) {
        const publication = file('.releases', 'candidate');
        const pack = path.join(temp, 'pack');
        fs.mkdirSync(pack);
        const files = fingerprints(site);
        const source = sourceFingerprint(temp);
        if (source !== sourceFingerprint(project)) throw Error('构建期间源码有变动，请重试。');
        const revision = digest({ source, routes: urls, files });
        writeJson(path.join(pack, 'manifest.json'), { revision, source, routes: urls, files, cssBytes });
        fs.renameSync(site, path.join(pack, 'site'));
        fs.mkdirSync(file('.releases'), { recursive: true });
        exchange(pack, publication, path.join(temp, 'previous'));
        console.log('Prepared locally', revision, 'in .releases/candidate');
      } else {
        exchange(site, file('out'), path.join(temp, 'previous'));
        console.log('Preview ready in out/');
      }
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
}
