'use client';
import { createContext, useContext, useLayoutEffect, useRef, useState } from 'react';
import { markLink, restore, returnHere, storePosition, view, remember, jump } from '../lib/history.mjs';

const Locale = createContext(null);
export const useLocale = () => useContext(Locale);
const navigation = [
  ['work', '作品', 'Work'],
  ['writing', '写作', 'Writing'],
  ['about', '关于', 'About'],
  ['contact', '联系', 'Contact'],
];

export default function Shell({ children }) {
  const [lang, setLang] = useState('zh'),
    [boot, setBoot] = useState(false);
  const en = lang === 'en';
  const name = en ? 'Xie Songlun' : '谢松伦';
  const previous = useRef(null);
  useLayoutEffect(() => {
    history.scrollRestoration = 'manual';
    if (view().parent === undefined) remember({ parent: returnHere() });
    try {
      if (localStorage.getItem('xsl-lang') === 'en') setLang('en');
    } catch {}
    setBoot(true);
  }, []);
  useLayoutEffect(() => {
    if (!boot) return;
    document.documentElement.lang = en ? 'en' : 'zh-CN';
    const switching = previous.current !== null;
    const h1 = document.querySelector('.page.active h1');
    const title = ['/', '/index.html'].includes(location.pathname)
      ? en
        ? 'Xie Songlun · Product Designer'
        : '谢松伦 · 产品设计师'
      : (h1?.textContent || name) + ' · ' + name;
    // Next can restore the exported Chinese title after this layout effect on a fresh visit.
    // Follow head updates only while the reader has chosen English. Avoid a timer or a second title.
    const syncTitle = () => {
      const node = document.head.querySelector('title');
      if (node && node.textContent !== title) node.textContent = title;
    };
    syncTitle();
    const headUpdates = en ? new MutationObserver(syncTitle) : null;
    headUpdates?.observe(document.head, { childList: true, characterData: true, subtree: true });
    for (const node of document.querySelectorAll('meta[property="og:title"],meta[name="twitter:title"]'))
      node.content = title;
    document.querySelector('meta[name="author"]')?.setAttribute('content', name);
    restore(lang, switching);
    previous.current = lang;
    // Capture on the source entry. During pagehide WebKit may already expose the destination.
    const snapshot = () => storePosition(lang);
    const beforeLink = (e) => {
      const link = e.target.closest('a[href]');
      if (
        !link ||
        link.hasAttribute('data-team-ai-zoom') ||
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        e.shiftKey ||
        link.target === '_blank'
      )
        return;
      if (link.origin === location.origin && link.pathname !== location.pathname) {
        markLink(link);
        remember({ focus: link.id || null });
        snapshot();
      }
    };
    const resume = (e) => {
      if (!e.persisted) return;
      try {
        const stored = localStorage.getItem('xsl-lang');
        if (stored && stored !== lang) {
          setLang(stored === 'en' ? 'en' : 'zh');
          return;
        }
      } catch {}
      restore(lang, false, true);
    };
    document.addEventListener('click', beforeLink, true);
    window.addEventListener('pageshow', resume);
    return () => {
      headUpdates?.disconnect();
      document.removeEventListener('click', beforeLink, true);
      window.removeEventListener('pageshow', resume);
    };
  }, [lang, boot]);
  function toggle() {
    storePosition(lang);
    const next = en ? 'zh' : 'en';
    try {
      localStorage.setItem('xsl-lang', next);
    } catch {}
    setLang(next);
  }
  function homeClick(event, id) {
    if (
      !['/', '/index.html'].includes(location.pathname) ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    event.preventDefault();
    const hash = '#' + id;
    if (location.hash !== hash) {
      storePosition(lang);
      history.pushState({ ...history.state, xslView: { writingOpen: view().writingOpen } }, '', hash);
    }
    if (id === 'home') {
      const el = document.querySelector('#page-home h1');
      el.tabIndex = -1;
      el.focus({ preventScroll: true });
      scrollTo({ top: 0, behavior: 'instant' });
    } else jump(document.getElementById(id), true);
  }
  return (
    <Locale.Provider value={{ lang, en, boot }}>
      <a href="#main-content" className="skip-link">
        {en ? 'Skip to content' : '跳到主要内容'}
      </a>
      <nav>
        <a className="nav-logo" href="/#home" onClick={(e) => homeClick(e, 'home')}>
          {name}
        </a>
        <div className="nav-right">
          <div className="mh-navright">
            {navigation.map(([id, zh, english]) => (
              <a key={id} href={'/#' + id} onClick={(e) => homeClick(e, id)}>
                {en ? english : zh}
              </a>
            ))}
            <button id="langBtn" className="lang-toggle" onClick={toggle}>
              {en ? '中' : 'EN'}
            </button>
          </div>
        </div>
      </nav>
      <main id="main-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="site-footer">
        <div className="footer-inner">
          <span className="footer-name">{en ? 'Xie Songlun' : '谢松伦 · Xie Songlun'}</span>
          <span className="footer-meta">{en ? 'Product Designer · Beijing' : '产品设计师 · 北京'}</span>
          <div className="footer-links">
            <a href="mailto:songlundesign@outlook.com">songlundesign@outlook.com</a>
            <button
              id="footerTop"
              onClick={() => {
                const el = document.querySelector('.page.active h1');
                if (el) {
                  el.tabIndex = -1;
                  el.focus({ preventScroll: true });
                }
                scrollTo({ top: 0, behavior: 'instant' });
              }}
            >
              {en ? 'Back to top ↑' : '回到顶部 ↑'}
            </button>
          </div>
          <span className="footer-copy">
            © 2026 {name}
            {en ? '. ' : '。'}
            <a href="/colophon/">
              {en ? 'Designed & built solo with AI' : '本站由本人使用 AI 独立设计与构建'}
            </a>
            {en ? '.' : '。'}
          </span>
        </div>
      </footer>
    </Locale.Provider>
  );
}

export function Back({ writing = false, scene = false }) {
  const { en, boot } = useLocale();
  const [parent, setParent] = useState(false);
  useLayoutEffect(() => {
    if (boot) setParent(returnHere());
  }, [boot]);
  function go() {
    if (parent) history.back();
    else location.assign(scene ? '/work/island/' : writing ? '/?all=1#writing' : '/#work');
  }
  return (
    <button type="button" className="detail-back" id="detailBack" onClick={go}>
      ←{' '}
      {scene
        ? en
          ? 'Design notes'
          : '设计思路'
        : parent
          ? en
            ? 'Back'
            : '返回上一级'
          : writing
            ? en
              ? 'Back to writing'
              : '返回写作'
            : en
              ? 'Back to work'
              : '返回作品'}
    </button>
  );
}
