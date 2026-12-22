import { createServer, request } from 'node:http';
import { randomBytes } from 'node:crypto';
import { networkInterfaces } from 'node:os';
import { isIPv4 } from 'node:net';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { pipeline } from 'node:stream';
import QRCode from 'qrcode';

const phone = readFileSync(new URL('phone.html', import.meta.url), 'utf8');
const consent = readFileSync(new URL('pair.html', import.meta.url), 'utf8');
export const secret = () => randomBytes(24).toString('hex');
export function interfaces() {
  return Object.entries(networkInterfaces()).flatMap(([name, items]) =>
    /^en\d+$|^wlan\d+$|^eth\d+$|^wl[a-z\d]+$/.test(name)
      ? items
          .filter((a) => a.family === 'IPv4' && !a.internal && privateV4(a.address))
          .map((a) => ({ name, ip: a.address }))
      : [],
  );
}
const privateV4 = (ip) => isIPv4(ip) && /^(?:10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/.test(ip);
export function send(res, status, body = '', type = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
    'X-Frame-Options': 'DENY',
    'X-Robots-Tag': 'noindex, nofollow',
  });
  res.end(body);
}
export async function payload(req) {
  const chunks = [];
  let n = 0;
  for await (const chunk of req) {
    n += chunk.length;
    if (n > 6000) throw Error('内容过长');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}
export function checkReport(data) {
  const answers = data?.answers;
  if (
    !Array.isArray(answers) ||
    answers.length !== 7 ||
    !answers.every((a) => ['pass', 'issue', 'todo'].includes(a))
  )
    throw Error('无效的验收记录');
  if (
    data.physical !== true ||
    !['iOS', 'Android', '其他'].includes(data.device) ||
    typeof data.note !== 'string' ||
    data.note.length > 480
  )
    throw Error('请确认使用实体设备，并选填不超过 480 字的备注。');
  if (answers.every((v) => v === 'todo')) throw Error('尚无实测结果');
  if (answers.includes('issue') && !data.note.trim()) throw Error('请简要说明问题发生在哪一步。');
  return {
    device: data.device,
    answers: [...answers],
    note: data.note.trim(),
    method: 'manual-self-report',
    complete: !answers.includes('todo'),
    passed: answers.every((a) => a === 'pass'),
  };
}
export async function listen(server, ip) {
  server.listen(0, ip);
  await once(server, 'listening');
  return 'http://' + ip + ':' + server.address().port;
}
export async function pair({ ip, upstream, revision, record, ttl = 30 * 60 * 1000, onClose = () => {} }) {
  if (
    (ip !== '127.0.0.1' && (!privateV4(ip) || !interfaces().some((a) => a.ip === ip))) ||
    !/^http:\/\/127\.0\.0\.1:\d+$/.test(upstream)
  )
    throw Error('请选择当前电脑的局域网地址。');
  const code = secret(),
    sid = secret(),
    action = secret(),
    draft = secret();
  const expires = Date.now() + ttl;
  let used = false,
    closed = false,
    origin;
  const server = createServer(async (req, res) => {
    if (closed || Date.now() >= expires) return send(res, 410, '本次验收已结束。');
    if (req.headers.host !== origin.slice(7)) return send(res, 400, '无效地址');
    if (ip !== '127.0.0.1' && !privateV4(req.socket.remoteAddress)) return send(res, 403);
    const authenticated = (req.headers.cookie || '').split(/;\s*/).includes('xsl_check=' + sid);
    if (req.url === '/pair/' + code) {
      if (used && !authenticated)
        return send(res, 410, '二维码已使用。请在电脑上关闭本次连接，再重新开启。');
      // Camera previews and link scanners may fetch the page before the real browser.
      if (req.method === 'HEAD') return send(res, 200);
      if (req.method === 'GET' && !authenticated)
        return send(
          res,
          200,
          consent.replace('__REV__', revision.slice(0, 12)),
          'text/html; charset=utf-8',
        );
      if (authenticated) {
        res.setHeader('Location', '/__check/');
        return send(res, 303);
      }
      if (req.method !== 'POST' || req.headers.origin !== origin || req.headers['x-pair'] !== 'confirm')
        return send(res, 403);
      used = true;
      res.setHeader(
        'Set-Cookie',
        'xsl_check=' + sid + '; HttpOnly; SameSite=Lax; Path=/; Max-Age=' + Math.ceil(ttl / 1000),
      );
      return send(res, 204);
    }
    if (!authenticated) return send(res, 403, '请用系统相机扫描本机的一次性二维码。');
    if (req.url === '/__check/' && req.method === 'GET')
      return send(
        res,
        200,
        phone
          .replace('__ACTION__', action)
          .replace('__DRAFT__', draft)
          .replaceAll('__REV__', revision.slice(0, 12)),
        'text/html; charset=utf-8',
      );
    if (req.url === '/__check/result' && req.method === 'POST') {
      if (req.headers.origin !== origin || req.headers['x-device-check'] !== action) return send(res, 403);
      try {
        const report = checkReport(await payload(req));
        const time = new Date().toISOString();
        record({ ...report, time, revision });
        return send(res, 200, '已保存至电脑。');
      } catch {
        return send(res, 422, '请确认已在真机测试，选择系统，并为异常项填写备注。');
      }
    }
    if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405);
    if (!/^\/(?!\/)/.test(req.url)) return send(res, 400);
    const headers = {};
    for (const name of ['range', 'accept', 'accept-encoding', 'if-range'])
      if (req.headers[name]) headers[name] = req.headers[name];
    const dst = request(
      {
        hostname: '127.0.0.1',
        port: Number(new URL(upstream).port),
        method: req.method,
        path: req.url,
        headers,
      },
      (r) => {
        res.writeHead(r.statusCode, {
          ...r.headers,
          'x-robots-tag': 'noindex, nofollow',
          'cache-control': 'private, no-store',
          // The portfolio uses same-site referrers to restore the correct reading position.
          'referrer-policy': 'same-origin',
        });
        pipeline(r, res, () => {});
      },
    );
    dst.on('error', () => {
      if (!res.destroyed && !res.headersSent) send(res, 502, '本机预览不可用。');
    });
    res.on('close', () => dst.destroy());
    dst.end();
  });
  origin = await listen(server, ip);
  const timer = setTimeout(close, ttl);
  function close() {
    if (closed) return;
    closed = true;
    clearTimeout(timer);
    server.close();
    server.closeAllConnections();
    onClose();
  }
  const url = origin + '/pair/' + code;
  try {
    const qr = await QRCode.toDataURL(url, { width: 560, margin: 3, errorCorrectionLevel: 'M' });
    return {
      close,
      get state() {
        return { expires, used, qr: used ? null : qr, url: used ? null : url, origin };
      },
    };
  } catch (e) {
    close();
    throw e;
  }
}
