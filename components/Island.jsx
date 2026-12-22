'use client';
import { useState, useLayoutEffect } from 'react';
import { view, remember } from '../lib/history.mjs';
import { useLocale, Back } from './Shell';
import { ChapterLink, useChapters } from './Chapters';
import island from '../content/island.json';
import notes from '../content/notes.json';
import catalog from '../content/catalog.json';

function Windows({ en }) {
  return (
    <figure className="island-windows">
      {[
        [en ? 'Ferry Routes' : '渡轮航线', 13],
        [en ? 'Wayfinding' : '导视系统', 11],
      ].map(([team, n]) => (
        <div key={n}>
          <span>{team}</span>
          <span aria-hidden="true">
            {Array.from({ length: n }, (_, i) => (
              <i key={i} />
            ))}
          </span>
          <span>
            {n} {en ? 'people' : '人'}
          </span>
        </div>
      ))}
      <figcaption>
        {en
          ? 'The 24 lit windows represent the members of the two subgroups.'
          : '港口双塔的灯光示意。每扇亮窗对应小组里的一位同事。'}
      </figcaption>
    </figure>
  );
}
function Compare({ id, images, en }) {
  const [index, setIndex] = useState(images.length - 1);
  useLayoutEffect(() => {
    const selected = view().islandViews?.[id];
    if (images[selected]) setIndex(selected);
  }, [id, images]);
  const [file, , caption] = images[index];
  const pick = (i) => {
    setIndex(i);
    remember({ islandViews: { ...view().islandViews, [id]: i } });
  };
  return (
    <figure className="island-comparison" data-study={id}>
      <div className="island-switch" role="group" aria-label={en ? 'Compare views' : '切换对照图'}>
        {images.map(([, label], i) => (
          <button key={i} type="button" data-view={i} aria-pressed={index === i} onClick={() => pick(i)}>
            {label[+en]}
          </button>
        ))}
      </div>
      <img
        src={'/assets/images/optimized/images/projects/island/' + file + '-1200.webp'}
        alt={caption[+en]}
        width="1200"
        height="665"
        loading="lazy"
        decoding="async"
      />
      <figcaption aria-live="polite">{caption[+en]}</figcaption>
    </figure>
  );
}
export default function Island() {
  const { lang, en } = useLocale(),
    copy = island[lang];
  useChapters();
  return (
    <div id="page-detail" className="page active island-story">
      <div className="detail-wrap">
        <Back />
        <div id="detail-content">
          <article className="island-essay">
            <div className="island-prose">
              <p className="island-byline">
                {copy.subtitle}
                <span>{copy.type}</span>
              </p>
              <h1>{catalog.island.title[lang]}</h1>
              {copy.paragraphs.map((p) => (
                <p key={p}>{p}</p>
              ))}
            </div>
            <figure className="island-drawing" aria-hidden="true">
              <div className="island-tree">
                <span>{copy.group}</span>
                <span>{copy.left}</span>
                <span>{copy.right}</span>
              </div>
              <img src="/assets/island/harbor.svg" width="600" height="402" alt="" />
            </figure>
            <div className="island-entry">
              <a href="/work/island/explore/">
                {copy.enter}
                <span aria-hidden="true">→</span>
              </a>
              <a href="/work/island/tour/">
                <svg width="13" height="14" viewBox="0 0 13 14" aria-hidden="true">
                  <path
                    d="M2 1.5 11.5 7 2 12.5Z"
                    fill="currentColor"
                    stroke="currentColor"
                    strokeWidth="1.5"
                    strokeLinejoin="round"
                  />
                </svg>
                {copy.tour}
              </a>
              <small>{copy.note}</small>
            </div>
            <div className="island-chapter-link detail-toc-inline">
              <ChapterLink item={{ target: notes[0].id }}>
                {en ? 'Read the design notes' : '阅读设计手记'} <span aria-hidden="true">↓</span>
              </ChapterLink>
            </div>
            <div className="island-reading">
              <aside id="detailToc" className="detail-toc" aria-label={en ? 'Contents' : '章节目录'}>
                <p>{en ? 'Design notes' : '设计手记'}</p>
                <ol>
                  {notes.map((n, i) => (
                    <li key={n.id}>
                      <ChapterLink item={{ target: n.id }}>
                        <span>0{i + 1}</span>
                        {n.topic[+en]}
                      </ChapterLink>
                    </li>
                  ))}
                </ol>
              </aside>
              <div className="island-sections">
                {notes.map((n, i) => (
                  <section key={n.id} aria-labelledby={n.id}>
                    <h2 id={n.id}>
                      <span aria-hidden="true">0{i + 1}</span>
                      {n.title[+en]}
                    </h2>
                    {n.blocks.map((b, k) =>
                      Array.isArray(b) ? (
                        <p key={k}>{b[+en]}</p>
                      ) : b.example === 'windows' ? (
                        <Windows key={k} en={en} />
                      ) : (
                        <Compare key={k} id={n.id} images={b.images} en={en} />
                      ),
                    )}
                  </section>
                ))}
                <div className="island-end">
                  <a href="/work/island/explore/">
                    {en ? 'Visit the island' : '去岛上看看'} <span aria-hidden="true">→</span>
                  </a>
                </div>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>
  );
}
