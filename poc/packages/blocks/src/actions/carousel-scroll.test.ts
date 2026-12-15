import { describe, expect, it } from 'vitest';
import { activeSlide, slideTarget, type TrackLike } from './carousel-scroll';

const track = (scrollLeft: number, offsets: number[], extra: Partial<TrackLike> = {}): TrackLike => ({
  scrollLeft,
  offsetLeft: 0,
  children: offsets.map((offsetLeft) => ({ offsetLeft })),
  ...extra,
});

describe('activeSlide', () => {
  it('is the slide whose start is nearest to the scroll position', () => {
    expect(activeSlide(track(0, [0, 100, 200]))).toBe(0);
    expect(activeSlide(track(90, [0, 100, 200]))).toBe(1);
    expect(activeSlide(track(160, [0, 100, 200]))).toBe(2);
  });

  it('counts from the start of the track, not of the page', () => {
    expect(activeSlide(track(100, [50, 150, 250], { offsetLeft: 50 }))).toBe(1);
  });

  it('is 0 without slides', () => {
    expect(activeSlide(track(0, []))).toBe(0);
  });
});

describe('slideTarget', () => {
  it('moves one slide at a time', () => {
    expect(slideTarget(track(0, [0, 100, 200]), 'next', 1)).toBe(1);
    expect(slideTarget(track(100, [0, 100, 200]), 'previous', 1)).toBe(0);
  });

  it('stops at the ends instead of going round', () => {
    expect(slideTarget(track(0, [0, 100, 200]), 'previous', 1)).toBe(0);
    expect(slideTarget(track(200, [0, 100, 200]), 'next', 1)).toBe(2);
  });

  it('cannot go past the last position from which a full screen of slides is visible', () => {
    expect(slideTarget(track(100, [0, 100, 200, 300]), 'next', 3)).toBe(1);
    expect(slideTarget(track(0, [0, 100, 200, 300]), 'next', 3)).toBe(1);
  });

  it('has nowhere to go without slides', () => {
    expect(slideTarget(track(0, []), 'next', 1)).toBe(0);
  });
});
