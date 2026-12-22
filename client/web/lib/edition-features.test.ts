import { describe, expect, it } from 'vitest';
import {
  editionFeatureFor,
  editionFeaturesOf,
  editionOffered,
  sharedNameOf,
  withEditionFeatures,
} from './edition-features';

describe('the edition switches', () => {
  it('reads only the keys the shell says are true', () => {
    expect([
      ...editionFeaturesOf({ features: { edition: { atlas: true, other: false } } }),
    ]).toEqual(['atlas']);
    // A base box, an older brain, no shell yet: none on.
    expect(editionFeaturesOf({ features: { edition: {} } }).size).toBe(0);
    expect(editionFeaturesOf({ features: { sync: true } }).size).toBe(0);
    expect(editionFeaturesOf(null).size).toBe(0);
    expect(editionFeaturesOf({ features: { edition: { atlas: 'yes' } } }).size).toBe(0);
  });

  it('names the switch of an edition screen and the paths under it', () => {
    expect(editionFeatureFor('/bulletin')).toBe('atlas');
    expect(editionFeatureFor('/bulletin?item=r1')).toBe('atlas');
    expect(editionFeatureFor('/bulletins')).toBeNull();
    expect(editionFeatureFor('/pages')).toBeNull();
  });

  it('offers an edition screen only when its switch is on', () => {
    expect(editionOffered('/bulletin', new Set())).toBe(false);
    expect(editionOffered('/bulletin', new Set(['atlas']))).toBe(true);
    expect(editionOffered('/pages', new Set())).toBe(true);
  });

  it("reads the edition's name for the Shared menu", () => {
    expect(sharedNameOf({ features: { sharedName: ' Atlas ' } })).toBe('Atlas');
    expect(sharedNameOf({ features: { sharedName: null } })).toBeNull();
    expect(sharedNameOf({ features: { sharedName: ' ' } })).toBeNull();
    expect(sharedNameOf(null)).toBeNull();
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
    expect(withEditionFeatures(groups, new Set(['atlas']))).toEqual(groups);
  });
});
