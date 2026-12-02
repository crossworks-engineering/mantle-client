import { describe, expect, it } from 'vitest';
import {
  agentName,
  backupTone,
  countText,
  factsAge,
  factsReasonText,
  FLEET_MATRIX_KEY,
  healthLabel,
  healthLevel,
  modelsInUse,
  signInLabel,
  sortByUse,
  boxUse,
  type FleetFacts,
} from './fleet-matrix';
import type { BoxStatus, BoxUsage } from './status';

const usage = (over: Partial<BoxUsage> = {}): BoxUsage => ({
  ...({
    state: 'quiet',
    daysSinceActive: 2,
    people: { total: 12, active1d: 0, active7d: 3, active30d: 5 },
    members: { total: 10, active7d: 2, active30d: 4 },
    week: { turns: [4, 30], connectorSessions: [40, 8], itemsAdded: [0, 0], appsOpened: [5, 5] },
    itemsOpened7d: 6,
    areas30d: {
      chat: 2,
      connector: 3,
      files: 1,
      pages: 1,
      notes: 0,
      tables: 0,
      present: 0,
      draw: 0,
      apps: 1,
      tasks: 0,
      recall: 0,
    },
  } as BoxUsage),
  ...over,
});

const status = (over: Partial<BoxStatus> = {}): BoxStatus => ({
  schema: 1,
  ts: '2026-11-10T00:00:00Z',
  build: { version: '0.500.42', gitSha: null, buildTime: null },
  process: { uptimeSec: 1, heapUsedBytes: 1, rssBytes: 1 },
  host: {
    scope: 'host',
    cpuLoadPct: 10,
    loadAvg: [0, 0, 0],
    cores: 4,
    mem: { usedBytes: 1, totalBytes: 2, usedPct: 50 },
    disk: { usedBytes: 1, totalBytes: 2, freeBytes: 1, usedPct: 40 },
  },
  postgres: { up: true, dbSizeBytes: 1, connections: 1, cacheHitPct: 99 },
  services: {
    objectStore: true,
    parser: { up: true, running: 0, queued: 0 },
    browser: null,
    documents: true,
    embedder: null,
    sandboxes: true,
    network: true,
  },
  spend: null,
  capacity: null,
  extraction: null,
  logins: null,
  degraded: [],
  ...over,
});

describe('the fleet matrix (phase 3)', () => {
  it('reads under the Fleet key, so a Fleet refresh reads it too', () => {
    expect(FLEET_MATRIX_KEY).toEqual(['fleet', 'matrix']);
  });

  it('says how current the facts are', () => {
    const now = Date.parse('2026-11-10T12:00:00Z');
    const facts = { at: '2026-11-10T11:55:00Z' } as FleetFacts;
    expect(factsAge({ facts: null, factsReason: null }, now)).toBe('none');
    expect(factsAge({ facts: null, factsReason: 'time' }, now)).toBe('none');
    expect(factsAge({ facts, factsReason: null }, now)).toBe('fresh');
    expect(factsAge({ facts, factsReason: 'unreachable' }, now)).toBe('stale');
    expect(
      factsAge({ facts: { ...facts, at: '2026-11-10T11:40:00Z' }, factsReason: null }, now),
    ).toBe('stale');
    expect(factsAge({ facts: { ...facts, at: 'garbage' }, factsReason: null }, now)).toBe('stale');
  });

  it('has words for each read failure', () => {
    expect(factsReasonText(null)).toBeNull();
    expect(factsReasonText('error')).toBe('The last read failed on this box.');
    expect(factsReasonText('not-https')).toBe('The box address is not HTTPS.');
    expect(factsReasonText('bad-reply')).toBe('The box gave a reply this box cannot read.');
    expect(factsReasonText('http-502')).toBe('The box answered HTTP 502.');
    expect(factsReasonText('new-code')).toBe('The last read failed.');
  });

  it('reads the health from the status numbers', () => {
    expect(healthLevel(null)).toBe('unknown');
    expect(healthLevel(status())).toBe('ok');
    expect(
      healthLevel(
        status({
          postgres: { up: false, dbSizeBytes: null, connections: null, cacheHitPct: null },
        }),
      ),
    ).toBe('crit');
    expect(healthLevel(status({ degraded: ['host.cpu'] }))).toBe('warn');
    const s = status();
    expect(healthLevel({ ...s, services: { ...s.services, embedder: false } })).toBe('warn');
    expect(
      healthLevel({
        ...s,
        services: { ...s.services, parser: { up: false, running: null, queued: null } },
      }),
    ).toBe('warn');
    expect(
      healthLevel({
        ...s,
        host: { ...s.host, disk: { usedBytes: 9, totalBytes: 10, freeBytes: 1, usedPct: 95 } },
      }),
    ).toBe('crit');
    expect(healthLabel('ok')).toBe('Healthy');
    expect(healthLabel('warn')).toBe('Warning');
    expect(healthLabel('crit')).toBe('Down');
    expect(healthLabel('unknown')).toBe('Not known');
  });

  it('names the sign-in mode, the backup and each agent', () => {
    expect(signInLabel('off')).toBe('Off');
    expect(signInLabel('optional')).toBe('Optional');
    expect(signInLabel('required')).toBe('Required');
    expect(backupTone(null)).toBe('none');
    expect(backupTone({ lastRunAt: 'x', ok: true, lastSuccessAt: 'x' })).toBe('ok');
    expect(backupTone({ lastRunAt: 'x', ok: false, lastSuccessAt: null })).toBe('bad');
    const a = { role: 'agent', provider: 'p', model: 'm', enabled: true, endpoint: '' };
    expect(agentName({ ...a, slug: 'coder', assigned: false })).toBe('coder');
    expect(agentName({ ...a, slug: null, assigned: true })).toBe('Own assistant');
    expect(agentName({ ...a, slug: null, assigned: false })).toBe('Custom agent');
  });

  it('lists each model in use once, most used first, without the ones off', () => {
    const agent = (model: string, enabled = true) => ({
      slug: null,
      role: 'agent',
      provider: 'openrouter',
      model,
      enabled,
      assigned: false,
      endpoint: '',
    });
    expect(
      modelsInUse({
        agents: [agent('b'), agent('a'), agent('b'), agent('c', false), agent('')],
        workers: [
          {
            kind: 'extract',
            provider: 'openrouter',
            model: 'a',
            enabled: true,
            default: true,
            endpoint: '',
          },
          { kind: 'x', provider: 'openai', model: 'a', enabled: true, default: true, endpoint: '' },
        ],
      }),
    ).toEqual([
      { provider: 'openrouter', model: 'a', uses: 2 },
      { provider: 'openrouter', model: 'b', uses: 2 },
      { provider: 'openai', model: 'a', uses: 1 },
    ]);
  });

  it('counts with the ones off', () => {
    expect(countText(1, 0, 'agent')).toBe('1 agent');
    expect(countText(3, 1, 'agent')).toBe('3 agents (1 off)');
    expect(countText(0, 0, 'worker')).toBe('0 workers');
  });
});

