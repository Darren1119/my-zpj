import { execFile } from 'node:child_process';
import { createReadStream } from 'node:fs';
import { readFile, realpath, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    open: { type: 'boolean' },
    candidate: { type: 'boolean' },
    port: { type: 'string' },
  },
});
const portText = values.port ?? positionals[0] ?? process.env.PORT ?? '48736';
if (
  positionals.length > 1 ||
  (positionals.length && values.port !== undefined) ||
  !/^\d+$/.test(portText) ||
  Number(portText) > 65535
) {
  throw new Error('Provide one port from 0 to 65535.');
}

const host = '127.0.0.1';
const project = await realpath(fileURLToPath(new URL('../', import.meta.url)));
const root = path.join(project, values.candidate ? '.releases/candidate/site' : 'out');
if ((await realpath(root)) !== root || !(await stat(root)).isDirectory()) {
  throw new Error('The preview root must be a directory inside the project.');
}

const mimeTypes = new Map(
  Object.entries({
    '.html': 'text/html; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.mjs': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.txt': 'text/plain; charset=utf-8',
    '.rsc': 'text/x-component; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.gif': 'image/gif',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.ico': 'image/x-icon',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.pdf': 'application/pdf',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.wasm': 'application/wasm',
  }),
);
const compressible = new Set(['.html', '.css', '.js', '.mjs', '.txt', '.rsc', '.svg', '.json', '.map']);

function inside(base, candidate) {
  const relative = path.relative(base, candidate);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function requestPath(url) {
  if (!url?.startsWith('/') || url.includes('#')) return null;
  const queryIndex = url.indexOf('?');
  const encoded = queryIndex === -1 ? url : url.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : url.slice(queryIndex);
  let pathname;
  try {
    pathname = decodeURIComponent(encoded);
  } catch {
    return null;
  }
  if (
    pathname.startsWith('//') ||
    /[\\\x00-\x1f\x7f]/.test(pathname) ||
    pathname.split('/').some((segment) => segment === '..' || segment === '.')
  ) {
    return null;
  }
  return { pathname, encoded, query };
}

async function fileInfo(pathname, boundary = root) {
  const candidate = path.resolve(root, `.${pathname}`);
  if (!inside(boundary, candidate)) return null;
  try {
    const file = await realpath(candidate);
    if (!inside(boundary, file)) return null;
    return { file, info: await stat(file) };
  } catch (error) {
    if (['ENOENT', 'ENOTDIR', 'EACCES', 'ELOOP'].includes(error.code)) return null;
    throw error;
  }
}

async function findFile(target) {
  const { pathname, encoded, query } = target;
  const requested = pathname;
  const boundary = root;
  let found = await fileInfo(requested, boundary);
  if (found?.info.isDirectory()) {
    const index = await fileInfo(`${requested.replace(/\/$/, '')}/index.html`, boundary);
    if (!index?.info.isFile()) return null;
    if (!pathname.endsWith('/')) return { redirect: `${encoded}/${query}` };
    found = index;
  } else if (found && requested === pathname && pathname.endsWith('/')) {
    return null;
  } else if (!found && !pathname.endsWith('/') && !path.extname(pathname)) {
    found = await fileInfo(`${requested}.html`, boundary);
  }
  return found?.info.isFile() ? found : null;
}

function sendText(req, res, status, message, extraHeaders = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': Buffer.byteLength(message),
    'Cache-Control': 'no-store',
    ...extraHeaders,
  });
  res.end(req.method === 'HEAD' ? undefined : message);
}

function acceptsGzip(header = '') {
  const encodings = new Map(
    header
      .toLowerCase()
      .split(',')
      .map((entry) => {
        const [name, ...parameters] = entry.trim().split(';');
        const quality = parameters.map((part) => part.trim()).find((part) => part.startsWith('q='));
        return [name.trim(), quality === undefined ? 1 : Number(quality.slice(2))];
      }),
  );
  return (encodings.get('gzip') ?? encodings.get('*') ?? 0) > 0;
}

function byteRange(header, size) {
  if (!header?.startsWith('bytes=') || header.includes(',')) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2]) || size === 0) return false;
  const lengths = BigInt(size);
  const start = match[1] ? BigInt(match[1]) : lengths - BigInt(match[2]);
  const end = match[1] && match[2] ? BigInt(match[2]) : lengths - 1n;
  if (start >= lengths || end < start) return false;
  return { start: Number(start < 0n ? 0n : start), end: Number(end >= lengths ? lengths - 1n : end) };
}

