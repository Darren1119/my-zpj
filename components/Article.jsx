'use client';
import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Visuals from './Visuals';
import { Back, useLocale } from './Shell';
import { useChapters, ChapterLink } from './Chapters';
import { isPlain, pageUrl } from '../lib/routes.mjs';
import catalog from '../content/catalog.json';

const Body = memo(
  function Body({ html, onClick }) {
    return <div className="detail-body" onClick={onClick} dangerouslySetInnerHTML={{ __html: html }} />;
  },
  (a, b) => a.html === b.html,
);

function Zoom({ image, clear }) {
  const { en } = useLocale();
  const ref = useRef(),
    viewport = useRef();
  const [error, failed] = useState(false),
    [attempt, retry] = useState(0);
  useLayoutEffect(() => {
    if (!image) return;
    const d = ref.current;
    d.showModal();
    d.querySelector('button').focus({ preventScroll: true });
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      d.close();
      document.body.style.overflow = prev;
      if (image.trigger.isConnected) image.trigger.focus({ preventScroll: true });
    };
  }, [image]);
  return (
    <dialog
      id="teamAiZoom"
      ref={ref}
      aria-label={en ? 'Enlarged illustration' : '配图放大查看'}
      onCancel={(e) => {
        e.preventDefault();
        clear();
      }}
      onClick={(e) => {
        if (e.target === ref.current) clear();
      }}
    >
      <button type="button" onClick={clear}>
        {en ? 'Close ×' : '关闭 ×'}
      </button>
      <div className="zoom-error" role="status" hidden={!error}>
        {error && (
          <>
            {en ? 'Original image unavailable.' : '原图暂时无法加载。'}
            <button
              type="button"
              onClick={() => {
                failed(false);
                retry(attempt + 1);
              }}
            >
              {en ? 'Retry' : '重试'}
            </button>
          </>
        )}
      </div>
      <div
        ref={viewport}
        className="zoom-viewport"
        tabIndex={0}
        role="region"
        aria-label={en ? 'Enlarged image, scroll to explore' : '放大图片，可滚动查看'}
      >
        {image && (
          <img
            key={attempt}
            alt={image.alt}
            style={{ width: image.width }}
            src={error ? image.fallback : image.src}
            onError={() => failed(true)}
          />
        )}
      </div>
    </dialog>
  );
}
export default function Article({ id, copy }) {
  const { lang, en } = useLocale();
  const item = catalog[id],
    data = copy[lang],
    workshop = id === 'resource-workshop',
    featured = workshop || id === 'paige',
    illustrated = featured || id === 'signal-ai-team',
    hasToc = data.toc.length >= 2;
  const classNames = [
    'page active',
    illustrated && 'team-ai-detail',
    featured && 'case-update-detail',
    workshop && 'resource-workshop-detail',
  ]
    .filter(Boolean)
    .join(' ');
  const [zoom, showZoom] = useState(null);
  useChapters();
  useEffect(() => {
    function stop() {
      document.querySelectorAll('#detail-content video').forEach((v) => v.pause());
    }
    function close() {
      stop();
      showZoom(null);
    }
    window.addEventListener('pagehide', close);
    return () => {
      window.removeEventListener('pagehide', close);
      stop();
    };
  }, [lang]);
  function interact(e) {
    const a = e.target.closest('a[data-team-ai-zoom]');
    if (a && isPlain(e)) {
      e.preventDefault();
      const img = a.querySelector('img');
      const diagram = a.dataset.teamAiZoom === 'diagram';
      const current = img.currentSrc || img.src;
      const enlarged = Math.ceil(img.getBoundingClientRect().width * 1.5);
      showZoom({
        trigger: a,
        src: diagram ? current : a.href,
        fallback: diagram ? a.href : current,
        alt: img.alt,
        width: diagram ? enlarged : Math.max(+img.getAttribute('width'), enlarged),
      });
    }
    const b = e.target.closest('[data-video-play]');
    if (!b) return;
    const frame = b.closest('.detail-video-frame'),
      v = frame.querySelector('video');
    frame.querySelector('.detail-video-error')?.remove();
    v.src = v.dataset.src;
    v.controls = true;
    b.hidden = true;
    v.play().catch(() => {
      if (!v.isConnected) return;
      b.hidden = false;
      v.controls = false;
      const msg = document.createElement('p');
      msg.className = 'detail-video-error';
      msg.setAttribute('role', 'alert');
      msg.textContent = en ? 'Video could not play. Please try again.' : '视频暂时无法播放，请重试。';
      frame.append(msg);
      b.focus({ preventScroll: true });
    });
  }
  const list = (
    <ul>
      {data.toc.map((t) => (
        <li key={t.key}>
          <ChapterLink item={t} />
        </li>
      ))}
    </ul>
  );
  const inlineToc = hasToc && (
    <details className="detail-toc-inline" open={!illustrated && data.toc.length <= 6}>
      <summary>
        {en ? 'Contents · ' + data.toc.length + ' sections' : '目录 · ' + data.toc.length + ' 个章节'}
      </summary>
      {list}
    </details>
  );
  return (
    <>
      <div id="page-detail" className={classNames}>
        <div className="detail-wrap">
          <Back writing={item.group === 'writing'} />
          <div id="detail-content">
            {hasToc && (
              <nav className="detail-toc" id="detailToc" aria-label={en ? 'Contents' : '目录'}>
                <p className="detail-toc-title">{en ? 'Contents' : '目录'}</p>
                {list}
              </nav>
            )}
            {copy.media.hero && (
              <div className="detail-hero">
                <img {...copy.media.hero} fetchPriority="high" alt={item.title[lang]} />
              </div>
            )}
            <span className="detail-tag">{item.tag[lang]}</span>
            <h1 className="detail-title">{item.title[lang]}</h1>
            {item.subtitles?.[lang] && (
              <p className={workshop ? 'resource-subtitle' : 'case-subtitle'}>{item.subtitles[lang]}</p>
            )}
            <div className="detail-meta">
              {item.meta.map((m) => (
                <div className="detail-meta-item" key={m.label.zh}>
                  {m.label[lang]}
                  <span>{typeof m.value === 'string' ? m.value : m.value[lang]}</span>
                </div>
              ))}
              <div className="detail-meta-item">
                {en ? 'Reading' : '阅读'}
                <span>{en ? '~' + data.minutes + ' min' : '约 ' + data.minutes + ' 分钟'}</span>
              </div>
            </div>
            {data.bodySections > 0 && inlineToc}
            <Body html={data.body} onClick={interact} />
            {data.bodySections === 0 && inlineToc}
            <Visuals media={copy.media} lang={lang} title={item.title[lang]} onClick={interact} />
            {item.related && (
              <aside className="further-reading" aria-label={en ? 'Further reading' : '延伸阅读'}>
                <h2>{en ? 'Further reading' : '延伸阅读'}</h2>
                {item.related.map((k) => (
                  <a key={k} id={'related-' + k} className="writing-link" href={pageUrl(k)}>
                    <span>{catalog[k].title[lang]}</span>
                  </a>
                ))}
              </aside>
            )}
          </div>
        </div>
      </div>
      {zoom && <Zoom image={zoom} clear={() => showZoom(null)} />}
    </>
  );
}
