const catalog = require('../content/catalog.json');
function localOrigin(name, defaultPort) {
  const raw = process.env[name] ?? 'http://127.0.0.1:' + defaultPort;
  const port = /^http:\/\/127\.0\.0\.1:(\d+)\/?$/.exec(raw)?.[1];
  if (!port || +port < 1 || +port > 65535) {
    throw new Error(name + ' must be http://127.0.0.1:PORT');
  }
  return new URL(raw).origin;
}
const origin = localOrigin('ORIGIN', 48736);
const routes = Object.fromEntries(
  Object.entries(catalog).map(([id, v]) => [
    id,
    id === 'colophon' ? '/colophon/' : '/' + v.group + '/' + id + '/',
  ]),
);
const all = { home: '/', archive: '/archive/', signal: '/signal/', human: '/human/', ...routes };
module.exports = { catalog, routes, all, origin, localOrigin };
