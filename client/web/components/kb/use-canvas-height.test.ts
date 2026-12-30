import { describe, expect, it } from 'vitest';
import { nextCanvasHeight, type CanvasHeight } from './use-canvas-height';

describe('the height of a running canvas', () => {
  const at = (height: number, width = 1036, grew = 0) => ({ height, width, grew });

  it('takes what the canvas answers, and settles', () => {
    const first = nextCanvasHeight(null, 1465.2, 1036);
    expect(first).toEqual(at(1466));
    expect(nextCanvasHeight(first, 1466, 1036)).toBe(first);
    // A picture came late, or a scroll bar went.
    expect(nextCanvasHeight(first, 1487, 1036)).toEqual(at(1487, 1036, 1));
  });

  it('follows the width, up and down, a little or a lot', () => {
    expect(nextCanvasHeight(at(1466), 2000, 1400)).toEqual(at(2000, 1400));
    expect(nextCanvasHeight(at(1466), 900, 640)).toEqual(at(900, 640));
    expect(nextCanvasHeight(at(1539), 1596, 1066)).toEqual(at(1596, 1066));
  });

  it('never goes up and down at one width', () => {
    const now = at(1296);
    expect(nextCanvasHeight(now, 1275, 1036)).toBe(now);
  });

  it('gives up on a canvas that grows with its frame, by a lot or a little', () => {
    expect(nextCanvasHeight(at(1680), 5040, 1036)).toBe('follows');
    let now: CanvasHeight = null;
    let answers = 0;
    for (let frame = 560; now !== 'follows'; answers++) {
      now = nextCanvasHeight(now, frame + 2, 1036);
      if (now && now !== 'follows') frame = now.height;
    }
    expect(answers).toBe(5);
    expect(nextCanvasHeight(now, 900, 640)).toBe('follows');
  });

  it('takes no odd answer, and none too tall', () => {
    for (const odd of [undefined, '900', NaN, Infinity, {}]) {
      expect(nextCanvasHeight(null, odd, 1036)).toBeNull();
    }
    expect(nextCanvasHeight(null, -5, 1036)).toEqual(at(0));
    expect(nextCanvasHeight(null, 1e9, 1036)).toEqual(at(20_000));
  });
});
