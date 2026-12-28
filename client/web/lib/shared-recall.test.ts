import { describe, expect, it } from 'vitest';
import { sharedRecallMap } from './shared-recall';

const ANSWER = {
  map: 'pump-work',
  version: 4,
  updated_at: '2026-12-01T00:00:00Z',
  about: { id: 'm1', title: 'Pump work', enter_when: 'Work on a pump' },
  cards: [
    {
      node: 'start',
      kind: 'index',
      title: 'Pump work',
      use_when: '',
      options: [
        { label: 'Seal', use_when: 'It leaks', target: 'seal' },
        { label: 'Valves', use_when: 'Else', target: 'valves', map: 'valves' },
      ],
    },
    { node: 'seal', kind: 'knowledge', title: 'Seal', use_when: '' },
  ],
};

describe('sharedRecallMap', () => {
  it('has the shape the graph and the card list read', () => {
    expect(sharedRecallMap(ANSWER)).toMatchObject({
      id: 'm1',
      slug: 'pump-work',
      title: 'Pump work',
      enterWhen: 'Work on a pump',
      nodes: [
        {
          slug: 'start',
          kind: 'index',
          options: [
            { label: 'Seal', useWhen: 'It leaks', targetSlug: 'seal' },
            { targetSlug: 'valves', targetMap: 'valves' },
          ],
        },
        { slug: 'seal', options: [], rank: 1 },
      ],
    });
  });

  it('takes a wrong answer of another box for none, and a wrong field for an empty one', () => {
    for (const bad of [null, 'text', {}, { about: { id: 'm1' } }, { cards: [] }]) {
      expect(sharedRecallMap(bad)).toBeNull();
    }
    const odd = { about: { id: 'm1', title: {} }, cards: [null, { node: 7, options: 'x' }] };
    expect(sharedRecallMap(odd)).toMatchObject({
      title: '',
      nodes: [{ slug: '', title: '', kind: 'knowledge', options: [] }],
    });
  });
});
