/**
 * The one date and time format module for the client. Every date or time
 * the UI prints goes through a helper here, so a date reads the same on
 * every screen: en-GB, 24 hour, whatever the browser locale is.
 *
 *   formatDateTime      '19/05/2026, 10:38:41'  (contract)
 *   formatDate          '19/05/2026'            (contract)
 *   formatTime          '10:38:41'              (contract)
 *   formatDayTime       '17 Aug, 10:06'         (contract)
 *   formatClock         '10:06'
 *   formatDayMonth      '17 Aug'
 *   formatDayMonthYear  '17 Aug 2026'
 *   formatMonthYear     'Aug 2026'
 *   formatMonth         'Aug'
 *   formatWeekday       'Mon'
 *   formatLongDay       'Monday 17 August'
 *
 * Each takes Date | string | number | null | undefined and a `missing` text
 * (default 'never') for an empty or unparseable value. A weekday stamp is
 * built from the parts: `${formatWeekday(d)} ${formatDayTime(d)}` gives
 * 'Mon 17 Aug, 10:06'.
 *
 * A new shape gets a named helper here. No helper takes a locale, and ESLint
 * bans toLocaleDateString and toLocaleTimeString in the client.
 */
export * from '@mantle/client-types/lib/format-datetime';

import { formatDate } from '@mantle/client-types/lib/format-datetime';

type Input = Date | string | number | null | undefined;

/** One en-GB print; `missing` for an empty or unparseable value. */
function print(input: Input, opts: Intl.DateTimeFormatOptions, missing: string): string {
  if (input == null) return missing;
  const d = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(d.getTime())) return missing;
  return new Intl.DateTimeFormat('en-GB', opts).format(d);
}

/** '10:06': hours and minutes, 24 hour, no seconds. */
export function formatClock(input: Input, missing = 'never'): string {
  return print(input, { hour: '2-digit', minute: '2-digit', hour12: false }, missing);
}

/** '17 Aug': a day in a list row, where the year is plain from the context. */
export function formatDayMonth(input: Input, missing = 'never'): string {
  return print(input, { day: 'numeric', month: 'short' }, missing);
}

/** '17 Aug 2026': the day with its year, in words. */
export function formatDayMonthYear(input: Input, missing = 'never'): string {
  return print(input, { day: 'numeric', month: 'short', year: 'numeric' }, missing);
}

/** 'Aug 2026': a month, for a calendar header or an old row. */
export function formatMonthYear(input: Input, missing = 'never'): string {
  return print(input, { month: 'short', year: 'numeric' }, missing);
}

/** 'Aug': the month alone, for a month picker. */
export function formatMonth(input: Input, missing = 'never'): string {
  return print(input, { month: 'short' }, missing);
}

/** 'Mon': the weekday alone. Put it before formatDayMonth, formatDayTime or
 *  formatDayMonthYear for a weekday stamp. */
export function formatWeekday(input: Input, missing = 'never'): string {
  return print(input, { weekday: 'short' }, missing);
}

/** 'Monday 17 August': today in full words, for a clock or a greeting. The
 *  weekday is printed apart: ICU versions differ on a comma after it. */
export function formatLongDay(input: Input, missing = 'never'): string {
  const weekday = print(input, { weekday: 'long' }, '');
  if (!weekday) return missing;
  return `${weekday} ${print(input, { day: 'numeric', month: 'long' }, '')}`;
}

/**
 * The "updated" stamp for list cards: full-word relative time while the edit
 * is fresh — "just now", "1 hour ago", "3 days ago" — and the plain date
 * (`formatDate`, en-GB) once it is 5 days old or more, where "4 months ago"
 * would only make the reader do the maths.
 *
 * Reads the clock, so client-rendered surfaces only — an SSR'd card would
 * hydrate against a different "now".
 */
export function updatedAgo(value: Date | string | number | null | undefined): string {
  if (value == null) return 'never';
  const then = new Date(value).getTime();
  if (Number.isNaN(then)) return 'never';
  const seconds = Math.max(0, (Date.now() - then) / 1000);
  const DAY = 86_400;
  if (seconds >= 5 * DAY) return formatDate(value);
  if (seconds < 60) return 'just now';
  const unit = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'} ago`;
  if (seconds < 3600) return unit(Math.floor(seconds / 60), 'minute');
  if (seconds < DAY) return unit(Math.floor(seconds / 3600), 'hour');
  return unit(Math.floor(seconds / DAY), 'day');
}

/** Compact relative time for list rows ("4m", "3h", "2d", else a date).
 *  Reads the clock, so client-rendered surfaces only. */
export function timeAgo(iso: string): string {
  const then = new Date(iso).getTime();
  if (isNaN(then)) return '';
  const s = Math.max(0, (Date.now() - then) / 1000);
  if (s < 60) return 'now';
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86_400) return `${Math.floor(s / 3600)}h`;
  if (s < 7 * 86_400) return `${Math.floor(s / 86_400)}d`;
  return formatDate(iso);
}
