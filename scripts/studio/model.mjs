import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import sharp from 'sharp';
import { sourceFingerprint } from '../source.mjs';
import { pinSections } from './sections.mjs';
import { compile } from '../../lib/markdown.mjs';
import { file, state, readJson, writeJson, exclusive, snapshot, compileIn } from '../staging.mjs';

const draftDir = path.join(state, 'drafts'),
  mediaDir = path.join(state, 'media');
const archived = path.join(state, 'draft-archive');
const journal = path.join(state, 'undo.json');
const langPair = ['zh', 'en'];
const hash = (v) => createHash('sha256').update(v).digest('hex');
const plain = (v) => (typeof v === 'string' ? v.trim() : '');
function requireValue(condition, text) {
  if (!condition) throw Error(text);
}
export function slug(id) {
  requireValue(
    typeof id === 'string' &&
      /^[a-z][a-z0-9-]{0,68}$/.test(id) &&
      ![
        'constructor',
        'prototype',
        'home',
        'human',
        'archive',
        'signal',
        'island',
        'new',
        'undefined',
        'index',
      ].includes(id),
    '网址短名请用小写字母开头，只使用英文、数字和连字符。',
  );
  return id;
}
function library() {
  const home = readJson(file('content/home.json')),
    catalog = readJson(file('content/catalog.json'));
  return { home, catalog };
}
function current(id) {
  const { catalog, home } = library();
  const entry = catalog[id];
  if (!entry) return null;
  const section = home.groups.findIndex((g) => g.items.some((i) => i.id === id));
  const folder = home.folders.findIndex((g) => g.cards.some((i) => i.id === id));
  const item = home.groups[section]?.items.find((i) => i.id === id);
  const card = home.folders[folder]?.cards.find((i) => i.id === id);
  const body = Object.fromEntries(
    langPair.map((l) => [l, fs.readFileSync(file('content', id, l + '.md'), 'utf8')]),
  );
  const record = {
    id,
    group: entry.group,
    title: entry.title,
    section,
    folder,
    featured: item?.featured ?? false,
    body,
    cover: card?.source || '',
    caption: card?.caption || { zh: '', en: '' },
  };
  return { ...record, revision: hash(JSON.stringify(record)) };
}
export function listing() {
  const { catalog, home } = library();
  const ids = [
    ...home.groups.flatMap((g) => g.items.map((i) => i.id)),
    ...home.folders.flatMap((g) => g.cards.map((i) => i.id).filter((id) => id && id !== 'island')),
    'colophon',
  ];
  const entries = ids.map((id) => ({ id, title: catalog[id].title.zh, group: catalog[id].group }));
  const drafts = fs.existsSync(draftDir)
    ? fs
        .readdirSync(draftDir)
        .filter((f) => f.endsWith('.json'))
        .map((n) => readJson(path.join(draftDir, n)))
    : [];
  for (const d of drafts) {
    let e = entries.find((a) => a.id === d.id);
    if (!e) {
      e = { id: d.id, title: d.title.zh || d.id, group: d.group };
      entries.unshift(e);
    }
    e.draft = true;
  }
  const archive = fs.existsSync(archived)
    ? fs
        .readdirSync(archived)
        .filter((n) => /^[0-9a-f-]{36}\.json$/.test(n))
        .map((n) => {
          const d = readJson(path.join(archived, n));
          return {
            key: n.slice(0, -5),
            id: d.id,
            title: d.title.zh || d.title.en || d.id,
            archivedAt: d.archivedAt,
          };
        })
        .sort((a, b) => b.archivedAt - a.archivedAt)
    : [];
  return {
    entries,
    archive,
    groups: home.groups.map((g) => g.label.zh),
    folders: home.folders.map((f) => f.label.zh),
    undo: fs.existsSync(journal) ? readJson(journal) : null,
  };
}
export function get(id, original = false) {
  slug(id);
  const draft = path.join(draftDir, id + '.json');
  if (!original && fs.existsSync(draft)) return readJson(draft);
  return current(id);
}
export function archiveDraft({ id, draftVersion }) {
  slug(id);
  const name = path.join(draftDir, id + '.json'),
    current = get(id);
  requireValue(!!draftVersion && current?.draftVersion === draftVersion, '草稿已更新，请重新打开。');
  const key = randomUUID();
  writeJson(path.join(archived, key + '.json'), { ...current, archivedAt: Date.now() });
  fs.unlinkSync(name);
  return { id, key };
}
export function restoreDraft({ key }) {
  requireValue(typeof key === 'string' && /^[0-9a-f-]{36}$/.test(key), '没有这份归档。');
  const src = path.join(archived, key + '.json');
  const { archivedAt, ...doc } = readJson(src);
  slug(doc.id);
  requireValue(!fs.existsSync(path.join(draftDir, doc.id + '.json')), '此条目已有草稿，请先归档当前草稿。');
  const fresh = current(doc.id);
  requireValue(
    (fresh?.revision || '') === (doc.revision || ''),
    '这条内容已有新版。为避免覆盖，请打开归档查看副本。',
  );
  const restored = { ...doc, draftVersion: randomUUID() };
  writeJson(path.join(draftDir, doc.id + '.json'), restored);
  fs.unlinkSync(src);
  return restored;
}
export function archivedText({ key }) {
  requireValue(typeof key === 'string' && /^[0-9a-f-]{36}$/.test(key), '无效的归档标识');
  const d = readJson(path.join(archived, key + '.json'));
  return { id: d.id, title: d.title, body: d.body };
}
export function render({ id, lang, text }) {
  if (id) slug(id);
  requireValue(
    langPair.includes(lang) && typeof text === 'string' && text.length < 300000,
    '无效的语言或正文过长',
  );
  const template = id && file('content', id, 'layout.json');
  const layout = template && fs.existsSync(template) ? readJson(template)[lang] : undefined;
  return compile(text, id || 'sample', lang, layout);
}
function validate(d, ready) {
  slug(d.id);
  const old = current(d.id);
  requireValue(
    old ? old.revision === d.revision : !d.revision,
    '同名内容已存在或已更新，请重新载入后再操作。',
  );
  requireValue(
    old ? d.group === old.group : ['work', 'writing'].includes(d.group),
    '不能改变已有内容的网址类型。',
  );
  const prior = get(d.id);
  requireValue(
    (d.draftVersion || '') === (prior?.draftVersion || ''),
    '另一窗口已经修改了草稿。请先复制当前文字，再刷新。',
  );
  for (const l of langPair) {
    requireValue(
      typeof d.title?.[l] === 'string' &&
        d.title[l].length <= 180 &&
        typeof d.body?.[l] === 'string' &&
        d.body[l].length < 300000,
      '请检查标题和正文长度。',
    );
    if (ready) {
      requireValue(plain(d.title[l]) && plain(d.body[l]), '生成本地版前请写完中英文标题与正文。');
      render({ id: d.id, lang: l, text: d.body[l] });
    }
  }
  const { home } = library();
  if (d.group === 'writing')
    requireValue(
      Number.isInteger(d.section) && home.groups[d.section] && typeof d.featured === 'boolean',
      '请选择文章栏目。',
    );
  if (d.group === 'work') {
    requireValue(Number.isInteger(d.folder) && home.folders[d.folder], '请指定作品文件夹。');
    requireValue(!old || d.folder === old.folder, '现有作品请保留原文件夹。');
    if (ready && !old)
      requireValue(/^\/assets\/images\/editor\/[0-9a-f]{64}\.webp$/.test(d.cover), '新作品请先选择封面。');
  }
  return old;
}
export function saveConflict(doc) {
  slug(doc.id);
  const key = randomUUID();
  for (const l of langPair)
    requireValue(
      typeof doc.title?.[l] === 'string' && typeof doc.body?.[l] === 'string',
      '无法归档空白稿件。',
    );
  writeJson(path.join(archived, key + '.json'), { ...doc, archivedAt: Date.now(), reason: 'conflict' });
  return { key };
}
export function saveDraft(doc) {
  validate(doc, false);
  const version = randomUUID();
  writeJson(path.join(draftDir, doc.id + '.json'), { ...doc, draftVersion: version });
  return { draftVersion: version };
}
export async function upload(buf) {
  const image = sharp(buf, { limitInputPixels: 35000000, failOn: 'error' });
  const meta = await image.metadata();
  requireValue(
    ['jpeg', 'png', 'webp', 'avif', 'heif'].includes(meta.format) && !meta.pages,
    '请选择静态 JPG、PNG、WebP 或 AVIF 图片。',
  );
  const data = await image
    .rotate()
    .resize({ width: 2200, height: 3000, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 88 })
    .toBuffer();
  const name = hash(data) + '.webp';
  fs.mkdirSync(mediaDir, { recursive: true });
  fs.writeFileSync(path.join(mediaDir, name), data);
  return { url: '/assets/images/editor/' + name };
}
const keyFor = (url) => path.basename(url);
export function imageFor(url) {
  if (!/^\/assets\/images\/editor\/[a-f0-9]{64}\.webp$/.test(url)) return null;
  const local = path.join(mediaDir, keyFor(url));
  return fs.existsSync(local) ? local : file('public', url);
}
async function writeSource(dir, d, old) {
  const loc = (...paths) => path.join(dir, ...paths);
  const { catalog, home } = library();
  const entry = catalog[d.id] ?? {
    group: d.group,
    tag: d.group === 'work' ? { zh: '作品', en: 'Work' } : { zh: '研究与写作', en: 'Research & writing' },
    meta: [],
  };
  entry.title = Object.fromEntries(langPair.map((l) => [l, d.title[l].trim()]));
  catalog[d.id] = entry;
  const indexPath = loc('content', 'indexes.json'),
    indexes = readJson(indexPath);
  for (const page of Object.values(indexes))
    for (const card of page.cards.filter((c) => c.id === d.id))
      for (const l of langPair) if (old && old.title[l] === card.title[l]) card.title[l] = entry.title[l];
  writeJson(indexPath, indexes);
  if (d.group === 'writing') {
    let offset = home.groups[d.section].items.findIndex((i) => i.id === d.id);
    for (const g of home.groups) g.items = g.items.filter((i) => i.id !== d.id);
    home.groups[d.section].items.splice(Math.max(0, offset), 0, { id: d.id, featured: d.featured });
  } else if (d.group === 'work') {
    const folder = home.folders[d.folder];
    let card = folder.cards.find((i) => i.id === d.id);
    if (!card) {
      card = { id: d.id };
      const at = folder.cards.findIndex((i) => i.external);
      folder.cards.splice(at < 0 ? folder.cards.length : at, 0, card);
    }
    card.caption = Object.fromEntries(langPair.map((l) => [l, plain(d.caption?.[l]) || entry.title[l]]));
    if (card.thumb && old && JSON.stringify(old.caption) !== JSON.stringify(card.caption))
      card.thumb.alt = card.caption;
    if (d.cover !== old?.cover) {
      const src = imageFor(d.cover);
      requireValue(src && fs.existsSync(src), '请重新上传作品封面。');
      const { width, height } = await sharp(src).metadata();
      card.source = d.cover;
      card.large = { src: d.cover, width, height };
      card.thumb = { ...card.large, alt: card.caption };
    }
  }
  writeJson(loc('content/home.json'), home);
  writeJson(loc('content/catalog.json'), catalog);
  fs.mkdirSync(loc('content', d.id), { recursive: true });
  for (const l of langPair) fs.writeFileSync(loc('content', d.id, l + '.md'), d.body[l].trim() + '\n');
  const additions = new Set();
  for (const str of [d.cover || '', ...Object.values(d.body)]) {
    for (const [url] of str.matchAll(/\/assets\/images\/editor\/[0-9a-f]{64}\.webp/g)) {
      const to = loc('public', url);
      if (fs.existsSync(to)) continue;
      const from = imageFor(url);
      requireValue(fs.existsSync(from), '找不到插图，请重新选择。');
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      additions.add('public' + url);
    }
  }
  return [...additions];
}

