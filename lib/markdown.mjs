import { Marked } from 'marked';
import { parseFragment, serialize } from 'parse5';
import { escapeAttribute } from 'entities';

const md = new Marked({
  gfm: true,
  async: false,
  // Chinese text often touches punctuation inside **emphasis**, without spaces.
  extensions: [
    {
      name: 'cjkStrong',
      level: 'inline',
      start(text) {
        return text.indexOf('**');
      },
      tokenizer(text) {
        const match = /^\*\*([^*\n]+?)\*\*/u.exec(text);
        if (!match || !/\p{Script=Han}/u.test(match[1])) return;
        return { type: 'strong', raw: match[0], text: match[1], tokens: this.lexer.inlineTokens(match[1]) };
      },
    },
  ],
  walkTokens(token) {
    if (token.type === 'html')
      throw Error('请用 Markdown 编辑正文，HTML 仅允许在受信任的独立插图模板中使用');
    if (token.type === 'heading' && token.depth === 1) throw Error('主标题请填在标题栏，正文从 ## 开始');
  },
});
function checkLinks(tree) {
  for (const node of tree.childNodes || []) {
    if (node.tagName === 'a' || node.tagName === 'img') {
      const img = node.tagName === 'img';
      const link = node.attrs.find((a) => a.name === (img ? 'src' : 'href'))?.value || '';
      if (
        /[\0-\x20\\]/u.test(link) ||
        !(img ? /^\/assets\/images\/[^?#]+$/ : /^(?:https?:\/\/|mailto:|tel:|\/(?!\/)|#[\w-]+)/i).test(link)
      )
        throw Error(
          img ? '图片请使用 /assets/images/ 下的本地文件' : '链接格式不正确，请使用站内绝对路径或完整网址',
        );
      if (img) {
        if (!node.attrs.find((a) => a.name === 'alt')?.value.trim())
          throw Error('请在图片方括号中写图片说明');
        node.attrs.push({ name: 'loading', value: 'lazy' }, { name: 'decoding', value: 'async' });
      } else if (/^https?:\/\//i.test(link)) {
        node.attrs.push({ name: 'target', value: '_blank' }, { name: 'rel', value: 'noopener noreferrer' });
      }
    }
    checkLinks(node);
  }
}

// Layout information is local and trusted. Markdown never evaluates JS or reads a path supplied in a placeholder.
export function compile(source, id, lang, format = {}) {
  if (!source.trim()) throw Error('正文不能为空');
  if (!/^[a-z0-9-]+$/.test(id) || !['zh', 'en'].includes(lang)) throw Error('正文标识无效');
  const tree = parseFragment(md.parse(source.trim()));
  checkLinks(tree);
  const media = format.blocks || {};
  const used = new Set();
  let i = 0;
  let body = serialize(tree)
    .trim()
    .replace(/<h2>(.*?)<\/h2>/gs, (_, text) => {
      const heading = /^(.*?)(?:\s+\{#([\w-]+)\})?$/s.exec(text);
      const key = heading[2] ?? id + '-' + String(++i).padStart(2, '0');
      if (!heading[1].trim() || heading[1].includes('{#')) throw Error('章节标题或编号不正确');
      if (key === '-') return '<h2>' + heading[1] + '</h2>';
      const info = format.chapters?.[key];
      const short = info?.toc ? ' data-toc="' + escapeAttribute(info.toc) + '"' : '';
      const number = info?.number ? '<i>' + escapeAttribute(info.number) + '</i>' : '';
      return '<h2 id="' + key + '"' + short + '>' + number + heading[1] + '</h2>';
    })
    .replace(
      /<p>(<img src="([^"]+)"[^>]*>)<\/p>/g,
      '<a class="author-image" data-team-ai-zoom="" href="$2">$1</a>',
    )
    .replaceAll('<h3>', '<h3 class="detail-subheading">')
    .replaceAll('<p>::caption ', '<p class="team-ai-caption">')
    .replace(/<p>\{\{(media-[0-9]+)\}\}<\/p>/g, (_, key) => {
      if (!Object.hasOwn(media, key) || used.has(key)) throw Error('图文块重复或不存在 ' + key);
      used.add(key);
      return media[key];
    });
  if (/\{\{media-/.test(body)) throw Error('图文块标记需独立成段，前后各空一行');
  const missing = Object.keys(media).filter((key) => !used.has(key));
  if (missing.length) throw Error('原稿图文块缺失 ' + missing.join('、'));
  if (format.intro) body = body.replace(/^<p>/, '<p class="' + escapeAttribute(format.intro) + '">');
  if (format.wrapper) {
    if (format.wrapper === 'case-article')
      body = body.replaceAll('<blockquote>', '<blockquote class="case-overview">');
    body =
      '<article lang="' +
      (lang === 'zh' ? 'zh-CN' : 'en') +
      '" class="' +
      escapeAttribute(format.wrapper) +
      '">' +
      body +
      '</article>';
  }
  return body;
}
