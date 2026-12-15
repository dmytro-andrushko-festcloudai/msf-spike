export interface TrackLike {
  scrollLeft: number;
  offsetLeft: number;
  children: ArrayLike<object>;
}

const startOf = (child: object) => (child as { offsetLeft?: number }).offsetLeft ?? 0;

/** The slide whose start is nearest to where the track is scrolled to. */
export function activeSlide(track: TrackLike): number {
  let best = 0;
  let distance = Infinity;
  for (let i = 0; i < track.children.length; i++) {
    const gap = Math.abs(startOf(track.children[i]!) - track.offsetLeft - track.scrollLeft);
    if (gap < distance) {
      distance = gap;
      best = i;
    }
  }
  return best;
}

/** One slide on from the current one, and never beyond the position from which a full screen of slides is shown. */
export function slideTarget(track: TrackLike, direction: 'next' | 'previous', visible: number): number {
  const last = Math.max(0, track.children.length - visible);
  const next = activeSlide(track) + (direction === 'next' ? 1 : -1);
  return Math.min(last, Math.max(0, next));
}

/** How many slides are on screen at the current width; the style carries it per device. */
export function visibleSlides(el: Element, fallback: number): number {
  const value = Number.parseInt(getComputedStyle(el).getPropertyValue('--msf-slides'), 10);
  return Number.isInteger(value) && value >= 1 ? value : fallback;
}

export function scrollToSlide(track: HTMLElement, index: number): void {
  const slide = track.children[index] as HTMLElement | undefined;
  if (slide) track.scrollTo({ left: slide.offsetLeft - track.offsetLeft, behavior: 'smooth' });
}

export function moveCarousel(root: Element | null, direction: 'next' | 'previous'): void {
  const track = root?.querySelector('[data-carousel-track]');
  if (!(track instanceof HTMLElement)) return;
  scrollToSlide(track, slideTarget(track, direction, visibleSlides(track, 1)));
}
