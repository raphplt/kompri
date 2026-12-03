'use client';

import { useEffect, useState } from 'react';

/** Thin bar under the header showing how far the reader has scrolled. */
export function ReadingProgress() {
  const [ratio, setRatio] = useState(0);
  useEffect(() => {
    const update = () => {
      const max =
        document.documentElement.scrollHeight - window.innerHeight || 1;
      setRatio(Math.min(1, Math.max(0, window.scrollY / max)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);
  return (
    <div
      aria-hidden="true"
      className="fixed inset-x-0 top-0 z-40 h-1 origin-left bg-gradient-to-r from-accent to-glow"
      style={{ transform: `scaleX(${ratio})` }}
    />
  );
}
