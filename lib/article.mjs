import { readFileSync, existsSync } from 'node:fs';
import catalog from '../content/catalog.json' with { type: 'json' };
import { compile } from './markdown.mjs';
import { chapter } from './routes.mjs';

export function detailsFor(group) {
  return Object.keys(catalog).filter((id) => catalog[id].group === group && id !== 'island');
}
export const articleIDs = ['work', 'writing', 'about'].flatMap(detailsFor);
const text = (value) =>
  value.replace(/<[^>]*>/g, '').replace(
    /&(?:amp|quot|lt|gt|nbsp|#39);/g,
    (s) =>
      ({
        '&amp;': '&',
        '&quot;': '"',
        '&lt;': '<',
        '&gt;': '>',
        '&nbsp;': ' ',
        '&#39;': "'",
      })[s],
  );

// Only trusted local content is compiled. Neither URL parameters nor remote HTML are passed to this reader.
export function readArticle(id) {
  if (!articleIDs.includes(id)) throw Error('No article ' + id);
  const dir = 'content/' + id + '/';
  const media = existsSync(dir + 'visuals.json')
    ? JSON.parse(readFileSync(dir + 'visuals.json', 'utf8'))
    : {};
  const layout = existsSync(dir + 'layout.json')
    ? JSON.parse(readFileSync(dir + 'layout.json', 'utf8'))
    : {};
  let index = 0;
  for (const step of media.flow || []) {
    if (step.section) step.anchor = 'flowsec-' + ++index;
    for (const lang of ['zh', 'en']) {
      if (!step[lang] || /<(?!\/?(?:strong|em|b|br)\s*\/?>)/i.test(step[lang]))
        throw Error('Review flow caption ' + id);
    }
  }
  const result = { media };
  for (const lang of ['zh', 'en']) {
    let body;
    try {
      body = compile(readFileSync(dir + lang + '.md', 'utf8'), id, lang, layout[lang]);
    } catch (err) {
      throw new Error(dir + lang + '.md — ' + err.message, { cause: err });
    }
    if (!body || /<(?:script|object|embed|iframe)\b|\son\w+\s*=|javascript:/i.test(body))
      throw Error('Unexpected content in ' + id + ' ' + lang);
    const toc = Array.from(
      body.matchAll(/<h2\b([^>]*\bid="([^"]+)"[^>]*)>(.*?)<\/h2>/gs),
      ([, attrs, target, label]) => ({
        target,
        key: chapter(target),
        label: text(attrs.match(/data-toc="([^"]+)"/)?.[1] || label).trim(),
      }),
    );
    const bodySections = toc.length;
    for (const step of media.flow || [])
      if (step.anchor) toc.push({ key: step.anchor, target: step.anchor, label: step.section[lang] });
    if (
      new Set(toc.map((t) => t.key)).size !== toc.length ||
      toc.some((t) => !t.label || !/^[\w-]+$/.test(t.key))
    )
      throw Error('Review heading IDs of ' + id);
    const length = text(body).replace(/\s/g, '').length;
    result[lang] = {
      body,
      bodySections,
      toc,
      minutes: Math.max(1, Math.round(length / (lang === 'zh' ? 420 : 1100))),
    };
  }
  if (result.zh.toc.map((t) => t.key).join() !== result.en.toc.map((t) => t.key).join())
    throw Error('Chapter IDs differ across languages in ' + id);
  return result;
}

// Recover bare fragment URLs from the old single-page site. An ambiguous key must never select an arbitrary project.
export function chapterOwners() {
  const owners = Object.create(null);
  for (const id of articleIDs) {
    const doc = readArticle(id);
    for (const lang of ['zh', 'en'])
      for (const { target } of doc[lang].toc) {
        owners[target] = Object.hasOwn(owners, target) && owners[target] !== id ? null : id;
      }
  }
  return owners;
}
