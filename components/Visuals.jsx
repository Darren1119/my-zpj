import { Fragment } from 'react';

// The same illustrations serve both languages. Only captions, section names and alt text vary.
export default function Visuals({ media, title, lang, onClick }) {
  const en = lang === 'en';
  const caption = (step) => step.step?.[lang];
  const image = (attr, alt) => (
    <a data-team-ai-zoom="" href={attr.src} onClick={onClick} aria-haspopup="dialog">
      <img {...attr} loading="lazy" decoding="async" alt={alt} />
    </a>
  );
  return (
    <>
      {media.flow?.length > 0 && (
        <>
          <p className="detail-gallery-label">
            {en ? 'Design Process · Walkthrough' : '设计过程 · 图文详解'}
          </p>
          <div className="detail-flow">
            {media.flow.map((step, index) => (
              <Fragment key={step.image.src + index}>
                {step.section && (
                  <h2 className="detail-flow-section" id={step.anchor}>
                    {step.section[lang]}
                    {step.sectionEn && <small>{step.sectionEn}</small>}
                  </h2>
                )}
                <div className="detail-flow-item">
                  {caption(step) && <span className="detail-flow-step">{caption(step)}</span>}
                  <p className="detail-flow-cap" dangerouslySetInnerHTML={{ __html: step[lang] }} />
                  <div className="detail-flow-img">
                    {image(step.image, title + ' · ' + (caption(step) || index + 1))}
                  </div>
                </div>
              </Fragment>
            ))}
          </div>
        </>
      )}
      {media.gallery?.length > 0 && (
        <>
          <p className="detail-gallery-label">
            {en ? 'Design Process · Full Showcase' : '设计过程 · 完整展示'}
          </p>
          <div className="detail-gallery">
            {media.gallery.map((img, i) => (
              <div className="detail-gallery-slide" key={img.src + i}>
                {image(img, title + ' ' + (i + 1))}
              </div>
            ))}
          </div>
        </>
      )}
    </>
  );
}
