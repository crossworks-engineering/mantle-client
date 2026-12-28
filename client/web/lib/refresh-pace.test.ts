import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makeRefreshPace, REFRESH_EVERY_MS, REFRESH_SETTLE_MS } from './refresh-pace';

let runs = 0;
const pace = () => makeRefreshPace(() => (runs += 1));

/** A document whose tab can be hidden and shown (the tests run without a DOM). */
function fakeTab() {
  const heard = new Set<() => void>();
  const tab = {
    visibilityState: 'visible',
    addEventListener: (_: string, cb: () => void) => heard.add(cb),
    removeEventListener: (_: string, cb: () => void) => heard.delete(cb),
  };
  vi.stubGlobal('document', tab);
  return {
    heard,
    show: (state: 'visible' | 'hidden') => {
      tab.visibilityState = state;
      for (const cb of [...heard]) cb();
    },
  };
}

beforeEach(() => {
  runs = 0;
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the pace of live refreshes', () => {
  it('a single change shows at once', () => {
    pace().ping();
    expect(runs).toBe(0);
    vi.advanceTimersByTime(REFRESH_SETTLE_MS);
    expect(runs).toBe(1);
    vi.advanceTimersByTime(60_000);
    expect(runs).toBe(1);
  });

  it('changes that land together are one refresh', () => {
    const p = pace();
    for (let i = 0; i < 50; i++) p.ping();
    vi.advanceTimersByTime(60_000);
    expect(runs).toBe(1);
  });

  it('a big ingestion refreshes about once each ten seconds, not for each file', () => {
    const p = pace();
    // Three minutes, two changes each second.
    for (let i = 0; i < 360; i++) {
      p.ping();
      vi.advanceTimersByTime(500);
    }
    expect(runs).toBeGreaterThanOrEqual(180_000 / REFRESH_EVERY_MS - 1);
    expect(runs).toBeLessThanOrEqual(180_000 / REFRESH_EVERY_MS + 3);
  });

  it('the last change of a burst is always followed by a refresh', () => {
    const p = pace();
    for (let i = 0; i < 10; i++) {
      p.ping();
      vi.advanceTimersByTime(REFRESH_SETTLE_MS);
    }
    const before = runs;
    p.ping();
    vi.advanceTimersByTime(REFRESH_EVERY_MS + REFRESH_SETTLE_MS);
    expect(runs).toBe(before + 1);
  });

  it('is quick again after a quiet time', () => {
    const p = pace();
    for (let i = 0; i < 40; i++) {
      p.ping();
      vi.advanceTimersByTime(500);
    }
    vi.advanceTimersByTime(60_000);
    const before = runs;
    p.ping();
    vi.advanceTimersByTime(REFRESH_SETTLE_MS);
    expect(runs).toBe(before + 1);
  });

  it('a hidden tab refreshes once, when it is shown', () => {
    const tab = fakeTab();
    const p = pace();
    tab.show('hidden');
    for (let i = 0; i < 100; i++) {
      p.ping();
      vi.advanceTimersByTime(1_000);
    }
    expect(runs).toBe(0);
    tab.show('visible');
    expect(runs).toBe(1);
    expect(tab.heard.size).toBe(0);
  });

  it('stop forgets a refresh that waits, hidden or not', () => {
    const tab = fakeTab();
    const p = pace();
    p.ping();
    p.stop();
    tab.show('hidden');
    p.ping();
    vi.advanceTimersByTime(REFRESH_SETTLE_MS);
    p.stop();
    tab.show('visible');
    vi.advanceTimersByTime(60_000);
    expect(runs).toBe(0);
    expect(tab.heard.size).toBe(0);
  });
});
