import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../lib/markdown.mjs';
import { readArticle, articleIDs, chapterOwners } from '../lib/article.mjs';
import { readFileSync } from 'node:fs';
import { slug } from '../scripts/studio/model.mjs';
import { pageUrl } from '../lib/routes.mjs';

test('中文标点前后的粗体和显式章节编号', () => {
  const s = compile(
    '## 第一章 {#trial-01}\n\n材料中的**“OK”手势**，有歧义。**中文。**紧接正文。',
    'trial',
    'zh',
  );
  assert(s.includes('<strong>“OK”手势</strong>'));
  assert(s.includes('<strong>中文。</strong>紧接正文。'));
  assert(s.includes('<h2 id="trial-01">第一章</h2>'));
});
test('普通 Markdown 自动编号、列表、链接、图片及代码示范', () => {
  const src =
    '## 折页\n\n- A\n- B\n\n[参考](https://example.com/a)\n\n## 图示\n\n![图片描述](/assets/images/example.webp)\n\n' +
    String.fromCharCode(96) +
    '**literal**' +
    String.fromCharCode(96);
  const s = compile(src, 'my-story', 'zh');
  for (const key of [
    '<li>A</li>',
    '<li>B</li>',
    'my-story-01',
    'my-story-02',
    'rel="noopener noreferrer"',
    'data-team-ai-zoom',
    '<code>**literal**</code>',
  ])
    assert(s.includes(key), key);
});
test('禁止活动 HTML、异常 URL、缺失图片说明以及多余标题', () => {
  for (const s of [
    '# 一级标题',
    '<script></script>',
    '![无效](https://example.org/foo.png)',
    '![](/assets/images/foo.png)',
    '[x](javascript:noop)',
    '[x](//example.com/a)',
    '[x](java&#115;cript:noop)',
    '<iframe>',
    '## abc {# broken}',
  ])
    assert.throws(() => compile(s, 'trial', 'zh'), undefined, s);
});
test('引用图文的存在性与唯一性', () => {
  const layout = { blocks: { 'media-01': '<figure>示意</figure>' } };
  const compileWith = (s) => compile(s, 'trial', 'zh', layout);
  assert.match(compileWith('{{media-01}}'), /<figure>/);
  for (const s of ['{{media-02}}', '{{media-01}}\n\n{{media-01}}', '正文'])
    assert.throws(() => compileWith(s));
});
test('书签归属、双语目录及正文', () => {
  const owners = chapterOwners();
  for (const [k, v] of Object.entries(JSON.parse(readFileSync('qa/bookmarks.json'))))
    assert.equal(owners[k], v, k);
  for (const id of articleIDs) {
    const doc = readArticle(id);
    assert(doc.zh.body.trim().length && doc.en.body.trim().length);
    assert.deepEqual(
      doc.zh.toc.map((t) => t.key),
      doc.en.toc.map((t) => t.key),
    );
    assert(pageUrl(id).startsWith('/'));
  }
});
test('新内容的短名只允许单级英文路径，保留站点已有入口', () => {
  for (const s of ['my-first-post', 'design23', 'metrics']) assert.equal(slug(s), s);
  for (const s of [
    '../',
    '/work',
    '__proto__',
    'Work',
    'human',
    'island',
    'signal',
    'constructor',
    '',
    'new',
  ])
    assert.throws(() => slug(s));
});

import { pinSections } from '../scripts/studio/sections.mjs';
test('新章节加在最开头也不会挪走原有中英文书签', () => {
  const original = pinSections('alpha', { zh: '## 第一节\n\n## 第二节', en: '## First\n\n## Second' });
  const edited = pinSections(
    'alpha',
    { zh: '## 新开头\n\n' + original.zh, en: '## Intro\n\n' + original.en },
    original,
  );
  assert.equal(edited.zh, '## 新开头 {#alpha-03}\n\n## 第一节 {#alpha-01}\n\n## 第二节 {#alpha-02}');
  assert.equal(edited.en, '## Intro {#alpha-03}\n\n## First {#alpha-01}\n\n## Second {#alpha-02}');
  assert.deepEqual(pinSections('alpha', edited, original), edited);
});
test('章节编号兼容原英文章节、代码块和缺失翻译保护', () => {
  const zh = '## 概览 {#mx-01}',
    en = '## Summary {#mx-en-01}';
  assert.deepEqual(pinSections('alpha', { zh, en }), { zh, en });
  const z = '~~~\n## 例子\n~~~\n\n## 标题';
  const r = pinSections('alpha', { zh: z, en: '## Title' });
  assert(r.zh.startsWith('~~~\n## 例子\n~~~\n\n## 标题 {#alpha-01}'));
  assert.throws(() => pinSections('alpha', { zh, en: 'text only' }));
  assert.throws(() => pinSections('alpha', { zh: zh + '\n\n' + zh, en: en + '\n\n' + en }));
});