function notModified(headers, etag, modified) {
  if (headers['if-none-match'] !== undefined) {
    return headers['if-none-match'].split(',').some((value) => {
      const tag = value.trim().replace(/^W\//, '');
      return tag === '*' || tag === etag.replace(/^W\//, '');
    });
  }
  const since = Date.parse(headers['if-modified-since']);
  return Number.isFinite(since) && since >= modified;
}

function cacheControl(pathname) {
  if (pathname.startsWith('/_next/static/')) return 'public, max-age=31536000, immutable';
  if (pathname.startsWith('/assets/')) return 'public, max-age=3600';
  return 'public, max-age=0, must-revalidate';
}

async function serve(req, res, target, found) {
  const { file, info } = found;
  const extension = path.extname(file).toLowerCase();
  const modified = Math.floor(info.mtimeMs / 1000) * 1000;
  const etag = `W/"${info.size.toString(16)}-${Math.trunc(info.mtimeMs).toString(16)}"`;
  const canCompress = compressible.has(extension);
  const headers = {
    'Content-Type': mimeTypes.get(extension) ?? 'application/octet-stream',
    'Cache-Control': cacheControl(target.pathname),
    'Last-Modified': new Date(modified).toUTCString(),
    ETag: etag,
    'Accept-Ranges': 'bytes',
  };
  if (canCompress) headers.Vary = 'Accept-Encoding';
  if (notModified(req.headers, etag, modified)) {
    res.writeHead(304, headers);
    return res.end();
  }

  const ifRange = req.headers['if-range'];
  const range =
    req.method === 'GET' && (!ifRange || Date.parse(ifRange) >= modified)
      ? byteRange(req.headers.range, info.size)
      : null;
  if (range === false) {
    return sendText(req, res, 416, 'Range Not Satisfiable\n', { 'Content-Range': `bytes */${info.size}` });
  }
  if (range) {
    headers['Content-Length'] = range.end - range.start + 1;
    headers['Content-Range'] = `bytes ${range.start}-${range.end}/${info.size}`;
    res.writeHead(206, headers);
    return pipeline(createReadStream(file, range), res);
  }
  if (canCompress && acceptsGzip(req.headers['accept-encoding'])) {
    const body = gzipSync(await readFile(file), { level: 6 });
    headers['Content-Encoding'] = 'gzip';
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    return res.end(req.method === 'HEAD' ? undefined : body);
  }
  headers['Content-Length'] = info.size;
  res.writeHead(200, headers);
  if (req.method === 'HEAD') return res.end();
  return pipeline(createReadStream(file), res);
}

const server = createServer(async (req, res) => {
  try {
    const port = server.address().port;
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.headers.host !== `${host}:${port}` && !(port === 80 && req.headers.host === host)) {
      return sendText(req, res, 400, 'Invalid Host\n');
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendText(req, res, 405, 'Method Not Allowed\n', { Allow: 'GET, HEAD' });
    }
    const target = requestPath(req.url);
    if (!target) return sendText(req, res, 400, 'Bad Request\n');
    const found = await findFile(target);
    if (!found) {
      if (req.headers.accept?.includes('text/html')) {
        const missing = await fileInfo('/404.html');
        if (missing)
          return sendText(req, res, 404, await readFile(missing.file, 'utf8'), {
            'Content-Type': 'text/html; charset=utf-8',
          });
      }
      return sendText(req, res, 404, 'Not Found\n');
    }
    if (found.redirect) {
      res.writeHead(308, { Location: found.redirect, 'Cache-Control': 'no-store' });
      return res.end();
    }
    await serve(req, res, target, found);
  } catch (error) {
    if (res.destroyed) return;
    if (res.headersSent) return res.destroy(error);
    sendText(req, res, 500, 'Internal Server Error\n');
  }
});

server.on('error', (error) => {
  console.error(`Preview failed: ${error.code ?? error.message}`);
  process.exitCode = 1;
});
server.listen(Number(portText), host, () => {
  const url = `http://${host}:${server.address().port}/`;
  console.log(url);
  if (values.open && process.platform === 'darwin') {
    execFile('open', [url], (error) => {
      if (error) console.error(`Could not open ${url}: ${error.message}`);
    });
  }
});
