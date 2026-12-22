import catalog from '../content/catalog.json' with { type: 'json' };

// Only the island has a special layout. Adding a normal detail never requires a routing edit.
export const urls = Object.fromEntries(
  Object.entries(catalog).map(([id, entry]) => [
    id,
    id === 'colophon' ? '/colophon/' : '/' + entry.group + '/' + id + '/',
  ]),
);
export const pageUrl = (id) => {
  if (!Object.hasOwn(urls, id)) throw Error('Unknown detail: ' + id);
  return urls[id];
};
export const chapter = (id = '') => id.replace(/-en-(\d+)$/, '-$1');
export const isPlain = (e) => e.button === 0 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey;
