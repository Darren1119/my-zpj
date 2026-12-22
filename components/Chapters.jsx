'use client';
import { useLayoutEffect } from 'react';
import { chapter, isPlain } from '../lib/routes.mjs';
import { findChapter, jump } from '../lib/history.mjs';
import { useLocale } from './Shell';

export function useChapters() {
  const { lang, boot } = useLocale();
  useLayoutEffect(() => {
    if (!boot) return;
    const headings = Array.from(document.querySelectorAll('#detail-content h2[id]'));
    if (!headings.length) return;
    const links = document.querySelectorAll('#detailToc a[data-target]');
    function mark() {
      const offset = parseFloat(getComputedStyle(headings[0]).scrollMarginTop) || 0;
      const bottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 2;
      const requested = findChapter(location.hash.slice(1));
      const current = bottom
        ? requested && requested.getBoundingClientRect().top >= offset - 2
          ? requested
          : headings.at(-1)
        : headings.filter((el) => el.getBoundingClientRect().top <= offset + 20).pop() || headings[0];
      links.forEach((a) => {
        const active = a.dataset.target === current.id;
        a.classList.toggle('active', active);
        if (active) a.setAttribute('aria-current', 'location');
        else a.removeAttribute('aria-current');
      });
    }
    function hash() {
      jump(findChapter(location.hash.slice(1)), true);
      mark();
    }
    const frame = requestAnimationFrame(mark);
    window.addEventListener('scroll', mark, { passive: true });
    window.addEventListener('resize', mark);
    window.addEventListener('hashchange', hash);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', mark);
      window.removeEventListener('resize', mark);
      window.removeEventListener('hashchange', hash);
    };
  }, [lang, boot]);
}
export function ChapterLink({ item, children }) {
  const key = chapter(item.target);
  return (
    <a
      href={'#' + key}
      data-target={item.target}
      onClick={(e) => {
        if (!isPlain(e)) return;
        e.preventDefault();
        history.replaceState(history.state, '', '#' + key);
        jump(findChapter(key), true);
        window.dispatchEvent(new Event('scroll'));
      }}
    >
      {children ?? item.label}
    </a>
  );
}
