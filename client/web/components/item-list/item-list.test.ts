import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StatePill, pillState, stateLabel, stateTitle, type ItemState } from './state-pill';

/**
 * The shared state pill (item-list alignment): its words, which the trees
 * and the State filter share.
 */
describe('StatePill', () => {
  const states: ItemState[] = ['private', 'draft'];

  it('says each state in plain words, lower case, like [private]', () => {
    expect(states.map((st) => stateLabel(st))).toEqual(['private', 'draft']);
    for (const s of states) {
      const html = renderToStaticMarkup(createElement(StatePill, { state: s }));
      expect(html).toContain(`>${stateLabel(s)}<`);
      expect(html).toContain(`data-state="${s}"`);
      expect(html).toContain('rounded-full');
      // Ink roles only: a status fill used as text can vanish on some themes.
      expect(html).not.toMatch(/text-(info|warning|destructive|success)(?!-ink)\b/);
    }
  });

  it('has hover words for each state', () => {
    expect(stateTitle('private')).toBe('Private: only you can see it');
    expect(stateTitle('draft')).toBe('A draft shared with the team');
  });

  it('has no review pill (W5c): any other state shows as a draft', () => {
    for (const s of ['submitted', 'returned', 'with-admin', 'something-new', '']) {
      expect(pillState(s), s).toBe('draft');
      expect(stateLabel(s)).toBe('draft');
      const html = renderToStaticMarkup(createElement(StatePill, { state: s }));
      expect(html).toContain('data-state="draft"');
      expect(html).toContain('>draft<');
      expect(html).not.toMatch(/submitted|rejected|with admin/);
    }
  });
});
