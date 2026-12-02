/**
 * The extract queue's counts in the Activity column: the `queue` block of
 * GET /api/activity (the three extract lanes of the whole box, added).
 * Numbers only. Pure and dependency-free, so it is unit-testable (the
 * live-column component imports it).
 *
 * The block is read here, not from the contract type: a server before the
 * field sends none, and the column then shows no queue. So this client
 * works with an older server, and an older client ignores the field.
 */

export type ActivityQueue = {
  /** Items being read now. */
  running: number;
  /** Items that wait for a place. */
  waiting: number;
  /** Items that wait for another try. */
  retrying: number;
  /** Items finished in the last ten minutes. */
  doneLast10Min: number;
  /** Items that used up their tries. */
  deadLettered: number;
  /** The server's one busy rule (more than 50 waiting or in retry). */
  busy: boolean;
};

const count = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : null;

/** The queue block of an activity answer, or null: no block (an older
 *  server), a null block (the counts could not be read) or one that is not
 *  the counts. */
export function queueOf(data: unknown): ActivityQueue | null {
  if (!data || typeof data !== 'object') return null;
  const q = (data as { queue?: unknown }).queue;
  if (!q || typeof q !== 'object') return null;
  const r = q as Record<string, unknown>;
  const running = count(r.running);
  const waiting = count(r.waiting);
  const retrying = count(r.retrying);
  const doneLast10Min = count(r.doneLast10Min);
  const deadLettered = count(r.deadLettered);
  if (
    running === null ||
    waiting === null ||
    retrying === null ||
    doneLast10Min === null ||
    deadLettered === null
  ) {
    return null;
  }
  return { running, waiting, retrying, doneLast10Min, deadLettered, busy: r.busy === true };
}

/** Items not started yet: waiting, or waiting for another try. */
export function queueAhead(q: ActivityQueue): number {
  return q.waiting + q.retrying;
}

/** Whether the queue has work to show: an item is read, waits, or waits
 *  for another try. A quiet box shows no strip, so the column looks as it
 *  did: neither old dead letters nor the items that just finished open it
 *  (a box that reads one mail every few minutes would show it all day). */
export function queueHasWork(q: ActivityQueue | null): q is ActivityQueue {
  return !!q && q.running + q.waiting + q.retrying > 0;
}

/** A count for a line of text: 12345 is "12,345". */
export function countText(n: number): string {
  return n.toLocaleString('en-US');
}

/** A count for the collapsed rail's small badge: "412", "1.2k", "12k". */
export function badgeText(n: number): string {
  if (n < 1000) return String(n);
  if (n < 10_000) return `${(Math.floor(n / 100) / 10).toFixed(1).replace(/\.0$/, '')}k`;
  if (n < 1_000_000) return `${Math.floor(n / 1000)}k`;
  return '1M+';
}

/**
 * How long the items ahead take at the rate of the last ten minutes, as
 * words: "about 5 min left", "about 1 h 50 min left", "about 3 days left",
 * "more than 30 days left".
 * Null when nothing waits or nothing finished in the window: no rate, so
 * no guess. Derived on each render from the counts, never stored. It is an
 * estimate: a file may take a second or an hour.
 */
export function timeLeftText(q: ActivityQueue): string | null {
  const ahead = queueAhead(q);
  if (ahead <= 0 || q.doneLast10Min <= 0) return null;
  const minutes = (ahead / q.doneLast10Min) * 10;
  if (minutes < 1) return 'less than 1 min left';
  if (Math.round(minutes) < 60) return `about ${Math.round(minutes)} min left`;
  if (minutes < 48 * 60) {
    // To the ten minutes: an estimate does not earn the single minute.
    const rounded = Math.round(minutes / 10) * 10;
    const h = Math.floor(rounded / 60);
    const m = rounded % 60;
    return m === 0 ? `about ${h} h left` : `about ${h} h ${m} min left`;
  }
  const days = Math.round(minutes / (24 * 60));
  // A rate of one item in ten minutes says little about a month of work.
  return days > 30 ? 'more than 30 days left' : `about ${days} days left`;
}
