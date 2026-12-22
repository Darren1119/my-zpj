import fs from 'node:fs';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { file } from '../staging.mjs';
import {
  get,
  listing,
  render,
  saveDraft,
  apply,
  undo,
  upload,
  imageFor,
  archiveDraft,
  restoreDraft,
  archivedText,
  saveConflict,
} from './model.mjs';

const host = '127.0.0.1';
const port = Number(process.env.EDITOR_PORT || 48737);
const previewPort = Number(process.env.PREVIEW_PORT || 48736);
if (![port, previewPort].every((p) => Number.isSafeInteger(p) && p > 0 && p < 65536))
  throw Error('Invalid port');
const base = 'http://' + host + ':' + port,
  preview = 'http://' + host + ':' + previewPort;
const token = randomUUID();
const entry = file('scripts/studio/index.html');
const api = {
  listing,
  archiveDraft,
  restoreDraft,
  archivedText,
  saveConflict,
  get: ({ id }) => get(id),
  render: (d) => ({ html: render(d) }),
  save: saveDraft,
  apply: (d) => apply(d),
  undo,
  upload,
};
let applying = false;
async function receive(req, limit) {
  const chunks = [];
  let bytes = 0;
  for await (const part of req) {
    bytes += part.length;
    if (bytes > limit) throw Error('文件太大，请使用 12 MB 以内的图片。');
    chunks.push(part);
  }
  return Buffer.concat(chunks);
}
const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' " +
      preview +
      "; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  const send = (status, data, type = 'application/json; charset=utf-8') => {
    res.writeHead(status, { 'Content-Type': type });
    res.end(typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data));
  };
  try {
    if (req.headers.host !== host + ':' + port) return send(403, { error: '无效的主机' });
    const url = req.url;
    if (req.method === 'GET') {
      if (url === '/')
        return send(
          200,
          fs.readFileSync(entry, 'utf8').replace('__TOKEN__', token).replaceAll('__PREVIEW__', preview),
          'text/html; charset=utf-8',
        );
      if (url === '/studio.css' || url === '/studio.js')
        return send(
          200,
          fs.readFileSync(file('scripts/studio', url)),
          url.endsWith('.js') ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8',
        );
      if (url === '/health') return send(200, { app: 'xsl-local-editor', preview });
      if (url === '/favicon.ico') return send(204, '');
      const photo = imageFor(url);
      if (photo && fs.existsSync(photo)) return send(200, fs.readFileSync(photo), 'image/webp');
      return send(404, { error: '未知地址' });
    }
    if (req.method !== 'POST' || req.headers.origin !== base || req.headers['x-studio'] !== token)
      return send(403, { error: '请在本机编辑器中打开，重启后请刷新。' });
    const op = url.slice(1);
    if (!Object.hasOwn(api, op)) return send(404, { error: '未知操作' });
    const data = await receive(req, op === 'upload' ? 12 * 1024 * 1024 : 1500000);
    const task = op === 'upload' ? data : JSON.parse(data.toString('utf8'));
    const write = ['save', 'apply', 'undo', 'archiveDraft', 'restoreDraft', 'saveConflict'].includes(op);
    if (write && applying) return send(409, { error: '本机正在更新，请稍后再试。' });
    if (write) applying = true;
    try {
      send(200, await api[op](task));
    } finally {
      if (write) applying = false;
    }
  } catch (e) {
    const reason = String(e.message);
    const summary = /Missing asset ([^\s]+)/.exec(reason)?.[1];
    const error = reason.includes('Chapter IDs differ')
      ? '中英文的二级标题数量或章节编号不同。请让两边的章节顺序一致。'
      : reason.includes('Review heading IDs')
        ? '章节编号重复或不合法。请检查 ## 标题。'
        : summary
          ? '找不到图片或文件 ' + summary
          : reason.match(/(?:已分享的旧章节不可删除或移至其他页面|Internal href )[^\n]+/)?.[0] ||
            reason.split('\n').find((s) => s.startsWith('Error: ')) ||
            reason.slice(0, 260);
    send(422, { error, conflict: /另一窗口|已更新|同名内容|构建期间/.test(reason) });
  }
});
server.listen(port, host, () => {
  console.log(base + '/');
  if (process.argv.includes('--open') && process.platform === 'darwin') execFile('open', [base + '/']);
});
