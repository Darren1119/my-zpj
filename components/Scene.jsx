'use client';
import { useLayoutEffect, useRef } from 'react';
import { useLocale, Back } from './Shell';
import { portfolioIsland } from '../lib/scene';
import catalog from '../content/catalog.json';

// The original WebGL document retains its own scene and readiness protocol.
export default function Scene({ tour }) {
  const root = useRef(null);
  const { en } = useLocale();
  useLayoutEffect(() => () => portfolioIsland.unmount(), []);
  useLayoutEffect(() => {
    portfolioIsland.mount(root.current, catalog.island.title, en, tour);
  }, [en, tour]);
  return (
    <div id="page-detail" className="page active island-detail">
      <div className="detail-wrap">
        <Back scene />
        <div ref={root} id="detail-content" />
      </div>
    </div>
  );
}
