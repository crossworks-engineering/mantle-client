import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPEN_SEARCH_EVENT, openSearch, takeSearchQuery } from './open-search';

// The tests run in node: a bare EventTarget stands in for the window.
describe('openSearch', () => {
  afterEach(() => {
    takeSearchQuery();
    vi.unstubAllGlobals();
  });

  it('tells the shell to open, and hands the palette the words once', () => {
    const win = new EventTarget();
    vi.stubGlobal('window', win);
    const seen: string[] = [];
    win.addEventListener(OPEN_SEARCH_EVENT, () => seen.push('open'));
    openSearch('  intune  ');
    expect(seen).toEqual(['open']);
    expect(takeSearchQuery()).toBe('intune');
    expect(takeSearchQuery()).toBeNull();
  });

  it('blank words open the palette empty', () => {
    vi.stubGlobal('window', new EventTarget());
    openSearch('   ');
    expect(takeSearchQuery()).toBeNull();
  });
});
