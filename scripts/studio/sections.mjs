import { Lexer } from 'marked';
import { chapter } from '../../lib/routes.mjs';

// Capture the token ranges so fenced code samples never gain a real bookmark.
function collect(markdown) {
  const source = markdown.replace(/\r\n?/g, '\n');
  let cursor = 0;
  const headings = [];
  for (const t of Lexer.lex(source)) {
    const index = source.indexOf(t.raw, cursor);
    if (index === -1) throw Error('无法定位段落，请检查 Markdown 格式。');
    cursor = index + t.raw.length;
    if (t.type !== 'heading' || t.depth !== 2) continue;
    const match = /\s+\{#([\w-]+)\}$/.exec(t.text.trim());
    headings.push({ start: index, end: cursor, raw: t.raw, text: t.text.trim(), id: match?.[1] });
  }
  return { source, headings };
}
export function pinSections(id, body, old = {}) {
  const docs = ['zh', 'en'].map((l) => collect(body[l]));
  const used = new Set();
  for (const doc of [...docs, ...Object.values(old).map(collect)]) {
    for (const h of doc.headings) if (h.id) used.add(chapter(h.id));
  }
  if (docs[0].headings.length !== docs[1].headings.length)
    throw Error('Chapter IDs differ across languages in ' + id);
  const counter = new Set();
  let n = 0;
  for (let i = 0; i < docs[0].headings.length; i++) {
    const a = docs[0].headings[i],
      b = docs[1].headings[i];
    const supplied = chapter(a.id || b.id);
    if (a.id && b.id && chapter(a.id) !== chapter(b.id))
      throw Error('Chapter IDs differ across languages in ' + id);
    if (supplied === '-') {
      if (a.id !== b.id) throw Error('两种语言的标题需要对应。');
      continue;
    }
    let key = supplied;
    if (!key)
      do {
        key = id + '-' + String(++n).padStart(2, '0');
      } while (used.has(key));
    if (counter.has(key)) throw Error('重复章节编号 ' + key);
    counter.add(key);
    used.add(key);
    if (!a.id) a.assign = key;
    if (!b.id) b.assign = key;
  }
  function pinned(doc) {
    let result = doc.source;
    for (const h of doc.headings.reverse()) {
      if (!h.assign) continue;
      const lines = h.raw.match(/\n*$/)[0];
      const value = '## ' + h.text + ' {#' + h.assign + '}' + lines;
      result = result.slice(0, h.start) + value + result.slice(h.end);
    }
    return result;
  }
  return { zh: pinned(docs[0]), en: pinned(docs[1]) };
}
