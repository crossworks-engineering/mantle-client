/**
 * Secwall in the Control Center (docs/control-center.md in the mantle repo,
 * "Secwall"): what the edge guard of each box refused, from the company's own
 * secwall server. The types mirror GET /api/fleet/secwall. The address and
 * the read key are one entry of the brain's key vault: this client sends the
 * key once and never gets it back. Pure, so it is unit-tested; the screen is
 * app/(app)/admin/fleet/secwall.
 */
import { FLEET_KEY, FLEET_PATH } from './fleet';
import type { Tone } from './fleet-view';

export const FLEET_SECWALL_PATH = `${FLEET_PATH}/secwall`;
export const FLEET_SECWALL_KEY = [...FLEET_KEY, 'secwall'];
export const SECWALL_GUIDE =
  'https://github.com/crossworks-engineering/mantle/blob/main/docs/guide/05-admin/14-secwall.md';
/** The brain answers no more blocks than this at once. */
export const SECWALL_MAX_BLOCKS = 2000;

export const REASONS = ['list', 'attack', 'ban'] as const;
export type Reason = (typeof REASONS)[number];
export const REASON_LABEL: Record<Reason, string> = {
  list: 'Known attacker',
  attack: 'Attack request',
  ban: 'Banned by the box',
};
/** The same, where room is short. */
export const REASON_SHORT: Record<Reason, string> = {
  list: 'Known',
  attack: 'Attack',
  ban: 'Banned',
};
export const REASON_HELP: Record<Reason, string> = {
  list: 'The address is on a list of known attackers.',
  attack: 'The request itself looked like an attack.',
  ban: 'The box shut the address out after repeated attacks.',
};

export const PERIODS = ['today', 'last7Days', 'last30Days'] as const;
export type Period = (typeof PERIODS)[number];
export const PERIOD_LABEL: Record<Period, string> = {
  today: 'Today',
  last7Days: '7 days',
  last30Days: '30 days',
};

export type Counts = Record<Reason, number>;
export type SecwallRow = {
  /** The box in this Control Center (`self`: its own); null: not linked here. */
  boxId: string | null;
  name: string;
  /** Null: secwall knows no box by this one's label or host name. */
  secwallName: string | null;
  secwall: {
    /** `watch` refuses nobody; null: no report yet. */
    mode: 'on' | 'watch' | null;
    listSize: number | null;
    lastReport: string | null;
    /** It reported in the last 15 minutes. */
    reporting: boolean;
    requestsRefused: Record<Period, Counts>;
  } | null;
};
export type SecwallBlock = {
  /** The box's name on secwall. */
  box: string;
  at: string;
  address: string;
  reason: Reason;
  lists: string;
  path: string;
  count: number;
};
export type FleetSecwall = {
  /** Null: not set up. */
  address: string | null;
  keyId: string | null;
  problem: 'address' | 'key' | 'unreachable' | 'reply' | null;
  boxes: SecwallRow[];
  /** Newest first. */
  blocks: SecwallBlock[];
};

/** Hours back to the start of the period: secwall counts in UTC days, so the
 *  callers then cover the same days as the counts. */
export function hoursOf(period: Period, now: number = Date.now()): number {
  const back = { today: 0, last7Days: 6, last30Days: 29 }[period];
  return Math.max(0.02, back * 24 + (now % 86_400_000) / 3_600_000);
}

export function secwallPath(period: Period, box: string | null, now?: number): string {
  const q = new URLSearchParams({ hours: hoursOf(period, now).toFixed(3) });
  if (box !== null) q.set('box', box);
  return `${FLEET_SECWALL_PATH}?${q}`;
}

export const total = (c: Counts): number => c.list + c.attack + c.ban;
export const refusedBy = (row: SecwallRow, period: Period): number =>
  row.secwall ? total(row.secwall.requestsRefused[period]) : 0;

export function sumCounts(rows: readonly SecwallRow[], period: Period): Counts {
  const out: Counts = { list: 0, attack: 0, ban: 0 };
  for (const r of rows) {
    for (const why of REASONS) out[why] += r.secwall?.requestsRefused[period][why] ?? 0;
  }
  return out;
}

export type GuardState = 'silent' | 'absent' | 'never' | 'watch' | 'on';
export const GUARD_STATE: Record<
  GuardState,
  { label: string; tone: Tone | 'muted'; count: string; help: string }
