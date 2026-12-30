import { describe, expect, it } from 'vitest';
import {
  checksOf,
  hostOf,
  linkedRow,
  openPoints,
  rowLine,
  selfRow,
  sortRows,
  summary,
  systemName,
  type CheckId,
  type HostCheck,
} from './fleet-security';
import type { FleetFacts, FleetMatrixRow } from './fleet-matrix';

const NOW = Date.parse('2026-12-30T12:00:00Z');
/** A box with nothing to look at. */
const GOOD: HostCheck = {
  schema: 1,
  at: '2026-12-30T11:30:00Z',
  os: { id: 'ubuntu', version: '24.04.5 LTS', supportEnds: '2029-05-31' },
  firewall: { tool: 'ufw', state: 'on' },
  bans: { tool: 'fail2ban', state: 'on', ssh: true, now: 1 },
  ssh: { running: true, password: false, root: 'keys' },
  updates: {
    auto: true,
    waiting: 3,
    security: 0,
    checked: '2026-12-30',
    restart: false,
    restartSince: null,
  },
  ports: [22, 80, 443],
  diskEncrypted: false,
  clockSynced: true,
  certEnds: '2027-03-01',
  guard: { mode: 'on', lists: true },
};
const NOTHING: HostCheck = {
  schema: 1,
  at: GOOD.at,
  os: { id: null, version: null, supportEnds: null },
  firewall: { tool: null, state: null },
  bans: { tool: null, state: null, ssh: null, now: null },
  ssh: { running: null, password: null, root: null },
  updates: {
    auto: null,
    waiting: null,
    security: null,
    checked: null,
    restart: null,
    restartSince: null,
  },
  ports: null,
  diskEncrypted: null,
  clockSynced: null,
  certEnds: null,
  guard: { mode: null, lists: null },
};
const check = (host: HostCheck, id: CheckId, mode: FleetFacts['signIn'] | null = 'required') =>
  checksOf(host, mode, 'x', NOW)
    .flatMap((g) => g.checks)
    .find((c) => c.id === id)!;
const pill = (host: HostCheck, id: CheckId, mode?: FleetFacts['signIn'] | null) => {
  const c = check(host, id, mode);
  return [c.tone, c.value];
};
const self = (host: HostCheck | null, failed = false) => selfRow(host, 'required', failed, NOW);

describe('checksOf', () => {
  it('a well kept box is good, and says its system', () => {
    expect(summary(self(GOOD))).toEqual({ tone: 'ok', label: 'Good' });
    expect(rowLine(self(GOOD), NOW)).toBe('Ubuntu 24.04.5 LTS · checked 30 min ago');
    expect(check(GOOD, 'bans').detail).toBe('fail2ban bans who guesses. 1 address banned now.');
    expect(check(GOOD, 'updates').detail).toContain('3 other updates wait.');
  });

  it('what a box could not read is not known: never good, never bad', () => {
    for (const c of checksOf(NOTHING, null, 'x', NOW).flatMap((g) => g.checks)) {
      expect([c.id, c.tone]).toEqual([c.id, 'muted']);
    }
    expect(systemName(NOTHING.os)).toBe('System not known');
  });

  it('names what must be fixed', () => {
    const open: HostCheck = {
      ...GOOD,
      firewall: { tool: null, state: 'off' },
      bans: { tool: null, state: 'off', ssh: null, now: null },
      ssh: { running: true, password: true, root: 'yes' },
      os: { ...GOOD.os, supportEnds: '2026-06-01' },
      certEnds: '2026-12-01',
    };
    expect(summary(self(open))).toEqual({ tone: 'bad', label: '5 to fix' });
    expect(pill(open, 'ssh')).toEqual(['bad', 'Takes passwords']);
    // Keys only: no guesser can get in, so it is one to look at.
    expect(pill({ ...open, ssh: GOOD.ssh }, 'bans')).toEqual(['warn', 'Off']);
  });

  it('names what needs a look', () => {
    const p = (over: Partial<HostCheck>, id: CheckId) => pill({ ...GOOD, ...over }, id);
    expect(p({ firewall: { tool: 'ufw', state: 'partial' } }, 'firewall')[0]).toBe('warn');
    expect(p({ bans: { ...GOOD.bans, ssh: false } }, 'bans')).toEqual(['warn', 'Not for SSH']);
    expect(p({ ssh: { ...GOOD.ssh, root: 'yes' } }, 'ssh')).toEqual(['warn', 'Root allowed']);
    expect(p({ ports: [22, 443, 5432] }, 'ports')).toEqual(['warn', '1 more']);
    expect(p({ certEnds: '2027-01-05' }, 'cert')).toEqual(['warn', '5 days left']);
    expect(p({ guard: { mode: 'watch', lists: false } }, 'guard')).toEqual([
      'wait',
      'Only watches',
    ]);
    const u = GOOD.updates;
    expect(p({ updates: { ...u, security: 2 } }, 'updates')).toEqual(['warn', '2 waiting']);
    expect(p({ updates: { ...u, checked: '2026-12-01' } }, 'updates')).toEqual([
      'warn',
      'Old list',
    ]);
    expect(p({ updates: { ...u, restart: true } }, 'restart')).toEqual(['warn', 'Needed']);
    expect(pill(GOOD, 'signIn', 'optional')).toEqual(['warn', 'Optional']);
  });

  it('a disk the system does not encrypt is no fault: the host may do it', () => {
    expect(check(GOOD, 'disk').tone).toBe('muted');
  });
});

