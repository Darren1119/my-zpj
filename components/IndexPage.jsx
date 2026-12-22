'use client';

import { useLocale } from './Shell';
import { pageUrl } from '../lib/routes.mjs';
import indexes from '../content/indexes.json';

export default function IndexPage({ name }) {
  const { lang } = useLocale();
  const data = indexes[name],
    previous = data.previous;
  return (
    <div id={'page-' + name} className="page active">
      <div className="page-wrap">
        <p className="page-eyebrow">{data.eyebrow[lang]}</p>
        <h1 className="page-heading">{data.name}</h1>
        <p className="page-sub">{data.intro[lang]}</p>
        {previous && (
          <a className="archive-prev" href={previous.href} target="_blank" rel="noopener noreferrer">
            <div className="ap-text">
              <span className="ap-label" dangerouslySetInnerHTML={{ __html: previous.name[lang] }} />
              <span className="ap-desc">{previous.desc[lang]}</span>
            </div>
            <span className="ap-arrow" aria-hidden="true">
              ↗
            </span>
          </a>
        )}
        <div className="archive-grid">
          {data.cards.map((card) => (
            <a
              className={'project-card' + (card.featured ? ' featured' : '')}
              href={pageUrl(card.id)}
              id={name + '-' + card.id}
              key={card.id}
            >
              {card.photo && (
                <div className="project-img">
                  <img {...card.photo} alt={card.photo.alt[lang]} loading="lazy" />
                </div>
              )}
              <span className="project-tag">{card.tag[lang]}</span>
              <h2 className="project-title">{card.title[lang]}</h2>
              <p className="project-desc">{card.description[lang]}</p>
              <div className="project-meta">
                {card.meta.map((m, i) => (
                  <span className="meta-item" key={i}>
                    <span className="meta-dot" />
                    <span>{m[lang]}</span>
                  </span>
                ))}
              </div>
              {card.arrow && (
                <span aria-hidden="true" className="card-arrow">
                  ↗
                </span>
              )}
            </a>
          ))}
        </div>
      </div>
    </div>
  );
}
