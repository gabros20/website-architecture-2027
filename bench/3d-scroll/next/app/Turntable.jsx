'use client';

import dynamic from 'next/dynamic';
import { useCallback, useEffect, useRef, useState } from 'react';

const View = dynamic(() => import('./View'), { ssr: false });

export default function Turntable({ poster, children }) {
  const stage = useRef(null);
  const [state, setState] = useState('idle');
  const reveal = useCallback(() => {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      setState(s => s === 'loading' ? 'ready' : s);
    }));
  }, []);

  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const near = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || motion.matches) return;
      near.disconnect();
      const start = () => {
        if (motion.matches || !stage.current) return;
        const supported = document.createElement('canvas').getContext('webgl2');
        setState(supported ? 'loading' : 'error');
      };
      if (window.requestIdleCallback) requestIdleCallback(start, { timeout: 1500 });
      else setTimeout(start, 200);
    }, { rootMargin: '50% 0px' });
    const sync = () => {
      if (motion.matches) {
        near.disconnect();
        setState('idle');
      } else near.observe(stage.current);
    };
    sync();
    motion.addEventListener('change', sync);
    return () => {
      motion.removeEventListener('change', sync);
      near.disconnect();
    };
  }, []);

  return <site-pin data-ready={state === 'idle' ? undefined : ''}>
    <div data-pin-stage="" ref={stage}>
      <site-scene scene="chair-turn" load="visible" data-state={state}>
        <div className="site-scene__poster">{poster}</div>
        <p data-scene-status="" role="status" />
        {(state === 'loading' || state === 'ready') && <View stage={stage} reveal={reveal} />}
      </site-scene>
      {children}
    </div>
  </site-pin>;
}
