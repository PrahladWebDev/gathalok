import React, { useEffect, useRef, useState } from 'react';
import { startLiveHero } from './heroMotion';
import heroBanner from '../../assets/data/hero.png';
import heroMotion from '../../assets/data/heroMotion.webp';

const wantsStill = () =>
  window.matchMedia('(prefers-reduced-motion: reduce)').matches || navigator.connection?.saveData === true;

/**
 * The home banner with moving characters. The normal picture is always there. The moving one fades in on top
 * when it is ready, so an old browser, a data saver or "reduce motion" simply shows the picture as before.
 */
const LiveHero = ({ alt, className }) => {
  const canvas = useRef(null);
  const [state, setState] = useState(() => (wantsStill() ? 'off' : 'wait'));

  useEffect(() => {
    if (!canvas.current) return undefined;
    return startLiveHero(canvas.current, heroBanner, heroMotion, {
      onReady: () => setState('on'),
      onFail: () => setState('off'),
    });
  }, []);

  return (
    <div className="live-hero">
      <img src={heroBanner} alt={alt} className={className} />
      {state !== 'off' && (
        <canvas ref={canvas} aria-hidden="true" className={`live-hero__canvas ${state === 'on' ? 'live-hero__canvas--on' : ''}`} />
      )}
    </div>
  );
};

export default LiveHero;
