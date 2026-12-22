'use client';

import { useLayoutEffect, useRef } from 'react';
import { useLocale } from './Shell';
import { mountHuman } from '../lib/human';
import human from '../content/human.json';

const roomMarkup = { __html: human.markup };

export default function Human() {
  const { lang } = useLocale();
  const root = useRef(null);
  const controller = useRef(null);

  useLayoutEffect(() => {
    controller.current = mountHuman(root.current, lang);
    return () => {
      controller.current.dispose();
      controller.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    controller.current?.setLocale(lang);
  }, [lang]);

  return <div ref={root} id="page-human" className="page active" dangerouslySetInnerHTML={roomMarkup} />;
}
