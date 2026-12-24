'use client';

import { useEffect, useRef, useState } from 'react';

/** The whole heading takes at most this long to finish its wave, however long it is. */
const MAX_WAVE_MS = 700;

/**
 * A heading that writes itself in when it scrolls into view: its words fade up in a short wave
 * (whole words: a layer per letter made scrolling stutter, and Bangla letters must not be split). Screen readers get the
 * plain sentence once. Server HTML shows the text; only headings still below the fold are hidden
 * before they animate, and reduced motion skips it all (globals.css).
 */
export function SplitText({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<'idle' | 'armed' | 'shown'>('idle');

  useEffect(() => {
    const el = ref.current;
    if (!el || !('IntersectionObserver' in window)) return;
    const rect = el.getBoundingClientRect();
    // Already on screen when the page loads: leave it be (no flash).
    if (rect.top < window.innerHeight && rect.bottom > 0) return;
    setState('armed');
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setState('shown');
        io.disconnect();
      },
      { rootMargin: '0px 0px -12% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const words = text.split(/\s+/).filter(Boolean);
  const step = Math.min(70, MAX_WAVE_MS / Math.max(words.length, 1));

  return (
    <span
      ref={ref}
      className="split"
      data-state={state}
      style={{ '--split-step': `${step}ms` } as React.CSSProperties}
    >
      {/* Not selectable: copying the heading gives the visible letters once. */}
      <span className="sr-only select-none">{text}</span>
      <span aria-hidden>
        {words.map((word, w) => (
          <span key={w}>
            <span
              className="split-piece whitespace-nowrap"
              style={{ '--i': w } as React.CSSProperties}
            >
              {word}
            </span>
            {w < words.length - 1 ? ' ' : null}
          </span>
        ))}
      </span>
    </span>
  );
}
