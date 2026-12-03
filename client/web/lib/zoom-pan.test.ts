import { describe, expect, it } from 'vitest';
import {
  FIT_VIEW,
  MIN_SCALE,
  ZOOM_STEP,
  clampScale,
  maxScaleFor,
  oneToOneScale,
  panBy,
  viewForKey,
  wheelFactor,
  zoomAt,
} from './zoom-pan';

describe('zoomAt', () => {
  it('keeps the point under the cursor where it is', () => {
    // A point 100 px right of centre, on a picture panned 20 px left.
    const v = { scale: 2, tx: -20, ty: 0 };
    const at = (view: typeof v, x: number) => (x - view.tx) / view.scale; // picture coordinate
    const before = at(v, 100);
    const next = zoomAt(v, 5, 100, 0, 8);
    expect(next.scale).toBe(5);
    expect(at(next, 100)).toBeCloseTo(before);
  });

  it('zooms about the centre when no point is given', () => {
    expect(zoomAt(FIT_VIEW, 3, 0, 0, 8)).toEqual({ scale: 3, tx: 0, ty: 0 });
  });

  it('holds the scale between a quarter of fit and the max', () => {
    expect(zoomAt(FIT_VIEW, 0.01, 0, 0, 8).scale).toBe(MIN_SCALE);
    expect(zoomAt(FIT_VIEW, 100, 0, 0, 8).scale).toBe(8);
    expect(clampScale(3, 8)).toBe(3);
  });
});

describe('maxScaleFor', () => {
  it('is 8 past fit, or four times the picture pixels when that is more', () => {
    expect(maxScaleFor(null)).toBe(8);
    expect(maxScaleFor(1)).toBe(8);
    // A drawing of 5400 px in a 900 px box: 100% is 6x, the max 24x.
    expect(maxScaleFor(6)).toBe(24);
  });
});

describe('panBy', () => {
  it('moves the pan and keeps the scale', () => {
    expect(panBy({ scale: 2, tx: 5, ty: 5 }, 10, -20)).toEqual({ scale: 2, tx: 15, ty: -15 });
  });
});

describe('wheelFactor', () => {
  it('zooms in on a wheel up, out on a wheel down, faster for a pinch', () => {
    expect(wheelFactor(-100, false)).toBeGreaterThan(1);
    expect(wheelFactor(100, false)).toBeLessThan(1);
    expect(wheelFactor(-10, true)).toBeGreaterThan(wheelFactor(-10, false));
    expect(wheelFactor(0, false)).toBe(1);
  });
});

describe('oneToOneScale', () => {
  const box = { width: 900, height: 600 };

  it('is the scale at which a picture pixel is one css px (contain)', () => {
    // 5400 x 3600 fits 900 x 600 at 1/6: 100% is 6 times fit.
    expect(oneToOneScale({ width: 5400, height: 3600 }, box, 'contain')).toBeCloseTo(6);
    // A small picture is blown up to fill the box at fit: 100% is below 1.
    expect(oneToOneScale({ width: 450, height: 300 }, box, 'contain')).toBeCloseTo(0.5);
  });

  it('is 1 for a small picture never blown up (scale-down)', () => {
    expect(oneToOneScale({ width: 450, height: 300 }, box, 'scale-down')).toBe(1);
    expect(oneToOneScale({ width: 5400, height: 3600 }, box, 'scale-down')).toBeCloseTo(6);
  });

  it('follows the tighter side', () => {
    // A tall picture: the height limits.
    expect(oneToOneScale({ width: 1000, height: 3000 }, box, 'contain')).toBeCloseTo(5);
  });

  it('is null while a size is not known', () => {
    expect(oneToOneScale(null, box, 'contain')).toBeNull();
    expect(oneToOneScale({ width: 10, height: 10 }, null, 'contain')).toBeNull();
    expect(oneToOneScale({ width: 0, height: 10 }, box, 'contain')).toBeNull();
    expect(oneToOneScale({ width: 10, height: 10 }, { width: 0, height: 0 }, 'contain')).toBeNull();
  });
});

describe('viewForKey', () => {
  const v = { scale: 2, tx: 10, ty: 0 };

  it('steps in and out about the centre', () => {
    expect(viewForKey('+', v, null, 8)?.scale).toBeCloseTo(2 * ZOOM_STEP);
    expect(viewForKey('=', v, null, 8)?.scale).toBeCloseTo(2 * ZOOM_STEP);
    expect(viewForKey('-', v, null, 8)?.scale).toBeCloseTo(2 / ZOOM_STEP);
  });

  it('0 is fit, the reset; 1 is 100% once the size is known', () => {
    expect(viewForKey('0', v, 6, 24)).toEqual(FIT_VIEW);
    expect(viewForKey('1', v, 6, 24)).toEqual({ scale: 6, tx: 0, ty: 0 });
    expect(viewForKey('1', v, null, 8)).toBeNull();
  });

  it('leaves other keys alone', () => {
    expect(viewForKey('a', v, 6, 24)).toBeNull();
    expect(viewForKey('Escape', v, 6, 24)).toBeNull();
  });
});
