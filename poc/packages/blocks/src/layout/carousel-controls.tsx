'use client';

import { useEffect, useRef, useState } from 'react';
import { activeSlide, scrollToSlide, slideTarget, visibleSlides } from '../actions/carousel-scroll';
import styles from './carousel.module.css';

export interface CarouselControlsProps {
  arrows: boolean;
  dots: boolean;
  /** The number of slides on screen on a wide screen, for when the browser cannot tell the current one. */
  fallback: number;
}

interface View {
  count: number;
  visible: number;
  active: number;
}

/** Arrows and dots need script, so they appear only once the page is live; without script the track just scrolls. */
export function CarouselControls({ arrows, dots, fallback }: CarouselControlsProps) {
  const box = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);

  useEffect(() => {
    const track = box.current?.parentElement?.querySelector('[data-carousel-track]');
    if (!(track instanceof HTMLElement)) return;
    const read = () => setView({ count: track.children.length, visible: visibleSlides(track, fallback), active: activeSlide(track) });
    read();
    track.addEventListener('scroll', read, { passive: true });
    const observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(read);
    observer?.observe(track);
    return () => {
      track.removeEventListener('scroll', read);
      observer?.disconnect();
    };
  }, [fallback]);

  const track = () => box.current?.parentElement?.querySelector('[data-carousel-track]') as HTMLElement | null;
  const go = (direction: 'next' | 'previous') => {
    const el = track();
    if (el && view) scrollToSlide(el, slideTarget(el, direction, view.visible));
  };

  const last = view ? Math.max(0, view.count - view.visible) : 0;
  const shown = view !== null && view.count > view.visible;

  return (
    <div ref={box} className={styles.controls}>
      {shown && arrows && (
        <>
          <button type="button" className={`${styles.arrow} ${styles.previous}`} aria-label="Previous slide" disabled={view.active <= 0} onClick={() => go('previous')}>
            ‹
          </button>
          <button type="button" className={`${styles.arrow} ${styles.next}`} aria-label="Next slide" disabled={view.active >= last} onClick={() => go('next')}>
            ›
          </button>
        </>
      )}
      {shown && dots && (
        <div className={styles.dots}>
          {Array.from({ length: last + 1 }, (_, i) => (
            <button
              key={i}
              type="button"
              className={`${styles.dot} ${i === Math.min(view.active, last) ? styles.activeDot : ''}`}
              aria-label={`Go to slide ${i + 1}`}
              aria-current={i === Math.min(view.active, last) ? 'true' : undefined}
              onClick={() => {
                const el = track();
                if (el) scrollToSlide(el, i);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
