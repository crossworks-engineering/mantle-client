/**
 * Control Center > Security for the mock brain (mock-fleet.ts): the last
 * check of the machine of each box, as the brain gives it in a box's facts
 * and in GET /api/box-status. Made-up boxes only.
 */
import { boxAFacts, FLEET_BOX, type MockFleet } from './mock-fleet';

const day = (from: number) => new Date(Date.now() + from * 86_400_000).toISOString().slice(0, 10);
const ago = (min: number) =>
  new Date(Date.now() - min * 60_000).toISOString().replace(/\.\d+Z$/, 'Z');

type Host = Record<string, unknown> & { updates: Record<string, unknown> };

/** A well kept machine, looked at 12 minutes ago. */
export function goodHost(over: Record<string, unknown> = {}): Host {
  return {
    schema: 1,
    at: ago(12),
    os: { id: 'ubuntu', version: '24.04.5 LTS', supportEnds: day(880) },
    firewall: { tool: 'ufw', state: 'on' },
    bans: { tool: 'fail2ban', state: 'on', ssh: true, now: 3 },
    ssh: { running: true, password: false, root: 'keys' },
    updates: {
      auto: true,
      waiting: 4,
      security: 0,
      checked: day(0),
      restart: false,
      restartSince: null,
    },
    ports: [22, 80, 443],
    diskEncrypted: false,
    clockSynced: true,
    certEnds: day(62),
    guard: { mode: 'on', lists: true },
    ...over,
  };
}

/** This box, and six linked ones: good, one restart due, a weak one, one
 *  whose check is a day old, one of an earlier release, and one that was
 *  never read. */
export function withSecurity(f: MockFleet): MockFleet {
  const good = goodHost();
  const boxes: [string, string, Record<string, unknown> | undefined | null][] = [
    ['a1', 'North plant', good],
    [
      'a2',
      'South plant',
      goodHost({
        updates: { ...good.updates, security: 2, restart: true, restartSince: day(-9) },
      }),
    ],
    [
      'a3',
      'Old office server',
      goodHost({
        os: { id: 'debian', version: '11.11', supportEnds: day(-120) },
        firewall: { tool: null, state: 'off' },
        bans: { tool: null, state: 'off', ssh: null, now: null },
        ssh: { running: true, password: true, root: 'yes' },
        updates: { ...good.updates, auto: false, waiting: 61, security: 23 },
        ports: [22, 80, 443, 5432],
        diskEncrypted: null,
        guard: { mode: 'off', lists: false },
      }),
    ],
    ['a4', 'Test lab', goodHost({ at: ago(60 * 26), guard: { mode: 'watch', lists: true } })],
    ['a5', 'Training', undefined],
    ['a6', 'New site', null],
  ];
  const idOf = (n: string) => FLEET_BOX.id.replace(/^../, n);
  f.boxes = boxes.map(([n, label]) => ({
    ...FLEET_BOX,
    id: idOf(n),
    label,
    url: `https://${label.toLowerCase().replace(/ /g, '-')}.example.invalid`,
  }));
  f.facts = Object.fromEntries(
    boxes.map(([n, , host]) => [
      idOf(n),
      host === null
        ? { facts: null, factsReason: 'unreachable' }
        : {
            facts: {
              ...boxAFacts(new Date().toISOString()),
              signIn: n === 'a3' ? 'off' : 'required',
              ...(host && { host }),
            },
            factsReason: null,
          },
    ]),
  );
  return f;
}