describe('rows', () => {
  const matrix = (over: Partial<FleetMatrixRow>, host?: HostCheck | null): FleetMatrixRow => ({
    id: 'b1',
    url: 'https://box-a.example.invalid',
    label: 'Box A',
    lastOkAt: null,
    lastReason: null,
    factsReason: null,
    facts: { at: '2026-12-30T11:58:00Z', signIn: 'off', host } as unknown as FleetFacts,
    ...over,
  });

  it('an older box, or one with no facts, has no check yet, and says why', () => {
    const old = linkedRow(matrix({}), NOW);
    expect(summary(old)).toEqual({ tone: 'muted', label: 'No check yet' });
    expect(old.note).toContain('Update it');
    const none = linkedRow(matrix({ facts: null, factsReason: 'unreachable' }), NOW);
    expect(none.note).toBeTruthy();
    expect(none.note).not.toContain('Update it');
    expect(hostOf({ host: { schema: 2 } })).toBeNull();
    expect(hostOf(null)).toBeNull();
  });

  it('an old check is never "Good"', () => {
    const old = { ...GOOD, at: '2026-12-30T08:00:00Z' };
    expect(summary(self(old))).toEqual({ tone: 'warn', label: 'Old check' });
    expect(summary(self(GOOD, true)).label).toBe('Old check');
    // The box itself is not reached: its last check stays, marked old.
    const lost = linkedRow(matrix({ factsReason: 'unreachable' }, GOOD), NOW);
    expect(lost.note).toBeTruthy();
    expect(summary(lost).tone).toBe('warn');
  });

  it('what needs a look is first, and each point names its boxes', () => {
    const bad = linkedRow(
      matrix({ id: 'bad', label: 'Bad' }, { ...GOOD, firewall: { tool: null, state: 'off' } }),
      NOW,
    );
    const warn = linkedRow(matrix({ id: 'warn', label: 'Warn' }, GOOD), NOW);
    const none = linkedRow(matrix({ id: 'none', label: 'None' }), NOW);
    const rows = sortRows([self(GOOD), none, warn, bad]);
    expect(rows.map((r) => r.id)).toEqual(['bad', 'warn', 'none', 'self']);
    expect(openPoints(rows).map((p) => [p.check.id, p.tone, p.boxes.map((b) => b.id)])).toEqual([
      ['firewall', 'bad', ['bad']],
      ['signIn', 'warn', ['bad', 'warn']],
    ]);
  });
});
