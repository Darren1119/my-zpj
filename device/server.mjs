import { createServer } from 'node:http';
import { spawn, execFile } from 'node:child_process';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
  file,
  readJson,
  copy,
  writeJson,
  exclusive,
  state,
  project,
  snapshot,
  compileIn,
} from '../scripts/staging.mjs';
import { fingerprints, verifyCandidate, digest } from '../scripts/output.mjs';
import { sourceFingerprint } from '../scripts/source.mjs';
import { checkPackage } from '../scripts/package.mjs';
import { secret, send, interfaces, listen, pair, payload, checkReport } from './link.mjs';

const template = fs.readFileSync(new URL('desk.html', import.meta.url), 'utf8');
export async function prepare() {
  return exclusive(async () => {
    const work = fs.mkdtempSync(path.join(state, 'phone-'));
    try {
      let dir, revision, kind, files;
      try {
        const record = verifyCandidate(file('.releases/candidate'), project);
        const output = file('.releases/ready/.vercel/output');
        checkPackage(output, record, readJson(file('.releases/candidate/quality.json')));
        dir = path.join(output, 'static');
        revision = record.revision;
        files = record.files;
        kind = '已验收静态包';
      } catch (error) {
        console.warn('当前工程没有可核实的已验收包，将在临时目录重新构建预览。', error.code ?? error.name);
        const scratch = path.join(work, 'preview');
        snapshot(scratch);
        dir = (await compileIn(scratch)).site;
        if (sourceFingerprint(scratch) !== sourceFingerprint(project))
          throw Error('构建期间源码发生变化，请重试。');
        files = fingerprints(dir);
        revision = digest(files);
        kind = '临时构建 · 未做发布验收';
      }
      copy(dir, path.join(work, 'out'));
      if (digest(fingerprints(path.join(work, 'out'))) !== digest(files))
        throw Error('复制时版本改变，请重试。');
      copy(file('scripts/serve.mjs'), path.join(work, 'scripts/serve.mjs'));
      return { work, revision, kind };
    } catch (e) {
      fs.rmSync(work, { recursive: true, force: true });
      throw e;
    }
  });
}
// Only restore validated records of this exact build. Ignore incomplete or unrelated files.
export function lastReport(dir, revision) {
  if (!fs.existsSync(dir)) return null;
  let latest = null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    try {
      const data = readJson(path.join(dir, entry.name));
      if (
        data.revision !== revision ||
        data.method !== 'manual-self-report' ||
        !Number.isFinite(Date.parse(data.time))
      )
        continue;
      if (latest && Date.parse(data.time) <= Date.parse(latest.time)) continue;
      const checked = checkReport({ ...data, physical: true });
      latest = { ...checked, time: data.time, revision };
    } catch {
      /* A damaged record must not block the rest of the checklist. */
    }
  }
  return latest;
}
// The desktop controller is always local. Only a confirmed selection can start the phone listener.
export async function controller({ upstream, revision, kind, record, list = interfaces, previous = null }) {
  const token = secret();
  let active = null,
    latest = null,
    starting = false,
    closed = false,
    origin;
  const admin = createServer(async (req, res) => {
    if (req.headers.host !== origin.slice(7)) return send(res, 400);
    if (req.method === 'GET' && req.url === '/')
      return send(res, 200, template.replace('__ADMIN__', token), 'text/html; charset=utf-8');
    if (req.url === '/favicon.ico') return send(res, 204);
    if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-local-desk'] !== token)
      return send(res, 403);
    const result = (status, value) =>
      send(res, status, JSON.stringify(value), 'application/json; charset=utf-8');
    try {
      const { ip } = await payload(req);
      const addresses = list();
      if (req.url === '/start') {
        if (active || starting || closed) return result(409, { error: '已有一次验收，请先停止。' });
        if (!addresses.some((a) => a.ip === ip))
          return result(422, { error: '网络已经改变，请重新选择。' });
        starting = true;
        try {
          const connection = await pair({
            ip,
            upstream,
            revision,
            record: (data) => {
              record(data);
              latest = data;
            },
            onClose: () => {
              active = null;
            },
          });
          if (closed) {
            connection.close();
            return;
          }
          previous = latest ?? previous;
          latest = null;
          active = connection;
        } finally {
          starting = false;
        }
      } else if (req.url === '/stop') {
        active?.close();
      } else if (req.url !== '/state') return send(res, 404);
      if (active && !addresses.some((a) => a.ip === new URL(active.state.origin).hostname)) active.close();
      return result(200, {
        addresses,
        active: active?.state || null,
        latest: latest ?? previous,
        fromHistory: !latest && !!previous,
        kind,
        revision,
      });
    } catch {
      return result(500, { error: '无法开启临时连接，请检查本机网络后重试。' });
    }
  });
  origin = await listen(admin, '127.0.0.1');
  return {
    origin,
    close() {
      closed = true;
      active?.close();
      admin.close();
      admin.closeAllConnections();
    },
  };
}
export async function run() {
  const { work, kind, revision } = await prepare();
  const preview = spawn(process.execPath, ['scripts/serve.mjs', '0'], {
    cwd: work,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  let desk,
    closing = false;
  function stop() {
    if (closing) return;
    closing = true;
    desk?.close();
    if (preview.exitCode === null) preview.kill('SIGTERM');
    fs.rmSync(work, { recursive: true, force: true });
  }
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.once(signal, stop);
  const left = once(preview, 'exit').then(() => {
    if (!closing) {
      process.exitCode = 1;
      stop();
    }
    throw Error('本机快照服务已停止。');
  });
  try {
    const [buf] = await Promise.race([once(preview.stdout, 'data'), left]);
    if (closing) return;
    const upstream = new URL(buf.toString().trim()).origin;
    desk = await controller({
      upstream,
      revision,
      kind,
      previous: lastReport(file('.local/device-results'), revision),
      record: (data) => writeJson(file('.local/device-results', randomUUID() + '.json'), data),
    });
    if (closing) {
      desk.close();
      return;
    }
    console.log(desk.origin + '/');
    console.log('仅在本机打开验收控制页。按 Control + C 停止所有连接。');
    if (process.argv.includes('--open') && process.platform === 'darwin')
      execFile('open', [desk.origin + '/']);
  } catch (e) {
    stop();
    throw e;
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await run();
