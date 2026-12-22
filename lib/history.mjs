import { chapter } from './routes.mjs';

// Keep the snapshot on the exact history entry, not in one shared "last page" slot.
export const view = () => (typeof window === 'undefined' ? {} : window.history.state?.xslView || {});
export function remember(patch) {
  history.replaceState({ ...history.state, xslView: { ...view(), ...patch } }, '');
}
// An old hash redirect has a same-site referrer too. Only a link followed in this tab
// establishes a parent. When storage is unavailable the safe fallback is the site index.
const pendingKey = 'xsl-pending-link';
export function markLink(link) {
  try {
    sessionStorage.setItem(
      pendingKey,
      JSON.stringify({ from: location.pathname, to: link.pathname, at: Date.now() }),
    );
  } catch {}
}
export function returnHere() {
  if (view().parent !== undefined) return view().parent;
  try {
    const entry = JSON.parse(sessionStorage.getItem(pendingKey));
    sessionStorage.removeItem(pendingKey);
    if (!entry || entry.to !== location.pathname || Date.now() - entry.at > 60000 || history.length < 2)
      return false;
    const source = new URL(document.referrer);
    return source.origin === location.origin && source.pathname === entry.from;
  } catch {
    return false;
  }
}
export function anchorAtTop() {
  const list = [...document.querySelectorAll('#detail-content h2[id]')];
  return list.filter((h) => h.getBoundingClientRect().top <= 105).pop();
}
export function storePosition(lang) {
  const top = anchorAtTop();
  const point = {
    y: scrollY,
    id: top ? chapter(top.id) : null,
    offset: top?.getBoundingClientRect().top || 0,
    open: [...document.querySelectorAll('#detail-content details')].map((d) => d.open),
  };
  remember({ y: scrollY, reading: { ...view().reading, [lang]: point } });
}
export function findChapter(slug) {
  return [...document.querySelectorAll('#detail-content h2[id]')].find(
    (h) => chapter(h.id) === chapter(slug),
  );
}
export function jump(el, focus = false) {
  if (!el) return;
  if (focus) {
    el.tabIndex = -1;
    el.focus({ preventScroll: true });
  }
  el.scrollIntoView({ block: 'start', behavior: 'instant' });
}
export function restore(lang, change = false, resume = false) {
  const v = view(),
    point = v.reading?.[lang];
  const hash = location.hash.slice(1);
  if (
    point &&
    (change || resume || performance.getEntriesByType('navigation')[0]?.type === 'back_forward')
  ) {
    document.querySelectorAll('#detail-content details').forEach((d, i) => {
      if (i < point.open.length) d.open = point.open[i];
    });
    const el = point.id && findChapter(point.id);
    scrollTo({
      top: el ? scrollY + el.getBoundingClientRect().top - point.offset : point.y,
      behavior: 'instant',
    });
    if (change && el && hash !== point.id) history.replaceState(history.state, '', '#' + point.id);
  } else if (hash && !(change && location.pathname === '/')) {
    const heading = findChapter(hash);
    jump(heading || document.getElementById(hash), !!heading);
  } else if (v.y !== undefined && !change) scrollTo({ top: v.y, behavior: 'instant' });
  if (v.focus) document.getElementById(v.focus)?.focus({ preventScroll: true });
}
