'use strict';
const $ = (id) => document.getElementById(id),
  all = (q) => Array.from(document.querySelectorAll(q));
const token = document.querySelector('[name="studio-token"]').content;
const preview = $('site').origin;
let data,
  doc,
  lang = 'zh',
  busy = false,
  dirty = false,
  renderId = 0,
  delay,
  coverUpload = false;
const keyOK = (id) => /^[a-z][a-z0-9-]{0,68}$/.test(id);
function note(message, error = false) {
  $('results').dataset.fail = String(error);
  $('status').textContent = message;
}
async function api(action, payload = {}) {
  const image = action === 'upload';
  const res = await fetch('/' + action, {
    method: 'POST',
    headers: { 'X-Studio': token, 'Content-Type': image ? 'application/octet-stream' : 'application/json' },
    body: image ? payload : JSON.stringify(payload),
  });
  const result = await res.json();
  if (!res.ok) {
    if (result.conflict && ['save', 'apply'].includes(action)) $('keepCopy').hidden = false;
    throw Error(result.error || '本机连接失败，请重新打开编辑器。');
  }
  return result;
}
function showMode(mode) {
  $('panes').dataset.mode = mode;
  all('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
}
function paintList() {
  const root = $('library'),
    query = $('search').value.trim().toLowerCase();
  root.replaceChildren();
  for (const [key, label] of [
    ['writing', '文章'],
    ['work', '作品'],
    ['about', '关于'],
  ]) {
    const entries = data.entries.filter(
      (e) => e.group === key && (e.id + ' ' + e.title).toLowerCase().includes(query),
    );
    if (!entries.length) continue;
    const title = document.createElement('h2');
    title.textContent = label + '　' + entries.length;
    root.append(title);
    for (const e of entries) {
      const b = document.createElement('button');
      b.dataset.id = e.id;
      b.title = e.title;
      b.setAttribute('aria-current', String(doc?.id === e.id));
      if (e.draft) {
        const em = document.createElement('em');
        em.textContent = '草稿';
        b.append(em);
      }
      b.append(document.createTextNode(e.title));
      b.onclick = () => select(e.id);
      root.append(b);
    }
  }
  if (!root.childElementCount) root.textContent = '没有匹配项';
  $('undo').hidden = !data.undo;
  $('archives').hidden = !data.archive.length;
  $('archiveList').replaceChildren();
  for (const a of data.archive) {
    const item = document.createElement('div');
    const name = document.createElement('b');
    name.textContent = a.title;
    const see = document.createElement('button');
    see.textContent = '查看副本';
    see.onclick = async () => {
      try {
        const copy = await api('archivedText', { key: a.key });
        $('archiveReadTitle').textContent = copy.id + ' · 归档副本';
        $('archiveText').value = [copy.title.zh, copy.body.zh, copy.title.en, copy.body.en].join('\n\n');
        $('archiveReader').showModal();
      } catch (e) {
        note(e.message, true);
      }
    };
    const back = document.createElement('button');
    back.textContent = '恢复草稿';
    back.onclick = () => {
      if (!safeToLeave()) return;
      task(async () => {
        const revived = await api('restoreDraft', { key: a.key });
        data = await api('listing');
        display(revived);
        note('已恢复本机草稿，预览未变。');
      });
    };
    item.append(name, see, back);
    $('archiveList').append(item);
  }
}
function updateKind() {
  const work = doc.group === 'work',
    writing = doc.group === 'writing';
  $('folderBox').hidden = $('coverBox').hidden = !work;
  $('sectionBox').hidden = $('featuredBox').hidden = !writing;
  $('coverNote').textContent = doc.cover ? '已有封面' : doc.revision ? '文字封面' : '新作品需要封面';
}
function language(next) {
  lang = next;
  all('[data-lang]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
  $('title').value = doc.title[lang];
  $('body').value = doc.body[lang];
  $('caption').value = doc.caption?.[lang] || '';
  $('title').placeholder = lang === 'zh' ? '写一个标题' : 'Title in English';
  $('body').placeholder =
    lang === 'zh'
      ? '直接输入正文，段落之间留一行。'
      : 'Write in English. Leave a blank line between paragraphs.';
  $('body').scrollTop = $('render').scrollTop = 0;
  schedule();
}
// The preview pane can be much narrower than the window in split view.
function fitDiagrams(root) {
  const media = $('render').clientWidth < 720 ? 'all' : 'not all';
  for (const source of root.querySelectorAll('.team-ai-figure source')) {
    if (source.media !== media) source.media = media;
  }
}
new ResizeObserver(() => fitDiagrams($('render'))).observe($('render'));

function schedule() {
  const current = ++renderId;
  clearTimeout(delay);
  const count =
    lang === 'zh'
      ? doc.body.zh.replace(/\s/g, '').length + ' 字'
      : doc.body.en.trim().split(/\s+/).filter(Boolean).length + ' words';
  $('counts').textContent = count + ' · ' + (doc.body[lang].match(/^##\s/gm) || []).length + ' 个章节';
  delay = setTimeout(async () => {
    const reader = $('render');
    if (!doc.body[lang].trim()) {
      reader.textContent = '输入正文后，排版会显示在这里。';
      return;
    }
    try {
      const { html } = await api('render', { id: keyOK(doc.id) ? doc.id : '', lang, text: doc.body[lang] });
      if (current !== renderId) return;
      const template = document.createElement('template');
      template.innerHTML = html;
      for (const a of template.content.querySelectorAll('a,button,video')) {
        a.removeAttribute('href');
        a.tabIndex = -1;
        a.setAttribute('aria-disabled', 'true');
      }
      for (const el of template.content.querySelectorAll('[src], [poster], [srcset]')) {
        const variant = el.getAttribute('srcset');
        el.removeAttribute('srcset');
        if (el.matches('.team-ai-figure source') && /^\/assets\/images\/[\w/-]+\.svg$/.test(variant))
          el.srcset = preview + variant;
        for (const field of ['src', 'poster']) {
          const url = el.getAttribute(field);
          if (url?.startsWith('/assets/') && !url.startsWith('/assets/images/editor/'))
            el.setAttribute(field, preview + url);
        }
      }
      fitDiagrams(template.content);
      const y = reader.scrollTop;
      reader.replaceChildren(template.content);
      reader.scrollTop = y;
    } catch (e) {
      if (current === renderId) reader.textContent = e.message;
    }
  }, 180);
}
function changed() {
  dirty = true;
  note(innerWidth > 820 ? '尚未保存　·　⌘ S 保存本机草稿' : '当前修改尚未保存');
  doc.id = $('slug').value.trim();
  doc.group = $('kind').value;
  doc.title[lang] = $('title').value;
  doc.body[lang] = $('body').value;
  doc.caption ??= { zh: '', en: '' };
  doc.caption[lang] = $('caption').value;
  doc.featured = $('featured').checked;
  doc.section = Number($('section').value);
  doc.folder = Number($('folder').value);
  if (doc.group !== 'work') doc.folder = -1;
  if (doc.group !== 'writing') doc.section = -1;
  updateKind();
  schedule();
}
function display(entry) {
  if (!entry) throw Error('这份草稿已在另一窗口归档，请刷新。');
  doc = entry;
  dirty = false;
  $('keepCopy').hidden = true;
  const saved = Boolean(doc.revision || doc.draftVersion);
  $('kind').value = doc.group;
  $('slug').value = doc.id;
  $('kind').disabled = $('slug').disabled = saved;
  $('featured').checked = doc.featured;
  $('section').value = Math.max(0, doc.section);
  $('folder').value = Math.max(0, doc.folder);
  $('folder').disabled = !!doc.revision;
  $('archive').hidden = !doc.draftVersion;
  $('open').hidden = !doc.revision;
  if (doc.revision)
    $('open').href =
      preview + (doc.group === 'about' ? '/colophon/' : '/' + doc.group + '/' + doc.id + '/');
  note(
    doc.draftVersion
      ? '已载入本机草稿'
      : doc.revision
        ? '正在编辑本机副本，线上内容不受影响'
        : '新建内容 · 可先保存单语草稿',
  );
  updateKind();
  language('zh');
  paintList();
}
function blank() {
  return {
    id: '',
    title: { zh: '', en: '' },
    body: { zh: '', en: '' },
    caption: { zh: '', en: '' },
    cover: '',
    group: 'writing',
    folder: -1,
    section: 0,
    featured: false,
  };
}
function safeToLeave() {
  return !dirty || confirm('当前修改还没保存，确定放弃这次修改吗？');
}
async function task(fn) {
  if (busy) return;
  busy = true;
  document.querySelector('main').inert = true;
  for (const id of ['save', 'apply', 'undo', 'create']) $(id).disabled = true;
  try {
    await fn();
  } catch (e) {
    note(e.message, true);
  } finally {
    document.querySelector('main').inert = false;
    busy = false;
    for (const id of ['save', 'apply', 'undo', 'create']) $(id).disabled = false;
  }
}
async function select(id) {
  if (busy || !safeToLeave()) return;
  await task(async () => display(id ? await api('get', { id }) : blank()));
  if (!id) $('slug').focus();
  if (!id && innerWidth <= 820) showMode('edit');
}
function persist(action) {
  task(async () => {
    if (!keyOK(doc.id)) throw Error('请先填写小写英文网址短名，可带数字和连字符。');
    note(action === 'apply' ? '正在检查双语正文、插图和旧网址，通过后将更新本机预览…' : '正在保存草稿…');
    const res = await api(action, doc);
    dirty = false;
    if (action === 'save') doc.draftVersion = res.draftVersion;
    else doc = res.item;
    data = await api('listing');
    const keep = lang,
      y = $('body').scrollTop,
      pos = $('body').selectionStart;
    display(doc);
    language(keep);
    $('body').scrollTop = y;
    $('body').setSelectionRange(pos, pos);
    note(action === 'apply' ? '本机预览已更新，线上没有变化。' : '草稿已保存到这台电脑，未改变预览。');
  });
}
function insert(prefix, placeholder, suffix) {
  const area = $('body'),
    start = area.selectionStart,
    end = area.selectionEnd;
  const sample = area.value.slice(start, end) || placeholder;
  area.setRangeText(prefix + sample + suffix, start, end, 'end');
  area.focus();
  area.setSelectionRange(start + prefix.length, start + prefix.length + sample.length);
  changed();
}
$('heading').onclick = () => insert('\n\n## ', lang === 'zh' ? '章节标题' : 'Section title', '\n\n');
$('bold').onclick = () => insert('**', lang === 'zh' ? '强调文字' : 'Emphasis', '**');
$('list').onclick = () => insert('\n\n- ', lang === 'zh' ? '列表内容' : 'List item', '\n\n');
function chooseImage(cover) {
  coverUpload = cover;
  $('imageFile').click();
}
$('coverBtn').onclick = () => chooseImage(true);
$('addImage').onclick = () => chooseImage(false);
$('imageFile').onchange = () => {
  const image = $('imageFile').files[0];
  $('imageFile').value = '';
  if (!image) return;
  task(async () => {
    note('正在本机处理图片…');
    const { url } = await api('upload', image);
    if (coverUpload) {
      doc.cover = url;
      changed();
    } else insert('\n\n![', lang === 'zh' ? '图片说明' : 'Image description', '](' + url + ')\n\n');
    note(coverUpload ? '已选择封面，请保存草稿。' : '已插入本机图片，请填写方括号里的说明。');
  });
};
window.onbeforeunload = (e) => {
  if (dirty || busy) {
    e.preventDefault();
    e.returnValue = '';
  }
};
window.addEventListener('keydown', (e) => {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (!busy) persist('save');
  }
});
$('keepCopy').onclick = () =>
  task(async () => {
    await api('saveConflict', doc);
    data = await api('listing');
    display((await api('get', { id: doc.id })) || blank());
    $('archives').open = true;
    note('你的修改已另存到归档，当前显示的是最新版本。');
  });
$('dismiss').onclick = () => $('archiveReader').close();
$('archive').onclick = () => {
  if (!doc.draftVersion) return;
  if (dirty) {
    note('还有未保存的修改，请先保存草稿再归档。', true);
    return;
  }
  task(async () => {
    const id = doc.id;
    await api('archiveDraft', { id, draftVersion: doc.draftVersion });
    data = await api('listing');
    display((await api('get', { id })) || blank());
    note('草稿已归档。可从内容库的归档列表恢复。');
  });
};
$('undo').onclick = () => {
  if (!safeToLeave() || !confirm('将恢复应用「' + data.undo.id + '」之前的本机内容和预览。确定撤销吗？'))
    return;
  task(async () => {
    await api('undo', { expected: data.undo.name });
    data = await api('listing');
    display(await api('get', { id: data.entries[0].id }));
    note('已恢复上一份本机内容，撤销的稿件可在归档中找回。');
  });
};
$('save').onclick = () => persist('save');
$('apply').onclick = () => persist('apply');
$('create').onclick = () => select(null);
$('search').oninput = () => paintList();
for (const id of ['kind', 'slug', 'section', 'folder', 'featured', 'title', 'body', 'caption'])
  $(id).oninput = changed;
all('[data-lang]').forEach((b) => (b.onclick = () => language(b.dataset.lang)));
all('[data-mode]').forEach((b) => (b.onclick = () => showMode(b.dataset.mode)));
if (innerWidth <= 820) showMode('edit');
task(async () => {
  data = await api('listing');
  for (const [index, label] of data.groups.entries()) $('section').add(new Option(label, index));
  for (const [index, label] of data.folders.entries()) $('folder').add(new Option(label, index));
  display(await api('get', { id: data.entries[0].id }));
});
