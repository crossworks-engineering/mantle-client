import { describe, expect, it } from 'vitest';
import {
  SMALL_FIRST_MIN_BYTES,
  shownOf,
  smallMounted,
  swapReduce,
  swapStart,
  wantsSmallFirst,
  type SwapEvent,
} from './picture-swap';

const run = (hasSmall: boolean, events: SwapEvent[]) =>
  events.reduce(swapReduce, swapStart(hasSmall));

describe('small copy first, then the original', () => {
  it('shows nothing, then the copy, then the original, which stays', () => {
    let s = swapStart(true);
    expect(shownOf(s)).toBe('loading');
    expect(smallMounted(s)).toBe(true);
    s = swapReduce(s, 'small-loaded');
    expect(shownOf(s)).toBe('small');
    s = swapReduce(s, 'full-loaded');
    expect(shownOf(s)).toBe('full');
    // The copy leaves the page once the original is in.
    expect(smallMounted(s)).toBe(false);
  });

  it('an original that comes first is shown, and a later copy does not take its place', () => {
    const s = run(true, ['full-loaded', 'small-loaded']);
    expect(shownOf(s)).toBe('full');
    expect(smallMounted(s)).toBe(false);
  });

  it('a copy that fails waits for the original', () => {
    let s = run(true, ['small-failed']);
    expect(shownOf(s)).toBe('loading');
    expect(smallMounted(s)).toBe(false);
    s = swapReduce(s, 'full-loaded');
    expect(shownOf(s)).toBe('full');
  });

  it('an original that fails after its copy keeps the copy', () => {
    expect(shownOf(run(true, ['small-loaded', 'full-failed']))).toBe('small');
  });

  it('fails only when neither loads', () => {
    expect(shownOf(run(true, ['full-failed']))).toBe('loading');
    expect(shownOf(run(true, ['full-failed', 'small-failed']))).toBe('failed');
    expect(shownOf(run(true, ['small-failed', 'full-failed']))).toBe('failed');
  });

  it('with no copy asked, the original alone decides', () => {
    expect(smallMounted(swapStart(false))).toBe(false);
    expect(shownOf(swapStart(false))).toBe('loading');
    expect(shownOf(run(false, ['full-loaded']))).toBe('full');
    expect(shownOf(run(false, ['full-failed']))).toBe('failed');
  });
});

describe('wantsSmallFirst', () => {
  const big = SMALL_FIRST_MIN_BYTES + 1;

  it('asks the copy of a large raster image', () => {
    for (const mimeType of [
      'image/png',
      'image/jpeg',
      'image/webp',
      'IMAGE/PNG; x=1',
      'image/heic',
    ]) {
      expect(wantsSmallFirst({ mimeType, sizeBytes: big }), mimeType).toBe(true);
    }
  });

  it('not of a small image, nor of one the brain makes no copy of', () => {
    expect(wantsSmallFirst({ mimeType: 'image/png', sizeBytes: SMALL_FIRST_MIN_BYTES })).toBe(
      false,
    );
    for (const mimeType of ['image/svg+xml', 'image/gif', 'application/pdf', '']) {
      expect(wantsSmallFirst({ mimeType, sizeBytes: big }), mimeType).toBe(false);
    }
  });
});