describe("a box's use in the matrix", () => {
  it('reads the state, the counted people and the days', () => {
    expect(boxUse(status({ usage: usage() }))).toEqual({
      state: 'quiet',
      label: 'Quiet',
      detail: '2 of 10 members · 2 days ago',
    });
    expect(boxUse(status({ usage: usage({ state: 'active', daysSinceActive: 0 }) })).detail).toBe(
      '2 of 10 members · today',
    );
    expect(boxUse(status({ usage: usage({ state: 'stale', daysSinceActive: null }) })).detail).toBe(
      '2 of 10 members · never active',
    );
  });

  it('counts every person on a box with no members, and says so', () => {
    const u = usage({ members: { total: 0, active7d: 0, active30d: 0 }, daysSinceActive: 1 });
    expect(boxUse(status({ usage: u })).detail).toBe('3 of 12 people · 1 day ago');
  });

  it('a box that sends no use is "No data", never stale', () => {
    const none = { state: 'none', label: 'No data', detail: null };
    // An earlier release sends no part; a failed count sends null; no status.
    expect(boxUse(status())).toEqual(none);
    expect(boxUse(status({ usage: null }))).toEqual(none);
    expect(boxUse(null)).toEqual(none);
  });

  it('sorts stale first, the longest without a person on top, no data last', () => {
    const row = (id: string, s: BoxStatus | null) => ({
      id,
      facts: s ? ({ status: s } as FleetFacts) : null,
    });
    const rows = [
      row('active', status({ usage: usage({ state: 'active', daysSinceActive: 0 }) })),
      row('old', status()),
      row('stale-20', status({ usage: usage({ state: 'stale', daysSinceActive: 20 }) })),
      row('quiet', status({ usage: usage() })),
      row('no-facts', null),
      row('stale-never', status({ usage: usage({ state: 'stale', daysSinceActive: null }) })),
      row('stale-60', status({ usage: usage({ state: 'stale', daysSinceActive: 60 }) })),
    ];
    expect(sortByUse(rows).map((r) => r.id)).toEqual([
      'stale-never',
      'stale-60',
      'stale-20',
      'quiet',
      'active',
      'old',
      'no-facts',
    ]);
    // The given rows are not changed.
    expect(rows[0]!.id).toBe('active');
  });

  it('a late use count is no health warning: use is not health', () => {
    expect(healthLevel(status({ degraded: ['usage'] }))).toBe('ok');
    expect(healthLevel(status({ degraded: ['usage', 'host.cpu'] }))).toBe('warn');
  });
});
