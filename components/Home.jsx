'use client';
import { useLayoutEffect, useRef, useState } from 'react';
import { useLocale } from './Shell';
import { Bio, About, Contact } from './Profile';
import { pageUrl } from '../lib/routes.mjs';
import { view, remember, restore } from '../lib/history.mjs';
import catalog from '../content/catalog.json';
import home from '../content/home.json';

function Picture({ image, lang, large = false, alt }) {
  if (!image) return null;
  const { alt: alts, ...attrs } = image;
  return (
    <img
      {...attrs}
      alt={alt ?? alts?.[lang] ?? ''}
      decoding="async"
      loading={large ? 'eager' : 'lazy'}
      sizes={large ? '(max-width:760px) 84vw, 820px' : attrs.sizes}
    />
  );
}
function Writing({ open, setOpen, lang }) {
  const en = lang === 'en';
  const total = home.groups.reduce((n, g) => n + g.items.length, 0);
  return (
    <section id="writing" className="mh-group" aria-labelledby="writingTitle">
      <div className="writing-head">
        <h2 id="writingTitle" className="mh-label">
          {en ? 'Research & writing' : '研究与写作'}
        </h2>
        <button
          type="button"
          id="writingToggle"
          aria-controls="writingList"
          aria-expanded={open}
          onClick={() => {
            remember({ writingOpen: !open });
            setOpen(!open);
          }}
        >
          <span className="show-all">
            {en ? 'All ' + total + ' articles' : '查看全部 ' + total + ' 篇'}
          </span>
          <span className="show-selected">{en ? 'Show highlights' : '只看精选'}</span>
        </button>
      </div>
      <div id="writingList">
        {home.groups.map((g) => (
          <section
            className="writing-group"
            key={g.label.zh}
            hidden={!open && !g.items.some((i) => i.featured)}
          >
            <h3 hidden={!open}>{g.label[lang]}</h3>
            {g.items.map(
              ({ id, featured }) =>
                catalog[id] && (
                  <a
                    className="writing-link"
                    key={id}
                    id={'post-' + id}
                    href={pageUrl(id)}
                    hidden={!open && !featured}
                    data-featured={featured ? '' : undefined}
                  >
                    <span>{catalog[id].title[lang]}</span>
                  </a>
                ),
            )}
          </section>
        ))}
      </div>
    </section>
  );
}

