import { describe, expect, it } from 'vitest';
import { LOCK_ZONE, UNLOCK_STEP, measureAt, unlockedWidth } from './measure-lock';

describe('measureAt', () => {
  it('takes the width asked for when it is clear of the lock zone', () => {
    expect(measureAt(900, 1600, 480)).toEqual({ width: 900, lock: false });
  });

  it('never goes under the least width', () => {
    expect(measureAt(100, 1600, 480)).toEqual({ width: 480, lock: false });
  });

  it('locks once the edge comes within the zone of the room edge', () => {
    expect(measureAt(1600 - LOCK_ZONE, 1600, 480)).toEqual({ width: 1600 - LOCK_ZONE, lock: true });
    expect(measureAt(5000, 1600, 480)).toEqual({ width: 1600 - LOCK_ZONE, lock: true });
  });

  it('stays unlocked one pixel short of the zone', () => {
    expect(measureAt(1600 - LOCK_ZONE - 1, 1600, 480).lock).toBe(false);
  });

  it('locks in a room too small for the least width', () => {
    expect(measureAt(480, 400, 480)).toEqual({ width: 480, lock: true });
  });
});

describe('unlockedWidth', () => {
  it('puts the handle back from the edge, outside the zone', () => {
    const w = unlockedWidth(1600, 480);
    expect(w).toBe(1600 - UNLOCK_STEP);
    expect(measureAt(w, 1600, 480).lock).toBe(false);
  });

  it('never goes under the least width', () => {
    expect(unlockedWidth(300, 480)).toBe(480);
  });
});
