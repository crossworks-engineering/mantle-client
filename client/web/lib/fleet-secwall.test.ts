import { describe, expect, it } from 'vitest';
import {
  boxesLine,
  callersOf,
  findCallers,
  guardState,
  hoursOf,
  rowId,
  secwallOrigin,
  secwallPath,
  sortRows,
  sumCounts,
  type SecwallBlock,
  type SecwallRow,
} from './fleet-secwall';

const zero = { list: 0, attack: 0, ban: 0 };
function row(name: string, secwall: Partial<NonNullable<SecwallRow['secwall']>> | null, list = 0) {
  return {
    boxId: name,
    name,
    secwallName: secwall && name.toLowerCase(),
    secwall: secwall && {
      mode: 'on',
      listSize: 10,
      lastReport: '2026-12-30T10:00:00.000Z',
      reporting: true,
      requestsRefused: {
        today: { ...zero, list },
        last7Days: { list: list * 2, attack: 1, ban: 0 },
        last30Days: { list: list * 3, attack: 1, ban: 2 },
      },
      ...secwall,
    },
  } satisfies SecwallRow as SecwallRow;
}
const block = (over: Partial<SecwallBlock>): SecwallBlock => ({
  box: 'a',
  at: '2026-12-30T10:00:00.000Z',
  address: '192.0.2.1',
  reason: 'list',
  lists: '',
  path: '/',
  count: 1,
  ...over,
});

describe('the state of a box', () => {
  it('names each state', () => {
    expect(guardState(row('A', null))).toBe('absent');
    expect(guardState(row('A', { lastReport: null, reporting: false, mode: null }))).toBe('never');
    expect(guardState(row('A', { reporting: false }))).toBe('silent');
    expect(guardState(row('A', { mode: 'watch' }))).toBe('watch');
    expect(guardState(row('A', {}))).toBe('on');
  });

  it('puts what needs a look first, then the busiest', () => {
    const rows = [
      row('Quiet', {}, 1),
      row('Busy', {}, 9),
      row('Watch', { mode: 'watch' }),
      row('Silent', { reporting: false }),
      row('Absent', null),
    ];
    expect(sortRows(rows, 'today').map((r) => r.name)).toEqual([
      'Silent',
      'Absent',
      'Watch',
      'Busy',
      'Quiet',
    ]);
    expect(boxesLine(rows)).toBe(
      '5 boxes: 2 blocking, 1 only watching, 1 not on secwall, 1 silent.',
    );
    expect(boxesLine([row('A', {})])).toBe('1 box: 1 blocking.');
  });

  it('adds the counts of the period, a box without secwall as none', () => {
    const rows = [row('A', {}, 2), row('B', {}, 3), row('C', null)];
    expect(sumCounts(rows, 'today')).toEqual({ list: 5, attack: 0, ban: 0 });
    expect(sumCounts(rows, 'last30Days')).toEqual({ list: 15, attack: 2, ban: 4 });
  });

  it('gives a box that only secwall knows its own id', () => {
    expect(rowId({ ...row('A', {}), boxId: null })).toBe('secwall:a');
  });
});

describe('the period', () => {
  const now = Date.UTC(2026, 11, 30, 6);
  it('starts where the UTC days of the counts start', () => {
    expect(hoursOf('today', now)).toBe(6);
    expect(hoursOf('last7Days', now)).toBe(6 * 24 + 6);
    // The brain takes no more than 720 hours.
    expect(hoursOf('last30Days', now + 18 * 3_600_000 - 1)).toBeLessThan(720);
    expect(hoursOf('today', Date.UTC(2026, 11, 30))).toBeGreaterThan(0);
  });
  it('asks for one box by its name on secwall', () => {
    expect(secwallPath('today', null, now)).toBe('/api/fleet/secwall?hours=6.000');
    expect(secwallPath('today', 'a&b', now)).toBe('/api/fleet/secwall?hours=6.000&box=a%26b');
  });
});

describe('the callers', () => {
  const blocks = [
    block({ at: '2026-12-30T10:00:00.000Z', path: '/.env', count: 2, lists: 'one, two' }),
    block({ at: '2026-12-30T09:00:00.000Z', address: '192.0.2.2', reason: 'attack', count: 9 }),
    block({ at: '2026-12-30T08:00:00.000Z', box: 'b', reason: 'ban', path: '/old', lists: 'two' }),
  ];
  const callers = callersOf(blocks, [row('A', {})]);
  it('makes one line per address, with its newest request', () => {
    expect(callers).toEqual([
      {
        address: '192.0.2.1',
        reasons: ['list', 'ban'],
        lists: ['one', 'two'],
        boxes: ['A', 'b'],
        requests: 3,
        last: '2026-12-30T10:00:00.000Z',
        path: '/.env',
      },
      expect.objectContaining({ address: '192.0.2.2', requests: 9 }),
    ]);
  });
  it('finds by address or list, newest or busiest first', () => {
    expect(findCallers(callers, ' TWO ', 'last').map((c) => c.address)).toEqual(['192.0.2.1']);
    expect(findCallers(callers, '', 'last')[0]!.address).toBe('192.0.2.1');
    expect(findCallers(callers, '', 'requests')[0]!.address).toBe('192.0.2.2');
  });
});

describe('the address a person types', () => {
  it('becomes one https origin, or nothing', () => {
    expect(secwallOrigin(' secwall.example.com ')).toBe('https://secwall.example.com');
    expect(secwallOrigin('https://Secwall.example.com/register?x=1')).toBe(
      'https://secwall.example.com',
    );
    expect(secwallOrigin('https://secwall.example.com:8443')).toBe(
      'https://secwall.example.com:8443',
    );
    for (const bad of [
      '',
      'http://secwall.example.com',
      'https://a:b@secwall.example.com',
      'x y',
    ]) {
      expect(secwallOrigin(bad)).toBeNull();
    }
  });
});
