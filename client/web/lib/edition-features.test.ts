import { describe, expect, it } from 'vitest';
import { editionFeaturesOf } from './edition-features';

describe('the edition switches', () => {
  it('reads only the keys the shell says are true', () => {
    expect([
      ...editionFeaturesOf({ features: { edition: { switchboard: true, other: false } } }),
    ]).toEqual(['switchboard']);
    // No switch, an older brain, no shell yet: none on.
    expect(editionFeaturesOf({ features: { edition: {} } }).size).toBe(0);
    expect(editionFeaturesOf({ features: { sync: true } }).size).toBe(0);
    expect(editionFeaturesOf(null).size).toBe(0);
    expect(editionFeaturesOf({ features: { edition: { switchboard: 'yes' } } }).size).toBe(0);
  });
});