// Only exchange files after the isolated build and resource checks succeeded.
// The rollback copy includes sources, added media and the exact prior static export.
const backup = (f) => path.join(state, 'history', f);
function swapTree(dir, keys, dest, checkFault = false) {
  const changed = [];
  try {
    for (const key of keys) {
      const source = path.join(dir, key),
        target = file(key),
        prior = path.join(dest, key);
      fs.mkdirSync(path.dirname(prior), { recursive: true });
      fs.mkdirSync(path.dirname(target), { recursive: true });
      if (fs.existsSync(target)) fs.renameSync(target, prior);
      changed.push([source, target, prior]);
      if (fs.existsSync(source)) fs.renameSync(source, target);
      if (checkFault && key === 'out') throw Error('模拟切换后健康检查失败');
    }
  } catch (err) {
    for (const [source, target, prior] of changed.reverse()) {
      if (fs.existsSync(target)) fs.renameSync(target, source);
      if (fs.existsSync(prior)) fs.renameSync(prior, target);
    }
    throw err;
  }
}
export function apply(d, simulateFailure = false) {
  return exclusive(async () => {
    const prev = validate(d, true);
    d = { ...d, body: pinSections(d.id, d.body, prev?.body) };
    const older = fs.existsSync(journal) ? readJson(journal) : null;
    const temp = fs.mkdtempSync(path.join(state, 'edit-'));
    try {
      const base = sourceFingerprint(file());
      snapshot(temp);
      const media = await writeSource(temp, d, prev);
      await compileIn(temp);
      validate(d, true);
      requireValue(base === sourceFingerprint(file()), '构建期间其他文件发生了改变，请刷新后再试。');
      const keys = ['content', ...media, 'out'];
      const name = randomUUID();
      const undo = { id: d.id, name, keys, expected: sourceFingerprint(temp) };
      const folder = backup(name);
      swapTree(temp, keys, folder, simulateFailure);
      try {
        writeJson(journal, undo);
      } catch (e) {
        swapTree(folder, keys, temp);
        throw e;
      }
      const draft = path.join(draftDir, d.id + '.json');
      if (fs.existsSync(draft)) fs.renameSync(draft, path.join(folder, 'draft.json'));
      if (older) retireExport(older.name);
      return {
        item: current(d.id),
        url: d.group === 'about' ? '/colophon/' : '/' + d.group + '/' + d.id + '/',
      };
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  });
}
// Keep just one complete static export. Earlier text snapshots remain available.
function retireExport(name) {
  if (!/^[0-9a-f-]{36}$/.test(name)) return;
  const prior = path.join(backup(name), 'out');
  try {
    const stat = fs.lstatSync(prior, { throwIfNoEntry: false });
    if (stat?.isDirectory() && fs.existsSync(path.join(prior, 'index.html')))
      fs.rmSync(prior, { recursive: true });
  } catch (e) {
    console.warn('Could not prune generated export in ' + name, e.code);
  }
}
export function undo({ expected } = {}) {
  return exclusive(async () => {
    requireValue(fs.existsSync(journal), '没有可撤销的本地应用。');
    const last = readJson(journal);
    if (expected) requireValue(expected === last.name, '撤销目标已变更，请先刷新。');
    requireValue(
      last.expected === sourceFingerprint(file()),
      '源文件已有其他修改，已停止还原以保护您的工作。',
    );
    const dir = backup(last.name);
    requireValue(
      fs.existsSync(path.join(dir, 'content/catalog.json')) &&
        fs.existsSync(path.join(dir, 'out/index.html')),
      '无法找到完整的还原点。',
    );
    const restoreCopy = current(last.id);
    const archiveName = randomUUID();
    const next = backup(archiveName);
    swapTree(dir, last.keys, next);
    const archiveKey = randomUUID();
    const saved = path.join(archived, archiveKey + '.json');
    try {
      const previous = current(last.id);
      writeJson(saved, {
        ...restoreCopy,
        revision: previous?.revision ?? null,
        archivedAt: Date.now(),
        reason: 'undo',
      });
      fs.renameSync(journal, path.join(next, 'undone.json'));
    } catch (e) {
      swapTree(next, last.keys, dir);
      throw e;
    }
    retireExport(archiveName);
    return { id: last.id, archiveKey };
  });
}