function Stage({ selection, select, lang }) {
  const dialog = useRef(null),
    start = useRef(null),
    en = lang === 'en';
  const { folder, album, index: i = 0 } = selection || {};
  const items =
    folder != null ? home.folders[folder].cards : album != null ? home.albums[album].photos : [];
  const current = items[i];
  const link = (item) =>
    item.external
      ? { href: item.external, target: '_blank', rel: 'noopener' }
      : { href: pageUrl(item.id) };
  const go = (n) => {
    if (n >= 0 && n < items.length) select({ ...selection, index: n });
  };
  const activate = () =>
    dialog.current
      ?.querySelector(folder != null ? '.st-card[data-pos="0"]' : '#stageClose')
      ?.focus({ preventScroll: true });
  useLayoutEffect(() => {
    const dlg = dialog.current;
    if (!current) {
      if (dlg.open) dlg.close();
      return;
    }
    if (!dlg.open) {
      dlg.showModal();
      activate();
    } else if (
      dlg.querySelector('#stageTrack').contains(document.activeElement) ||
      !document.activeElement ||
      document.activeElement === document.body ||
      document.activeElement.disabled
    )
      activate();
  }, [current, folder]);
  function close() {
    dialog.current.close();
    select(null);
    const target =
      folder != null
        ? document.querySelectorAll('.fd-open')[folder]
        : document.querySelectorAll('#album .al-sec')[album]?.querySelectorAll('button')[i];
    target?.focus({ preventScroll: true });
  }
  const key = (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      go(i + (e.key === 'ArrowRight' ? 1 : -1));
    }
    if (e.key === 'Tab') {
      // Some WebKit configurations omit links or buttons from the native Tab sequence.
      // The modal has a short, explicit sequence, including its active project and close button.
      const controls = [
        ...dialog.current.querySelectorAll('button:enabled, a[href]:not([tabindex="-1"])'),
      ].filter((node) => !node.closest('[inert],[hidden]') && node.getClientRects().length);
      if (!controls.length) return;
      e.preventDefault();
      const from = controls.indexOf(document.activeElement);
      const next = from < 0 ? 0 : (from + (e.shiftKey ? -1 : 1) + controls.length) % controls.length;
      controls[next].focus({ preventScroll: true });
    }
  };
  return (
    <dialog
      ref={dialog}
      id="stage"
      aria-labelledby="stageHeading"
      aria-describedby="stageHelp"
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onKeyDown={key}
      onClick={(e) => {
        if (e.target === dialog.current || e.target.id === 'stageTrack') close();
      }}
      onTouchStart={(e) => {
        start.current = e.touches[0];
      }}
      onTouchCancel={() => {
        start.current = null;
      }}
      onTouchEnd={(e) => {
        if (!start.current) return;
        const x = e.changedTouches[0].clientX - start.current.clientX,
          y = e.changedTouches[0].clientY - start.current.clientY;
        start.current = null;
        if (Math.abs(x) > 48 && Math.abs(x) > Math.abs(y) * 1.5) go(i + (x < 0 ? 1 : -1));
      }}
    >
      <h2 className="sr-only" id="stageHeading">
        {en ? 'Project and photo preview' : '作品与照片预览'}
      </h2>
      <button id="stageClose" aria-label={en ? 'Close' : '关闭'} onClick={close}>
        ✕
      </button>
      <div id="stageTrack">
        {items.map((item, k) => {
          const distance = k - i,
            near = Math.abs(distance) <= 1,
            Card = folder != null ? 'a' : 'div';
          return (
            <Card
              key={k}
              {...(folder != null ? link(item) : {})}
              className={'st-card' + (item.source ? '' : ' is-note')}
              data-pos={near ? distance : 'off'}
              inert={!near}
              aria-hidden={!!distance}
              aria-label={folder != null ? item.caption[lang] : undefined}
              tabIndex={distance === 0 && folder != null ? 0 : -1}
              onClick={(e) => {
                if (distance) {
                  e.preventDefault();
                  go(k);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === ' ') {
                  e.preventDefault();
                  e.currentTarget.click();
                }
              }}
            >
              {!item.source ? (
                <span className="st-note-t">{item.caption[lang]}</span>
              ) : (
                near && (
                  <Picture
                    image={item.large || { src: item.source }}
                    lang={lang}
                    alt={item.caption[lang]}
                    large
                  />
                )
              )}
            </Card>
          );
        })}
      </div>
      <p id="stageCap" aria-live="polite" aria-atomic="true">
        {current?.caption[lang]}
        <small>
          {folder != null && current ? (
            <a {...link(current)}>
              {current.id === 'island'
                ? en
                  ? 'Design notes & interactive demo →'
                  : '设计思路与体验 →'
                : current.external
                  ? en
                    ? 'Open on Yuque ↗'
                    : '前往语雀 ↗'
                  : en
                    ? 'Open project'
                    : '打开作品'}
            </a>
          ) : (
            album != null && home.albums[album].label[lang]
          )}
        </small>
      </p>
      <div className="stage-controls">
        <button
          id="stagePrev"
          disabled={i === 0}
          aria-label={en ? 'Previous item' : '上一项'}
          onClick={() => go(i - 1)}
        >
          ←
        </button>
        <span id="stagePosition" aria-live="polite">
          {i + 1} / {items.length}
        </span>
        <button
          id="stageNext"
          disabled={i === items.length - 1}
          aria-label={en ? 'Next item' : '下一项'}
          onClick={() => go(i + 1)}
        >
          →
        </button>
      </div>
      <p id="stageHelp">{en ? 'Swipe or use arrow keys to browse' : '左右滑动，或使用方向键切换'}</p>
      <a
        id="stageOriginal"
        href={album != null ? current?.source : undefined}
        target="_blank"
        rel="noopener"
        hidden={album == null}
      >
        {en ? 'View original ↗' : '查看原图 ↗'}
      </a>
    </dialog>
  );
}

