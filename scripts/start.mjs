import fs from 'node:fs';
import { spawn, execFile } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';
import { file } from './staging.mjs';

const site = 'http://127.0.0.1:48736/',
  studio = 'http://127.0.0.1:48737/';
const children = [];
async function ready(url) {
  try {
    const res = await fetch(url === site ? url : url + 'health', {
      signal: AbortSignal.timeout(2000),
      redirect: 'error',
    });
    if (url === site)
      return res.ok && Buffer.from(await res.arrayBuffer()).equals(fs.readFileSync(file('out/index.html')));
    if (!res.ok) return false;
    const body = await res.json();
    return body.app === 'xsl-local-editor' && body.preview === site.slice(0, -1);
  } catch {
    return false;
  }
}
async function ensure(url, command) {
  if (await ready(url)) return;
  const child = spawn(process.execPath, [command], { stdio: 'inherit' });
  children.push(child);
  for (let i = 0; i < 45; i++) {
    await wait(120);
    if (child.exitCode !== null || child.signalCode !== null) break;
    if (await ready(url)) return;
  }
  throw Error('本机端口已占用或服务启动失败，请检查 ' + url);
}
function stop() {
  for (const p of children) if (p.exitCode === null) p.kill('SIGTERM');
}
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, stop);
try {
  await ensure(site, 'scripts/serve.mjs');
  await ensure(studio, 'scripts/studio/server.mjs');
  console.log('编辑器和预览仅在本机开放。按 Control + C 停止本次启动的服务。');
  if (process.argv.includes('--open') && process.platform === 'darwin') execFile('open', [studio]);
} catch (e) {
  stop();
  console.error(e.message);
  process.exitCode = 1;
}
