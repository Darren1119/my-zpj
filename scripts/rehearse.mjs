import fs from 'node:fs';
import path from 'node:path';
import { strict as assert } from 'node:assert';
import { file, snapshot, state, run, copy, writeJson } from './staging.mjs';

if (!process.argv.includes('--sandbox')) {
  fs.mkdirSync(state, { recursive: true });
  const dir = fs.mkdtempSync(path.join(state, 'practice-'));
  try {
    snapshot(dir);
    copy(file('out'), path.join(dir, 'out'));
    await run(process.execPath, ['scripts/rehearse.mjs', '--sandbox'], dir, { PRACTICE_ROOT: dir });
    const report = JSON.parse(fs.readFileSync(path.join(dir, 'results.json')));
    writeJson(path.join(state, 'rehearsal.json'), report);
    console.log('Local rehearsal', report.checks.length, 'passed');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
} else {
  assert.equal(fs.realpathSync(process.cwd()), process.env.PRACTICE_ROOT);
  assert(path.basename(process.cwd()).startsWith('practice-'));
  const { apply, get, undo, upload, saveDraft } = await import('./studio/model.mjs');
  const { fingerprints, digest } = await import('./output.mjs');
  const checks = [];
  const mark = (s) => {
    checks.push(s);
    console.log('OK', s);
  };
  const id = 'trial-notes';
  const stamp = () => digest({ content: fingerprintsForContent(), out: fingerprints(file('out')) });
  function fingerprintsForContent() {
    const paths = fs
      .readdirSync('content', { recursive: true })
      .sort()
      .filter((name) => fs.statSync('content/' + name).isFile());
    return paths.map((name) => [name, fs.readFileSync('content/' + name, 'utf8')]);
  }
  const original = stamp();
  const image = await upload(fs.readFileSync('public/assets/favicon-v2.png'));
  const doc = {
    id,
    group: 'writing',
    title: { zh: '本机演练草稿', en: 'Local rehearsal' },
    body: {
      zh: '## 第一节\n\n你好\n\n![演练图片](' + image.url + ')\n\n## 结尾\n\n结束',
      en: '## Opening\n\nHello\n\n![Sample](' + image.url + ')\n\n## End\n\nDone',
    },
    section: 0,
    featured: true,
  };
  assert(!get(id));
  const saved = saveDraft(doc);
  assert(get(id).draftVersion === saved.draftVersion);
  assert.equal(stamp(), original);
  mark('草稿保存和图片导入不影响原内容或预览');
  assert.throws(() => saveDraft(doc), /另一窗口/);
  mark('拒绝其他窗口用旧草稿覆盖新版本');
  Object.assign(doc, saved);
  await assert.rejects(apply({ ...doc, body: { ...doc.body, en: '' } }), /写完/);
  await assert.rejects(
    apply({ ...doc, body: { ...doc.body, en: '## Opening\n\nHello' } }),
    /Chapter IDs differ/,
  );
  await assert.rejects(
    apply({ ...doc, body: { ...doc.body, en: doc.body.en + '\n\n![Broken](/assets/images/absent.webp)' } }),
    /Missing asset/,
  );
  assert.equal(stamp(), original);
  mark('缺少译文、章节不匹配和素材缺失均被阻止，原预览未改变');
  await assert.rejects(apply(doc, true), /模拟切换后健康检查失败/);
  assert.equal(stamp(), original);
  assert(!fs.existsSync('public' + image.url));
  mark('模拟切换后失败，自动恢复原始正文、媒体与站点');
  const next = await apply(doc);
  assert.equal(next.url, '/writing/trial-notes/');
  assert(fs.readFileSync('out/index.html', 'utf8').includes(doc.title.zh));
  assert(fs.readFileSync('out/writing/trial-notes/index.html', 'utf8').includes('trial-notes-02'));
  assert(fs.existsSync('out' + image.url));
  assert(!get(id).draftVersion);
  mark('新建双语文章，自动进入精选列表、生成章节、独立网址及图片');
  await assert.rejects(apply(doc), /同名内容/);
  mark('冲突的同名内容被拦截');
  const changed = file('app/layout.jsx');
  const prior = fs.readFileSync(changed);
  try {
    fs.appendFileSync(changed, '\n// concurrent edit\n');
    await assert.rejects(undo(), /源文件已有其他修改/);
    assert(get(id));
  } finally {
    fs.writeFileSync(changed, prior);
  }
  mark('应用后修改页面代码，会停止撤销，避免把旧预览覆盖到新工程上');
  await undo();
  assert(!get(id));
  assert.equal(stamp(), original);
  assert(!fs.existsSync('public' + image.url));
  mark('手动撤销后逐文件核对原预览与正文一致');
  const work = {
    ...doc,
    id: 'trial-design',
    group: 'work',
    folder: 0,
    cover: image.url,
    draftVersion: null,
  };
  await apply(work);
  assert(fs.existsSync('out/work/trial-design/index.html'));
  assert(!fs.existsSync('out/writing/trial-design/index.html'));
  assert(JSON.parse(fs.readFileSync('content/home.json')).folders[0].cards.some((c) => c.id === work.id));
  mark('新作品进入指定文件夹，并沿用上传的封面');
  await undo();
  assert.equal(stamp(), original);
  mark('撤销作品后再次逐文件核对一致');
  writeJson('results.json', { checks, restored: true, original, final: stamp() });
}
