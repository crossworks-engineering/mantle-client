/**
 * The Activity column's queue strip (activity-queue.ts): the `queue` block
 * of GET /api/activity as read, when the strip shows, the badge text and
 * the time-left words.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  badgeText,
  countText,
  queueAhead,
  queueHasWork,
  queueOf,
  timeLeftText,
  type ActivityQueue,
} from './activity-queue';

const q = (over: Partial<ActivityQueue> = {}): ActivityQueue => ({
  running: 0,
  waiting: 0,
  retrying: 0,
  doneLast10Min: 0,
  deadLettered: 0,
  busy: false,
  ...over,
});

describe('queueOf', () => {
  it('reads the block of a server that sends it', () => {
    const block = q({ running: 4, waiting: 412, retrying: 2, doneLast10Min: 38, busy: true });
    expect(queueOf({ active: [], recent: [], failures: [], queue: block })).toEqual(block);
  });

  it('is null for a server before the field, and for a null block', () => {
    expect(queueOf({ active: [], recent: [], failures: [] })).toBeNull();
    expect(queueOf({ active: [], recent: [], failures: [], queue: null })).toBeNull();
    expect(queueOf(null)).toBeNull();
  });

  it('is null for a block that is not the counts', () => {
    expect(queueOf({ queue: { running: 1 } })).toBeNull();
    expect(queueOf({ queue: { ...q(), waiting: '7' } })).toBeNull();
    expect(queueOf({ queue: { ...q(), waiting: -1 } })).toBeNull();
    expect(queueOf({ queue: { ...q(), waiting: Number.NaN } })).toBeNull();
  });

  it('takes busy only as true', () => {
    expect(queueOf({ queue: { ...q(), busy: 'yes' } })?.busy).toBe(false);
  });
});

describe('queueHasWork', () => {
  it('a quiet box shows no strip, also with old dead letters', () => {
    expect(queueHasWork(null)).toBe(false);
    expect(queueHasWork(q())).toBe(false);
    expect(queueHasWork(q({ deadLettered: 3 }))).toBe(false);
  });

  it('shows while items run, wait or retry', () => {
    expect(queueHasWork(q({ running: 1 }))).toBe(true);
    expect(queueHasWork(q({ waiting: 1 }))).toBe(true);
    expect(queueHasWork(q({ retrying: 1 }))).toBe(true);
  });

  it('items that just finished do not open it: a box that reads now and then stays quiet', () => {
    expect(queueHasWork(q({ doneLast10Min: 4 }))).toBe(false);
  });
});

describe('the counts as text', () => {
  it('groups thousands in a line', () => {
    expect(countText(412)).toBe('412');
    expect(countText(12345)).toBe('12,345');
  });

  it('keeps the rail badge short', () => {
    expect(badgeText(7)).toBe('7');
    expect(badgeText(999)).toBe('999');
    expect(badgeText(1000)).toBe('1k');
    expect(badgeText(1299)).toBe('1.2k');
    expect(badgeText(9999)).toBe('9.9k');
    expect(badgeText(12345)).toBe('12k');
    expect(badgeText(2_000_000)).toBe('1M+');
  });

  it('counts waiting and retry as the items ahead', () => {
    expect(queueAhead(q({ waiting: 5, retrying: 2, running: 9 }))).toBe(7);
  });
});

describe('timeLeftText', () => {
  it('gives no guess with nothing ahead or no rate', () => {
    expect(timeLeftText(q({ doneLast10Min: 30 }))).toBeNull();
    expect(timeLeftText(q({ waiting: 100 }))).toBeNull();
  });

  it('says minutes under an hour', () => {
    expect(timeLeftText(q({ waiting: 1, doneLast10Min: 100 }))).toBe('less than 1 min left');
    expect(timeLeftText(q({ waiting: 15, doneLast10Min: 30 }))).toBe('about 5 min left');
  });

  it('says hours to the ten minutes', () => {
    // 414 ahead at 38 in 10 min: about 109 min.
    expect(timeLeftText(q({ waiting: 412, retrying: 2, doneLast10Min: 38 }))).toBe(
      'about 1 h 50 min left',
    );
    expect(timeLeftText(q({ waiting: 360, doneLast10Min: 30 }))).toBe('about 2 h left');
  });

  it('never says 60 min: the hour takes over', () => {
    // 179 ahead at 30 in 10 min: 59.7 min.
    expect(timeLeftText(q({ waiting: 179, doneLast10Min: 30 }))).toBe('about 1 h left');
    expect(timeLeftText(q({ waiting: 177, doneLast10Min: 30 }))).toBe('about 59 min left');
  });

  it('says days from two days on, and no more than 30', () => {
    // 20,000 ahead at 10 in 10 min: 20,000 min, about 14 days.
    expect(timeLeftText(q({ waiting: 20_000, doneLast10Min: 10 }))).toBe('about 14 days left');
    expect(timeLeftText(q({ waiting: 1_000_000, doneLast10Min: 1 }))).toBe(
      'more than 30 days left',
    );
  });
});

describe('the strip in the column', () => {
  const src = readFileSync(fileURLToPath(new URL('./live-column.tsx', import.meta.url)), 'utf8');

  it('links to Status only for a login that may open it', () => {
    expect(src).toContain("mayOpenPath(useViewerAreas(), '/status')");
  });

  it('stays outside the scroll area, under the one header', () => {
    expect(src.indexOf('<QueueStrip')).toBeGreaterThan(src.indexOf('Collapse activity'));
    expect(src.indexOf('<QueueStrip')).toBeLessThan(src.indexOf('overflow-y-auto scrollbar-thin'));
  });
});
