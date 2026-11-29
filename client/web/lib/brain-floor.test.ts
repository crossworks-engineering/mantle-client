import { describe, expect, it } from 'vitest';
import { BRAIN_FLOOR, belowFloor, updateNeeded } from './brain-floor';

describe('belowFloor', () => {
  it('is true for a brain below the floor', () => {
    expect(belowFloor('0.712.37')).toBe(true);
    expect(belowFloor('0.711.99')).toBe(true);
    expect(belowFloor('v0.607.0')).toBe(true);
  });

  it('is false at the floor and above', () => {
    expect(belowFloor(BRAIN_FLOOR)).toBe(false);
    expect(belowFloor('0.712.48')).toBe(false);
    expect(belowFloor('0.713.0')).toBe(false);
    expect(belowFloor('1.0.0')).toBe(false);
    expect(belowFloor('0.712.38-dev')).toBe(false);
  });

  it('is false for no version or one that is not a number', () => {
    expect(belowFloor(undefined)).toBe(false);
    expect(belowFloor('mock')).toBe(false);
    expect(belowFloor('')).toBe(false);
    expect(belowFloor(712)).toBe(false);
  });
});

describe('updateNeeded', () => {
  it('names the brain below the floor, on the same contract', () => {
    expect(updateNeeded({ version: '0.700.1', contractVersion: 1 }, 1)).toBe('brain');
  });

  it('names the side on the older wire contract', () => {
    expect(updateNeeded({ version: '0.712.48', contractVersion: 0 }, 1)).toBe('brain');
    expect(updateNeeded({ version: '0.712.48', contractVersion: 2 }, 1)).toBe('interface');
  });

  it('is null when they work together, or with no answer yet', () => {
    expect(updateNeeded({ version: '0.712.38', contractVersion: 1 }, 1)).toBeNull();
    expect(updateNeeded({ version: 'mock' }, 1)).toBeNull();
    expect(updateNeeded(undefined, 1)).toBeNull();
  });
});
