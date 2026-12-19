/**
 * The time zones a person picks from (Settings > Profile, the box setup).
 * The list is the browser's own IANA list (`Intl.supportedValuesOf`), so no
 * library and no list to keep up to date. UTC is always on it: some
 * browsers leave it out. A short list stands in where the browser has none.
 */

const FALLBACK = [
  'UTC',
  'Africa/Johannesburg',
  'America/Los_Angeles',
  'America/New_York',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'Europe/Berlin',
  'Europe/London',
];

/** Every IANA time zone this browser knows, sorted, UTC first. */
export function timeZoneIds(
  supported: ((key: 'timeZone') => string[]) | undefined = supportedValuesOf(),
): string[] {
  let ids: string[];
  try {
    ids = supported ? supported('timeZone') : [];
  } catch {
    ids = [];
  }
  if (ids.length === 0) ids = FALLBACK;
  const rest = [...new Set(ids)].filter((id) => id !== 'UTC').sort();
  return ['UTC', ...rest];
}

function supportedValuesOf(): ((key: 'timeZone') => string[]) | undefined {
  const fn = (Intl as unknown as { supportedValuesOf?: (key: string) => string[] })
    .supportedValuesOf;
  return fn ? (key) => fn(key) : undefined;
}

/** The zone's offset from UTC at `at`, as "UTC+02:00" ("UTC" at zero).
 *  An id the browser does not know gives ''. */
export function utcOffset(id: string, at: Date = new Date()): string {
  try {
    const part = new Intl.DateTimeFormat('en-US', {
      timeZone: id,
      timeZoneName: 'longOffset',
    })
      .formatToParts(at)
      .find((p) => p.type === 'timeZoneName')?.value;
    if (!part) return '';
    // "GMT+02:00"; zero reads "GMT" or "GMT+00:00" by browser.
    return part === 'GMT' || part === 'GMT+00:00' ? 'UTC' : part.replace(/^GMT/, 'UTC');
  } catch {
    return '';
  }
}

/** How a zone reads in the list: its place, as a person says it
 *  ("Johannesburg"), and the region before it ("Africa"). */
export function timeZoneLabel(id: string): { place: string; region: string } {
  const parts = id.split('/');
  const place = (parts.length > 1 ? parts.slice(1).join(' / ') : id).replace(/_/g, ' ');
  const region = parts.length > 1 ? parts[0]!.replace(/_/g, ' ') : '';
  return { place, region };
}

/** The words a search matches for a zone: its id, its place, its region
 *  and its offset, so "johannesburg", "africa", "+02" and "utc+2" all find
 *  Africa/Johannesburg. */
export function timeZoneKeywords(id: string, at: Date = new Date()): string[] {
  const { place, region } = timeZoneLabel(id);
  const offset = utcOffset(id, at);
  // "UTC+02:00" is also typed "+2" or "utc+2".
  const short = offset.replace(/^UTC([+-])0?(\d+):00$/, 'UTC$1$2');
  return [id, place, region, offset, short, short.replace(/^UTC/, '')].filter(Boolean);
}
