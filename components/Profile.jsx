'use client';

import { useEffect, useRef, useState } from 'react';

const phone = '+86 136 8330 1659';
const phoneLink = 'tel:+8613683301659';
const email = 'songlundesign@outlook.com';
const wechat = 'opposite_way';
const red = '388106808';

function CopyButton({ lang, label, value, displayValue = value, quick = false }) {
  const [status, setStatus] = useState('idle');
  const [copying, setCopying] = useState(false);
  const resetTimer = useRef(null);

  useEffect(() => () => clearTimeout(resetTimer.current), []);

  async function copy(event) {
    const control = event.currentTarget;
    setCopying(true);
    clearTimeout(resetTimer.current);
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(value);
      setStatus('copied');
    } catch {
      setStatus('manual');
      if (control.isConnected) {
        const dialog = document.getElementById('copyFallback');
        const input = dialog.querySelector('input');
        input.value = value;
        dialog.onclose = () => control.focus({ preventScroll: true });
        if (!dialog.open) dialog.showModal();
        input.focus();
        input.select();
      }
    } finally {
      if (control.isConnected) {
        setCopying(false);
        resetTimer.current = setTimeout(() => setStatus('idle'), 2500);
      }
    }
  }

  const normalHint = quick
    ? lang === 'en'
      ? 'Copy'
      : '复制'
    : lang === 'en'
      ? 'Click to copy'
      : '点击复制';
  const hints = {
    idle: normalHint,
    copied: lang === 'en' ? 'Copied' : '已复制',
    manual: lang === 'en' ? 'Copy manually' : '请手动复制',
  };
  const HintElement = quick ? 'span' : 'em';

  return (
    <button
      className={quick ? 'mh-quick-link' : 'mh-ct-row'}
      type="button"
      data-copy={value}
      disabled={copying}
      onClick={copy}
    >
      <span className={quick ? 'mh-quick-k' : 'mh-ct-k'}>{label}</span>
      <span className={quick ? 'mh-quick-v' : 'mh-ct-v'}>{displayValue}</span>
      <HintElement className="mh-ct-hint" aria-live="polite">
        {hints[status]}
      </HintElement>
    </button>
  );
}

export function Bio({ lang, home }) {
  const english = lang === 'en';
  const bio = home.bio[lang];
  const splitBio = bio.match(/^(.*?)<span>(.*?)<\/span>$/);

  return (
    <header className="mh-head">
      <h1 className="mh-name">{english ? 'Xie Songlun' : '谢松伦'}</h1>
      <p className="mh-id">
        {splitBio ? (
          <>
            {splitBio[1]}
            <span>{splitBio[2]}</span>
          </>
        ) : (
          bio
        )}
      </p>
      <div className="mh-contact-quick" role="group" aria-label={english ? 'Contact' : '联系'}>
        <a className="mh-quick-link" href={phoneLink}>
          <span className="mh-quick-k">{english ? 'Phone' : '电话'}</span>
          <span className="mh-quick-v">{phone}</span>
        </a>
        <CopyButton lang={lang} label={english ? 'WeChat' : '微信'} value={wechat} quick />
      </div>
    </header>
  );
}

export function About({ lang, home }) {
  const english = lang === 'en';

  return (
    <section className="mh-group mh-about" id="about">
      <h2 className="mh-label">{english ? 'About' : '关于'}</h2>
      {home.about.map((paragraph) => (
        <p className="mh-about-p" key={paragraph.zh}>
          {paragraph[lang]}
        </p>
      ))}
      <div className="mh-traits">
        {home.traits.map(([title, description]) => (
          <div className="mh-trait" key={title.zh}>
            <span className="mh-tr-k">{title[lang]}</span>
            <span className="mh-tr-v">{description[lang]}</span>
          </div>
        ))}
      </div>
      <h2 className="mh-label mh-label-exp">{english ? 'Experience' : '经历'}</h2>
      <div className="mh-exp">
        {home.jobs.map(([company, role, time]) => (
          <div className="mh-exp-row" key={company.zh}>
            <span className="mh-exp-co">{company[lang]}</span>
            <span className="mh-exp-role">{role[lang]}</span>
            <span className="mh-exp-time">{english ? time.replace('至今', 'Present') : time}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

export function Contact({ lang, home }) {
  const english = lang === 'en';

  return (
    <section className="mh-group mh-contact" id="contact">
      <h2 className="mh-label">{english ? 'Contact' : '联系'}</h2>
      <div className="mh-ct">
        <a className="mh-ct-row" href={`mailto:${email}`}>
          <span className="mh-ct-k">{english ? 'Email' : '邮箱'}</span>
          <span className="mh-ct-v">{email}</span>
        </a>
        <a className="mh-ct-row" href={phoneLink}>
          <span className="mh-ct-k">{english ? 'Phone' : '电话'}</span>
          <span className="mh-ct-v">{phone}</span>
        </a>
        <CopyButton lang={lang} label={english ? 'WeChat' : '微信'} value={wechat} />
        <CopyButton
          lang={lang}
          label={english ? 'RED' : '小红书'}
          value={red}
          displayValue={`${english ? 'Dacaibaobao' : '大菜包包'} · ${red}`}
        />
      </div>
      <dialog id="copyFallback" aria-labelledby="copyTitle" aria-describedby="copyDescription">
        <h2 id="copyTitle">{english ? 'Copy manually' : '手动复制'}</h2>
        <p id="copyDescription">
          {english
            ? 'Automatic copying is unavailable. Copy the text below.'
            : '自动复制暂不可用，请复制下面的内容。'}
        </p>
        <input readOnly aria-label={english ? 'Text to copy' : '待复制内容'} />
        <button type="button" onClick={(event) => event.currentTarget.closest('dialog').close()}>
          {english ? 'Close' : '关闭'}
        </button>
      </dialog>
    </section>
  );
}
