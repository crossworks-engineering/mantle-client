import { describe, expect, it } from 'vitest';
import {
  editionFeatureFor,
  editionFeaturesOf,
  editionOffered,
  withEditionFeatures,
} from './edition-features';

describe('the edition switches', () => {
  it('reads only the keys the shell says are true', () => {
    expect([
      ...editionFeaturesOf({ features: { edition: { bulletin: true, other: false } } }),
    ]).toEqual(['bulletin']);
    // A base box, an older brain, no shell yet: none on.
    expect(editionFeaturesOf({ features: { edition: {} } }).size).toBe(0);
    expect(editionFeaturesOf({ features: { sync: true } }).size).toBe(0);
    expect(editionFeaturesOf(null).size).toBe(0);
    expect(editionFeaturesOf({ features: { edition: { bulletin: 'yes' } } }).size).toBe(0);
  });

  it('names the switch of an edition screen and the paths under it', () => {
    expect(editionFeatureFor('/bulletin')).toBe('bulletin');
    expect(editionFeatureFor('/bulletin?item=r1')).toBe('bulletin');
    expect(editionFeatureFor('/bulletins')).toBeNull();
    expect(editionFeatureFor('/pages')).toBeNull();
  });

  it('offers an edition screen only when its switch is on', () => {
    expect(editionOffered('/bulletin', new Set())).toBe(false);
    expect(editionOffered('/bulletin', new Set(['bulletin']))).toBe(true);
    expect(editionOffered('/pages', new Set())).toBe(true);
  });

  it('takes the screen out of the nav, its head too, and drops an empty group', () => {
    const groups = [
      {
        label: 'Workspace',
        items: [{ href: '/pages' }, { href: '/bulletin' }],
        defaultHead: ['/pages', '/bulletin'],
      },
      { label: 'Only', items: [{ href: '/bulletin' }] },
    ];
    expect(withEditionFeatures(groups, new Set())).toEqual([
      { label: 'Workspace', items: [{ href: '/pages' }], defaultHead: ['/pages'] },
    ]);
    expect(withEditionFeatures(groups, new Set(['bulletin']))).toEqual(groups);
  });
});
