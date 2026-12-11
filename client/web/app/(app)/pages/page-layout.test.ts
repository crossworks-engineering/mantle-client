import { afterEach, describe, expect, it, vi } from 'vitest';
import { readPageSolid, setPageSolid } from './page-layout';

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

describe('page solid background', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('is solid when nothing is kept', () => {
    vi.stubGlobal('window', { localStorage: fakeStorage() });
    vi.stubGlobal('document', { cookie: '' });
    expect(readPageSolid()).toBe(true);
  });

  it('keeps the choice', () => {
    vi.stubGlobal('window', { localStorage: fakeStorage() });
    vi.stubGlobal('document', { cookie: '' });
    setPageSolid(false);
    expect(readPageSolid()).toBe(false);
    setPageSolid(true);
    expect(readPageSolid()).toBe(true);
  });
});
