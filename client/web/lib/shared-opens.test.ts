import { beforeEach, describe, expect, it, vi } from 'vitest';
import { openedIds, recordOpened } from './shared-opens';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  vi.stubGlobal('window', {
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
});

describe('Recent and Most used of a shared workspace', () => {
  it('lists the newest open first, or the most opened', () => {
    recordOpened('s', 'a', 1);
    recordOpened('s', 'a', 2);
    recordOpened('s', 'b', 3);
    expect(openedIds('s', 'recent')).toEqual(['b', 'a']);
    expect(openedIds('s', 'used')).toEqual(['a', 'b']);
  });

  it('keeps a list per tree, and ids only', () => {
    recordOpened('s', 'a', 1);
    expect(openedIds('other', 'recent')).toEqual([]);
    expect([...store.values()]).toEqual(['[{"id":"a","count":1,"at":1}]']);
  });

  it('starts empty on junk', () => {
    recordOpened('s', 'a', 1);
    store.set([...store.keys()][0]!, '{"x":1}');
    expect(openedIds('s', 'recent')).toEqual([]);
  });
});
