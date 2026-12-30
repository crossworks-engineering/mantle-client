/**
 * Secwall on the in-memory brain (mantle docs/control-center.md, "Secwall"):
 * GET /api/fleet/secwall in the brain's shape, and the two key vault calls
 * that set and remove it (POST /api/keys, DELETE /api/keys/:id). Made-up
 * boxes and documentation addresses. The state hangs off the fleet object,
 * as mock-fleet-keys.ts does.
 */
import type { MockFleet } from './mock-fleet';

type Counts = { list: number; attack: number; ban: number };
type Block = {
  box: string;
  at: string;
  address: string;
  reason: 'list' | 'attack' | 'ban';
  lists: string;
  path: string;
  count: number;
};
type Row = {
  boxId: string | null;
  name: string;
  secwallName: string | null;
  secwall: {
    mode: 'on' | 'watch' | null;
    listSize: number | null;
    lastReport: string | null;
    reporting: boolean;
    requestsRefused: { today: Counts; last7Days: Counts; last30Days: Counts };
  } | null;
};
export type SecwallState = {
  /** This brain has no such route (an older release). */
  old: boolean;
  address: string | null;
  problem: 'address' | 'key' | 'unreachable' | 'reply' | null;
  /** A read of one box alone fails. */
  boxProblem: boolean;
  boxes: Row[];
  blocks: Block[];
  /** Every key vault write: POST bodies and deleted ids. */
  sent: { method: string; path: string; body: Record<string, unknown> }[];
  /** The `box` and `hours` of every read. */
  reads: { box: string | null; hours: string | null }[];
};

const KEY_ID = 'c1c1c1c1-c1c1-4c1c-8c1c-c1c1c1c1c1c1';
const ago = (min: number) => new Date(Date.now() - min * 60_000).toISOString();
const counts = (list: number, attack: number, ban: number): Counts => ({ list, attack, ban });
const NONE = { today: counts(0, 0, 0), last7Days: counts(0, 0, 0), last30Days: counts(0, 0, 0) };

function row(
  name: string,
  today: Counts | null,
  over: Partial<NonNullable<Row['secwall']>> = {},
  boxId: string | null = `box-${name}`,
): Row {
  const slug = name.toLowerCase().replaceAll(' ', '-');
  const times = (c: Counts, n: number) => counts(c.list * n + 3, c.attack * n, c.ban * n);
  return {
    boxId,
    name,
    secwallName: today && slug,
    secwall: today && {
      mode: 'on',
      listSize: 74_512,
      lastReport: ago(3),
      reporting: true,
      requestsRefused: { today, last7Days: times(today, 6), last30Days: times(today, 19) },
      ...over,
    },
  };
}

const PATHS = ['/.env', '/wp-login.php', '/.git/config', '/api/login', '/vendor/phpunit', '/'];
const LISTS = ['community blocklist', 'public scanners', 'top attackers'];

function exampleBlocks(): Block[] {
  const boxes = ['north-plant', 'south-plant', 'north-plant', 'archive', 'control-center'];
  return Array.from({ length: 140 }, (_, i) => {
    const reason = i % 7 === 3 ? 'attack' : i % 11 === 5 ? 'ban' : 'list';
    return {
      box: boxes[i % 5]!,
      at: ago(4 + i * 9),
      address: i % 9 === 8 ? `2001:db8::${(i % 40) + 10}` : `203.0.113.${((i * 37) % 70) + 5}`,
      reason,
      lists: reason === 'list' ? LISTS.slice(i % 3, (i % 3) + 1 + (i % 2)).join(', ') : '',
      path: PATHS[i % PATHS.length]!,
      count: 1 + ((i * 13) % 19),
    };
  });
}

const states = new WeakMap<MockFleet, SecwallState>();

/** The secwall state of `f`: not set up until `withSecwall`. */
export function secwallState(f: MockFleet): SecwallState {
  let s = states.get(f);
  if (!s) {
    s = {
      old: false,
      address: null,
      problem: null,
      boxProblem: false,
      boxes: [
        row('Control Center', counts(41, 2, 0), {}, 'self'),
        row('North plant', counts(212, 9, 14)),
        row('South plant', counts(96, 3, 2)),
        row('Harbour', counts(0, 0, 0), { mode: 'watch', requestsRefused: NONE }),
        row('Archive', counts(7, 0, 0), { lastReport: ago(190), reporting: false }),
        row('Training', null),
        row('Test bench', counts(0, 0, 0), {
          mode: null,
          listSize: null,
          lastReport: null,
          reporting: false,
          requestsRefused: NONE,
        }),
      ],
      blocks: exampleBlocks(),
      sent: [],
      reads: [],
    };
    states.set(f, s);
  }
  return s;
}

export function secwallAnswer(f: MockFleet, query: URLSearchParams) {
  const s = secwallState(f);
  if (s.old) return { status: 404, body: { error: 'not found' } };
  const box = query.get('box');
  s.reads.push({ box, hours: query.get('hours') });
  const problem = s.boxProblem && box !== null ? 'unreachable' : s.problem;
  const answers = s.address !== null && problem === null;
  const from = Date.now() - Number(query.get('hours') ?? 24) * 3_600_000;
  return {
    status: 200,
    body: {
      address: s.address,
      keyId: s.address === null ? null : KEY_ID,
      problem,
      boxes: answers ? s.boxes : [],
      blocks: answers
        ? s.blocks.filter((b) => (box === null || b.box === box) && Date.parse(b.at) >= from)
        : [],
    },
  };
}

/** The key vault's two calls for the `secwall` entry. */
export function secwallKeyAnswer(
  f: MockFleet,
  path: string,
  method: string,
  body: Record<string, unknown>,
): { status: number; body: unknown } | null {
  const s = secwallState(f);
  if (path === '/api/keys' && method === 'POST' && body.name === 'secwall') {
    s.sent.push({ method, path, body });
    s.address = (body.target as string[])[0]!;
    s.problem = body.value === 'wrong-key' ? 'key' : null;
    return { status: 200, body: { ok: true, id: KEY_ID } };
  }
  if (path === `/api/keys/${KEY_ID}` && method === 'DELETE') {
    s.sent.push({ method, path, body });
    s.address = null;
    s.problem = null;
    return { status: 200, body: { ok: true } };
  }
  return null;
}