export default function Home() {
  const { lang, en, boot } = useLocale();
  const [open, setOpen] = useState(false),
    [selection, set] = useState(null),
    [album, setAlbum] = useState(null);
  const albumDialog = useRef(null);
  function select(next) {
    set(next);
    remember({ preview: next?.folder != null ? next : null });
  }
  useLayoutEffect(() => {
    const sync = () => {
      const v = view(),
        item = v.preview;
      setOpen(v.writingOpen ?? new URLSearchParams(location.search).has('all'));
      set(item && home.folders[item.folder]?.cards[item.index] ? item : null);
    };
    sync();
    let frame;
    function navigate() {
      sync();
      if (albumDialog.current.open) {
        albumDialog.current.close();
        setAlbum(null);
      }
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() =>
        restore(document.documentElement.lang === 'en' ? 'en' : 'zh', false, true),
      );
    }
    window.addEventListener('popstate', navigate);
    return () => {
      window.removeEventListener('popstate', navigate);
      cancelAnimationFrame(frame);
    };
  }, []);
  useLayoutEffect(() => {
    if (!boot) return;
    if (!selection && view().focus && open) restore(lang);
  }, [boot, open]);
  useLayoutEffect(() => {
    document.body.style.overflow = selection || album != null ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [album, selection]);
  function showAlbum(i) {
    const dlg = albumDialog.current;
    setAlbum(i);
    dlg.showModal();
    dlg.querySelectorAll('.al-sec h3')[i]?.focus({ preventScroll: true });
    if (!i) dlg.scrollTop = 0;
    else dlg.querySelectorAll('.al-sec')[i]?.scrollIntoView({ behavior: 'instant', block: 'start' });
  }
  function closeAlbum() {
    albumDialog.current.close();
    document.querySelectorAll('.life-link')[album]?.focus({ preventScroll: true });
    setAlbum(null);
  }
  return (
    <div id="page-home" className="page active">
      <div className="mh">
        <Bio lang={lang} home={home} />
        <section className="mh-group" id="work">
          <h2 className="mh-label">{en ? 'Work' : '作品'}</h2>
          <div className="fd-grid">
            {home.folders.map((f, folder) => (
              <div key={f.key} className="fd">
                <div className="fd-box">
                  <button
                    className="fd-open"
                    type="button"
                    aria-haspopup="dialog"
                    onClick={() => select({ folder, index: 0 })}
                  >
                    <span className="fd-label">
                      <span>{f.label[lang]}</span>
                      <em>
                        {String(f.cards.filter((c) => c.id).length) +
                          (f.cards.some((c) => c.external) ? '+' : '')}
                      </em>
                    </span>
                  </button>
                  <div className="fd-back" />
                  <div className="fd-cards" aria-hidden="true">
                    {f.cards.map((c) => (
                      <span
                        key={c.id || c.external}
                        className={'fd-card' + (c.thumb ? '' : ' fd-note')}
                        data-id={c.id}
                        data-img={c.source}
                        data-href={c.external}
                      >
                        {c.thumb ? (
                          <Picture image={c.thumb} lang={lang} />
                        ) : (
                          <>
                            <span className="fd-note-t">
                              {c.external
                                ? c.caption[lang] + ' ↗'
                                : en
                                  ? 'Video Cloud UX · 600+ Issues'
                                  : '视频云基础体验优化 · 600+'}
                            </span>
                            <span className="fd-note-lines" />
                          </>
                        )}
                      </span>
                    ))}
                  </div>
                  <div className="fd-flap" />
                </div>
              </div>
            ))}
          </div>
        </section>
        <Writing lang={lang} open={open} setOpen={setOpen} />
        <About lang={lang} home={home} />
        <section className="mh-group" id="life">
          <h2 className="mh-label">{en ? 'Life' : '生活'}</h2>
          <div className="life-index">
            {home.albums.map((a, i) => (
              <button
                className="life-link"
                type="button"
                key={i}
                aria-haspopup="dialog"
                aria-controls="album"
                onClick={() => showAlbum(i)}
              >
                <Picture image={a.cover} lang={lang} />
                <span>{a.label[lang]}</span>
              </button>
            ))}
          </div>
        </section>
        <Contact lang={lang} home={home} />
      </div>
      <Stage lang={lang} selection={selection} select={select} />
      <dialog
        id="album"
        aria-labelledby="albumHeading"
        ref={albumDialog}
        onCancel={(e) => {
          e.preventDefault();
          closeAlbum();
        }}
      >
        <button id="albumClose" aria-label={en ? 'Close' : '关闭'} onClick={closeAlbum}>
          ✕
        </button>
        <div className="al-scroll">
          <h2 className="al-head" id="albumHeading">
            <span>{en ? 'Life' : '生活'}</span>
            <small>{en ? 'Beyond the work' : '工作之外的我'}</small>
          </h2>
          {home.albums.map((a, n) => (
            <section key={n} className="al-sec">
              <h3 tabIndex={-1}>{a.label[lang]}</h3>
              <div className="al-grid">
                {a.photos.map((photo, index) => (
                  <figure className="al-ph" key={photo.source}>
                    <button
                      type="button"
                      className="al-photo-button"
                      aria-labelledby={'caption-' + n + '-' + index}
                      onClick={() => select({ album: n, index })}
                    >
                      {album != null && <Picture image={photo.thumb} lang={lang} />}
                    </button>
                    <figcaption id={'caption-' + n + '-' + index}>
                      <span>{photo.caption[lang]}</span>
                    </figcaption>
                  </figure>
                ))}
              </div>
            </section>
          ))}
        </div>
      </dialog>
    </div>
  );
}
