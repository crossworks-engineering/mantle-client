import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  formatClock,
  formatDayMonth,
  formatDayMonthYear,
  formatDayTime,
  formatLongDay,
  formatMonth,
  formatMonthYear,
  formatWeekday,
  timeAgo,
  updatedAgo,
} from './format-datetime';

// Fixed "now" so the relative maths is deterministic.
const NOW = new Date('2026-08-23T12:00:00Z');

// Built from local parts (a Monday), so the machine time zone cannot move
// the day or the hour: the helpers print in the same local zone.
const AT = new Date(2026, 7, 17, 10, 6, 41);

describe('the named shapes (en-GB, 24 hour)', () => {
  it('formatClock gives hours and minutes, no seconds, 24 hour', () => {
    expect(formatClock(AT)).toBe('10:06');
    expect(formatClock(new Date(2026, 7, 17, 21, 5))).toBe('21:05');
    expect(formatClock(new Date(2026, 7, 17, 0, 5))).toBe('00:05');
  });

  it('prints the day and the month in words, day first', () => {
    expect(formatDayMonth(AT)).toBe('17 Aug');
    expect(formatDayMonthYear(AT)).toBe('17 Aug 2026');
    expect(formatMonthYear(AT)).toBe('Aug 2026');
    expect(formatMonth(AT)).toBe('Aug');
    // 3 April, never 4 March.
    expect(formatDayMonth(new Date(2026, 3, 3))).toBe('3 Apr');
  });

  it('prints the weekday, short alone and long with the day', () => {
    expect(formatWeekday(AT)).toBe('Mon');
    expect(formatLongDay(AT)).toBe('Monday 17 August');
  });

  it('a weekday stamp is the parts put together', () => {
    expect(`${formatWeekday(AT)} ${formatDayTime(AT)}`).toBe('Mon 17 Aug, 10:06');
    expect(`${formatWeekday(AT)} ${formatDayMonthYear(AT)}, ${formatClock(AT)}`).toBe(
      'Mon 17 Aug 2026, 10:06',
    );
  });

  it('takes an ISO string and a number as well as a Date', () => {
    expect(formatDayMonthYear('2026-08-17T12:00:00Z')).toBe('17 Aug 2026');
    expect(formatDayMonthYear(AT.getTime())).toBe('17 Aug 2026');
    expect(formatClock(AT.toISOString())).toBe('10:06');
  });

  it('answers the missing text for an empty or unparseable value', () => {
    const helpers = [
      formatClock,
      formatDayMonth,
      formatDayMonthYear,
      formatMonthYear,
      formatMonth,
      formatWeekday,
      formatLongDay,
    ];
    for (const helper of helpers) {
      expect(helper(null)).toBe('never');
      expect(helper(undefined, '')).toBe('');
      expect(helper('not a date', '—')).toBe('—');
      expect(helper(new Date(NaN), '—')).toBe('—');
    }
  });
});

describe('timeAgo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('is compact while fresh: now, minutes, hours, days', () => {
    expect(timeAgo('2026-08-23T11:59:30Z')).toBe('now');
    expect(timeAgo('2026-08-23T11:56:00Z')).toBe('4m');
    expect(timeAgo('2026-08-23T09:00:00Z')).toBe('3h');
    expect(timeAgo('2026-08-21T12:00:00Z')).toBe('2d');
  });

  it('switches to the plain en-GB date at 7 days', () => {
    expect(timeAgo('2026-08-16T12:00:00Z')).toBe('16/08/2026');
    expect(timeAgo('2026-04-03T12:00:00Z')).toBe('03/04/2026');
  });

  it('answers an empty text for an unparseable value, "now" for a future one', () => {
    expect(timeAgo('not a date')).toBe('');
    expect(timeAgo('2026-08-23T12:00:05Z')).toBe('now');
  });
});

describe('updatedAgo', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('reads "just now" under a minute', () => {
    expect(updatedAgo('2026-08-23T11:59:30Z')).toBe('just now');
  });

  it('counts minutes and hours in full words, singular and plural', () => {
    expect(updatedAgo('2026-08-23T11:59:00Z')).toBe('1 minute ago');
    expect(updatedAgo('2026-08-23T11:15:00Z')).toBe('45 minutes ago');
    expect(updatedAgo('2026-08-23T11:00:00Z')).toBe('1 hour ago');
    expect(updatedAgo('2026-08-23T04:00:00Z')).toBe('8 hours ago');
  });

  it('counts days up to the 5-day threshold', () => {
    expect(updatedAgo('2026-08-22T11:00:00Z')).toBe('1 day ago');
    expect(updatedAgo('2026-08-19T12:00:01Z')).toBe('3 days ago');
  });

  it('switches to the plain date at 5 days and beyond', () => {
    expect(updatedAgo('2026-08-18T12:00:00Z')).toBe('18/08/2026');
    expect(updatedAgo('2026-05-19T10:38:41Z')).toBe('19/05/2026');
  });

  it('answers "never" for missing or unparseable values', () => {
    expect(updatedAgo(null)).toBe('never');
    expect(updatedAgo(undefined)).toBe('never');
    expect(updatedAgo('not a date')).toBe('never');
  });

  it('treats a clock-skewed future stamp as "just now"', () => {
    expect(updatedAgo('2026-08-23T12:00:05Z')).toBe('just now');
  });
});
