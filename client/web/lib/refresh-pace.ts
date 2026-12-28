/**
 * How often live updates may make a screen load again.
 *
 * The brain says "something changed" for each file it reads, so a big
 * ingestion says it all day long, and a screen that loads its lists for each
 * one keeps the database busy that the ingestion needs. A pace lets a single
 * change show at once and holds a steady stream to one refresh each
 * REFRESH_EVERY_MS:
 *
 *  - a change waits REFRESH_SETTLE_MS, so what lands together is one refresh;
 *  - REFRESH_BURST refreshes may follow each other, one more is earned each
 *    REFRESH_EVERY_MS, and a change past them waits for the next one. No
 *    change is dropped: every one is followed by a refresh;
 *  - a hidden tab refreshes nothing, and once when it is looked at again.
 *
 * A person's own write does not go through here: it refreshes at once.
 */
export const REFRESH_SETTLE_MS = 300;
export const REFRESH_EVERY_MS = 10_000;
export const REFRESH_BURST = 3;

export type RefreshPace = {
  /** Something changed: refresh soon. */
  ping: () => void;
  /** Forget a refresh that waits (the screen closed). */
  stop: () => void;
};

const tabHidden = () => typeof document !== 'undefined' && document.visibilityState === 'hidden';

export function makeRefreshPace(run: () => void): RefreshPace {
  let left = REFRESH_BURST;
  let countedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let waitsForTab = false;

  const count = () => {
    const now = Date.now();
    left = Math.min(REFRESH_BURST, left + Math.max(0, now - countedAt) / REFRESH_EVERY_MS);
    countedAt = now;
  };
  const onVisible = () => {
    if (!tabHidden()) fire();
  };
  const unwatchTab = () => {
    if (waitsForTab) document.removeEventListener('visibilitychange', onVisible);
    waitsForTab = false;
  };
  function fire() {
    timer = null;
    if (tabHidden()) {
      if (!waitsForTab) document.addEventListener('visibilitychange', onVisible);
      waitsForTab = true;
      return;
    }
    unwatchTab();
    count();
    left = Math.max(0, left - 1);
    run();
  }
  return {
    ping: () => {
      if (timer || waitsForTab) return;
      count();
      timer = setTimeout(fire, REFRESH_SETTLE_MS + Math.max(0, 1 - left) * REFRESH_EVERY_MS);
    },
    stop: () => {
      if (timer) clearTimeout(timer);
      timer = null;
      unwatchTab();
    },
  };
}