> = {
  silent: {
    label: 'Silent',
    tone: 'bad',
    count: 'silent',
    help: 'It sent no report for 15 minutes. It may still block. Check that the box runs and reaches secwall.',
  },
  absent: {
    label: 'Not on secwall',
    tone: 'warn',
    count: 'not on secwall',
    help: 'Secwall knows no box by this name. Make a key for it on secwall, under its label or its host name here.',
  },
  never: {
    label: 'No report yet',
    tone: 'warn',
    count: 'without a report yet',
    help: 'It has a key on secwall and has not used it. Put the edge guard lines in its .env, or update it.',
  },
  watch: {
    label: 'Only watches',
    tone: 'wait',
    count: 'only watching',
    help: 'It refuses nobody yet, so it has no callers to report. Set MANTLE_EDGE_GUARD=on in its .env to block.',
  },
  on: { label: 'Blocks', tone: 'ok', count: 'blocking', help: '' },
};
/** What needs a look first. */
const ORDER = Object.keys(GUARD_STATE) as GuardState[];

export function guardState({ secwall }: SecwallRow): GuardState {
  if (!secwall) return 'absent';
  if (!secwall.lastReport) return 'never';
  if (!secwall.reporting) return 'silent';
  return secwall.mode === 'on' ? 'on' : 'watch';
}

/** One row's own id on the screen. */
export const rowId = (r: SecwallRow): string => r.boxId ?? `secwall:${r.secwallName}`;

/** What needs a look first, then the busiest, then by name. */
export function sortRows(rows: readonly SecwallRow[], period: Period): SecwallRow[] {
  return [...rows].sort(
    (a, b) =>
      ORDER.indexOf(guardState(a)) - ORDER.indexOf(guardState(b)) ||
      refusedBy(b, period) - refusedBy(a, period) ||
      a.name.localeCompare(b.name),
  );
}

/** "8 boxes: 5 blocking, 2 only watching, 1 silent." */
export function boxesLine(rows: readonly SecwallRow[]): string {
  const parts = [...ORDER]
    .reverse()
    .map((s) => [rows.filter((r) => guardState(r) === s).length, GUARD_STATE[s].count] as const)
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${word}`);
  return `${rows.length} ${rows.length === 1 ? 'box' : 'boxes'}: ${parts.join(', ')}.`;
}

export type Caller = {
  address: string;
  reasons: Reason[];
  lists: string[];
  /** The boxes by their names here. */
  boxes: string[];
  requests: number;
  last: string;
  /** What it asked for last. */
  path: string;
};

const add = <T>(list: T[], v: T) => void (list.includes(v) || list.push(v));

/** One line per address, from the blocks (newest first). */
export function callersOf(
  blocks: readonly SecwallBlock[],
  rows: readonly SecwallRow[] = [],
): Caller[] {
  const nameOf = new Map(rows.map((r) => [r.secwallName, r.name]));
  const by = new Map<string, Caller>();
  for (const b of blocks) {
    let c = by.get(b.address);
    if (!c) {
      c = {
        address: b.address,
        reasons: [],
        lists: [],
        boxes: [],
        requests: 0,
        last: b.at,
        path: b.path,
      };
      by.set(b.address, c);
    }
    c.requests += b.count;
    add(c.reasons, b.reason);
    add(c.boxes, nameOf.get(b.box) ?? b.box);
    for (const l of b.lists ? b.lists.split(', ') : []) add(c.lists, l);
  }
  return [...by.values()];
}

/** The callers that fit the search, the newest or the busiest first. */
export function findCallers(
  callers: readonly Caller[],
  find: string,
  by: 'last' | 'requests',
): Caller[] {
  const q = find.trim().toLowerCase();
  return callers
    .filter((c) => !q || [c.address, ...c.lists].some((s) => s.toLowerCase().includes(q)))
    .sort((a, b) => (by === 'last' ? b.last.localeCompare(a.last) : b.requests - a.requests));
}

/** The server's https origin from what a person typed: a bare host name and
 *  the address of its page are taken too. Null: not an https address. */
export function secwallOrigin(typed: string): string | null {
  const s = typed.trim();
  if (!s) return null;
  try {
    const u = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : `https://${s}`);
    return u.protocol === 'https:' && !u.username && !u.password ? u.origin : null;
  } catch {
    return null;
  }
}

export function problemText(problem: NonNullable<FleetSecwall['problem']>): {
  title: string;
  text: string;
} {
  switch (problem) {
    case 'address':
      return {
        title: 'The address is missing',
        text: 'The key named secwall has no single https address. Type the address and the read key again.',
      };
    case 'key':
      return {
        title: 'Secwall refused the read key',
        text: 'Type the read key that is on the secwall server now.',
      };
    case 'unreachable':
      return {
        title: 'Secwall does not answer',
        text: 'The boxes stay protected without it. Check that the server runs, and its address.',
      };
    case 'reply':
      return {
        title: 'This is not a secwall server',
        text: 'The address answers something else. Check the address, or update secwall.',
      };
  }
}
