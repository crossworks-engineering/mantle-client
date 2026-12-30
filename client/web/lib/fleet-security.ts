/**
 * Security in the Control Center (docs/control-center.md in the mantle repo,
 * "Security"): how the machine of each box is protected. Each box checks
 * itself once an hour; the Control Center only reads the last result (`host`
 * in a box's facts, and in GET /api/box-status for its own). The brain holds
 * it to words of a fixed list, numbers and dates; null is "not known", and
 * says so here, never a guess. Pure, so it is unit-tested; the screen is
 * app/(app)/admin/fleet/security.
 */
import { formatDayMonthYear } from '@mantle/web-ui/lib/format-datetime';
import { boxName } from './fleet';
import { ageText } from './fleet-key-status';
import {
  factsAge,
  factsReasonText,
  signInLabel,
  type FleetFacts,
  type FleetMatrixRow,
} from './fleet-matrix';
import { SELF } from './fleet-status';
import { ccHref, type Tone } from './fleet-view';

/** Mirrors `HostCheck` in @mantle/client-types; declared here until the
 *  pinned contract carries it. */
export type HostCheck = {
  schema: 1;
  at: string;
  os: { id: string | null; version: string | null; supportEnds: string | null };
  firewall: {
    tool: 'ufw' | 'firewalld' | 'nftables' | 'iptables' | null;
    state: 'on' | 'partial' | 'off' | null;
  };
  bans: {
    tool: 'fail2ban' | 'crowdsec' | 'sshguard' | null;
    state: 'on' | 'off' | null;
    ssh: boolean | null;
    now: number | null;
  };
  ssh: { running: boolean | null; password: boolean | null; root: 'no' | 'keys' | 'yes' | null };
  updates: {
    auto: boolean | null;
    waiting: number | null;
    security: number | null;
    checked: string | null;
    restart: boolean | null;
    restartSince: string | null;
  };
  ports: number[] | null;
  diskEncrypted: boolean | null;
  clockSynced: boolean | null;
  certEnds: string | null;
  guard: { mode: 'off' | 'watch' | 'on' | null; lists: boolean | null };
};

/** The host check in an answer, or null: none sent (an earlier release, no
 *  updater, the check switched off). */
export function hostOf(answer: unknown): HostCheck | null {
  const host = (answer as { host?: HostCheck | null } | null | undefined)?.host;
  return host && host.schema === 1 ? host : null;
}

const DAY = 86_400_000;
/** The box looks every hour; two missed runs and it is old. */
export const CHECK_STALE_MS = 3 * 3_600_000;
/** What a box is expected to show the network: SSH and the front door. */
const USUAL_PORTS = [22, 80, 443];

export type CheckId =
  | 'firewall'
  | 'bans'
  | 'ssh'
  | 'signIn'
  | 'guard'
  | 'ports'
  | 'cert'
  | 'os'
  | 'auto'
  | 'updates'
  | 'restart'
  | 'clock'
  | 'disk';
export type Check = {
  id: CheckId;
  label: string;
  /** `bad` and `warn` need a look; `wait` is a word to know; `muted` is not
   *  known, or says nothing about the box. */
  tone: Tone | 'muted';
  /** Two or three words, for a pill. */
  value: string;
  detail: string;
  href?: string;
};
export type CheckGroup = { title: string; checks: Check[] };

const DISTRO: Record<string, string> = {
  ubuntu: 'Ubuntu',
  debian: 'Debian',
  rhel: 'Red Hat Enterprise Linux',
  rocky: 'Rocky Linux',
  almalinux: 'AlmaLinux',
  centos: 'CentOS',
  fedora: 'Fedora',
  amzn: 'Amazon Linux',
  sles: 'SUSE Linux Enterprise',
  'opensuse-leap': 'openSUSE Leap',
  alpine: 'Alpine Linux',
  arch: 'Arch Linux',
};

/** "Ubuntu 24.04.5 LTS". */
export function systemName(os: HostCheck['os']): string {
  if (!os.id) return 'System not known';
  return [DISTRO[os.id] ?? os.id, os.version].filter(Boolean).join(' ');
}

const UNKNOWN = { tone: 'muted', value: 'Not known' } as const;
const many = (n: number, one: string, more: string) => `${n} ${n === 1 ? one : more}`;
const daysTo = (day: string, now: number) => Math.floor((Date.parse(day) - now) / DAY);

type Line = Pick<Check, 'tone' | 'value' | 'detail'>;

function firewall({ firewall: f }: HostCheck): Line {
  switch (f.state) {
    case 'on':
      return {
        tone: 'ok',
        value: 'On',
        detail: `${f.tool ? `${f.tool}. ` : ''}It refuses what is not allowed.`,
      };
    case 'partial':
      return {
        tone: 'warn',
        value: 'Half on',
        detail: 'It guards IPv4 only, and the machine has a public IPv6 address.',
      };
    case 'off':
      return {
        tone: 'bad',
        value: 'Off',
        detail:
          'The machine lets all traffic in. A firewall of the hosting company does not show here.',
      };
    default:
      return { ...UNKNOWN, detail: 'The box could not read it.' };
  }
}

const BAN_TOOL = { fail2ban: 'fail2ban', crowdsec: 'CrowdSec', sshguard: 'SSHGuard' };

function bans({ bans: b, ssh }: HostCheck): Line {
  const now = b.now === null ? '' : ` ${many(b.now, 'address', 'addresses')} banned now.`;
  if (b.state === 'on') {
    const tool = b.tool ? BAN_TOOL[b.tool] : 'It';
    return b.ssh === false
      ? { tone: 'warn', value: 'Not for SSH', detail: `${tool} runs, but it does not watch SSH.` }
      : { tone: 'ok', value: 'On', detail: `${tool} bans who guesses.${now}` };
  }
  if (b.state === 'off') {
    return ssh.password
      ? { tone: 'bad', value: 'Off', detail: 'SSH takes passwords and nobody stops a guesser.' }
      : { tone: 'warn', value: 'Off', detail: 'No fail2ban or the like is running.' };
  }
  return { ...UNKNOWN, detail: 'The box could not read it.' };
}

function sshLine({ ssh: s }: HostCheck): Line {
  if (s.running === false) return { tone: 'ok', value: 'Off', detail: 'No SSH server is running.' };
  if (s.password === null && s.root === null) {
    return { ...UNKNOWN, detail: 'The box could not read it.' };
  }
  const root =
    s.root === 'yes'
      ? ' Root may sign in with one too.'
      : s.root === 'keys'
        ? ' Root signs in with a key only.'
        : s.root === 'no'
          ? ' Root may not sign in.'
          : '';
  if (s.password) {
    return { tone: 'bad', value: 'Takes passwords', detail: `A password opens it.${root}` };
  }
  if (s.root === 'yes') {
    return {
      tone: 'warn',
      value: 'Root allowed',
      detail: 'Keys only today, but root may sign in in every way that SSH takes.',
    };
  }
  return { tone: 'ok', value: 'Keys only', detail: `It takes no password.${root}` };
}

function signIn(mode: FleetFacts['signIn'] | null): Line {
  if (mode === null) return { ...UNKNOWN, detail: 'Not read yet.' };
  return {
    tone: mode === 'required' ? 'ok' : 'warn',
    value: signInLabel(mode),
    detail:
      mode === 'required'
        ? 'Everyone signs in with the company account.'
        : mode === 'optional'
          ? 'A MantleOS password still works.'
          : 'People sign in with a MantleOS password.',
  };
}

function guard({ guard: g }: HostCheck): Line {
  const lists = g.lists ? ' It takes the list of known attackers from your secwall server.' : '';
  switch (g.mode) {
    case 'on':
      return { tone: 'ok', value: 'Blocks', detail: `It refuses known attackers.${lists}` };
    case 'watch':
      return { tone: 'wait', value: 'Only watches', detail: `It refuses nobody yet.${lists}` };
    case 'off':
      return { tone: 'warn', value: 'Off', detail: 'No edge guard runs at the front door.' };
    default:
      return { ...UNKNOWN, detail: 'The box could not read it.' };
  }
}

function ports({ ports: p }: HostCheck): Line {
  if (p === null) return { ...UNKNOWN, detail: 'The box could not read it.' };
  const more = p.filter((n) => !USUAL_PORTS.includes(n));
  if (more.length === 0) {
    return { tone: 'ok', value: 'As expected', detail: `Open: ${p.join(', ') || 'none'}.` };
  }
  return {
    tone: 'warn',
    value: `${more.length} more`,
    detail: `Beside SSH and the web, programs listen on ${more.join(', ')}. A firewall may still close them.`,
  };
}

function cert({ certEnds: end }: HostCheck, now: number): Line {
  if (end === null) return { ...UNKNOWN, detail: 'The box could not read it.' };
  const left = daysTo(end, now);
  const day = formatDayMonthYear(end);
  if (left < 0) return { tone: 'bad', value: 'Ended', detail: `It ended on ${day}.` };
  return {
    tone: left < 14 ? 'warn' : 'ok',
    value: left < 14 ? `${many(left, 'day', 'days')} left` : 'Valid',
    detail: `Until ${day}. The box renews it by itself.`,
  };
}

function system({ os }: HostCheck, now: number): Line {
  const name = systemName(os);
  if (!os.supportEnds) {
    return { tone: 'muted', value: name, detail: 'The end of its support is not known.' };
  }
  const left = daysTo(os.supportEnds, now);
  const day = formatDayMonthYear(os.supportEnds);
  if (left < 0) {
    return { tone: 'bad', value: name, detail: `Its free security updates ended on ${day}.` };
  }
  return {
    tone: left < 180 ? 'warn' : 'ok',
    value: name,
    detail: `It gets security updates until ${day}.`,
  };
}

function auto({ updates: u }: HostCheck): Line {
  if (u.auto === null) return { ...UNKNOWN, detail: 'The box could not read it.' };
  return u.auto
    ? { tone: 'ok', value: 'On', detail: 'Security updates install by themselves.' }
    : { tone: 'warn', value: 'Off', detail: 'Somebody has to install security updates by hand.' };
}

function updates({ updates: u }: HostCheck, now: number): Line {
  if (u.security === null) return { ...UNKNOWN, detail: 'The box could not count them.' };
  const other = Math.max(0, (u.waiting ?? 0) - u.security);
  const rest = other > 0 ? ` ${many(other, 'other update waits', 'other updates wait')}.` : '';
  const old = u.checked !== null && now - Date.parse(u.checked) > 4 * DAY;
  const checked = u.checked ? ` List of ${formatDayMonthYear(u.checked)}.` : '';
  if (u.security > 0) {
    return {
      tone: 'warn',
      value: `${u.security} waiting`,
      detail: `${many(u.security, 'security update waits', 'security updates wait')}.${rest}${checked}`,
    };
  }
  return old
    ? {
        tone: 'warn',
        value: 'Old list',
        detail: `The box did not look for updates lately.${checked}`,
      }
    : { tone: 'ok', value: 'None waiting', detail: `${rest}${checked}`.trim() };
}

function restart({ updates: u }: HostCheck): Line {
  if (u.restart === null) return { ...UNKNOWN, detail: 'The box could not read it.' };
  if (!u.restart) return { tone: 'ok', value: 'Not needed', detail: 'Every update is in use.' };
  const since = u.restartSince ? ` since ${formatDayMonthYear(u.restartSince)}` : '';
  return {
    tone: 'warn',
    value: 'Needed',
    detail: `An installed update waits for a restart of the machine${since}.`,
  };
}

function clock({ clockSynced: c }: HostCheck): Line {
  if (c === null) return { ...UNKNOWN, detail: 'The box could not read it.' };
  return c
    ? { tone: 'ok', value: 'Right', detail: 'It follows a time server.' }
    : { tone: 'warn', value: 'Not synced', detail: 'It follows no time server. Sign-in needs it.' };
}

function disk({ diskEncrypted: d }: HostCheck): Line {
  if (d === null) return { ...UNKNOWN, detail: 'The box could not read it.' };
  return d
    ? { tone: 'ok', value: 'Encrypted', detail: 'The system encrypts the disk with the data.' }
    : {
        tone: 'muted',
        value: 'Not by the system',
        detail: 'The hosting company may encrypt it. That does not show here.',
      };
}

/** Every measure of one box, in one fixed order, so boxes compare. */
export function checksOf(
  host: HostCheck,
  mode: FleetFacts['signIn'] | null,
  boxId: string,
  now: number = Date.now(),
): CheckGroup[] {
  return [
    {
      title: 'Ways in',
      checks: [
        { id: 'firewall', label: 'Firewall', ...firewall(host) },
        { id: 'bans', label: 'Password guard', ...bans(host) },
        { id: 'ssh', label: 'SSH', ...sshLine(host) },
        { id: 'signIn', label: 'Company sign-in', ...signIn(mode), href: ccHref('sso', boxId) },
        { id: 'guard', label: 'Secwall', ...guard(host), href: ccHref('secwall', boxId) },
        { id: 'ports', label: 'Open ports', ...ports(host) },
        { id: 'cert', label: 'Certificate', ...cert(host, now) },
      ],
    },
    {
      title: 'Machine',
      checks: [
        { id: 'os', label: 'System', ...system(host, now) },
        { id: 'auto', label: 'Automatic updates', ...auto(host) },
        { id: 'updates', label: 'Security updates', ...updates(host, now) },
        { id: 'restart', label: 'Restart', ...restart(host) },
        { id: 'clock', label: 'Clock', ...clock(host) },
        { id: 'disk', label: 'Disk', ...disk(host) },
      ],
    },
  ];
}

/** One box on the screen. */
export type SecurityRow = {
  id: string;
  name: string;
  host: HostCheck | null;
  signIn: FleetFacts['signIn'] | null;
  /** Why there is no check, or why it may be old. */
  note: string | null;
  checks: Check[];
  groups: CheckGroup[];
};

function row(
  id: string,
  name: string,
  host: HostCheck | null,
  mode: FleetFacts['signIn'] | null,
  reason: string | null,
  now: number,
): SecurityRow {
  const groups = host ? checksOf(host, mode, id, now) : [];
  const old = host !== null && !(now - Date.parse(host.at) <= CHECK_STALE_MS);
  return {
    id,
    name,
    host,
    signIn: mode,
    note: host
      ? (reason ?? (old ? 'The box checks itself every hour, but it sent no newer check.' : null))
      : (reason ??
        'The box sends none. Update it, and see that its updater runs and MANTLE_HOST_CHECK is not off.'),
    checks: groups.flatMap((g) => g.checks),
    groups,
  };
}

/** A linked box, from its facts. */
export function linkedRow(m: FleetMatrixRow, now: number = Date.now()): SecurityRow {
  const why = m.facts && factsAge(m, now) !== 'stale' ? null : factsReasonText(m.factsReason);
  return row(m.id, boxName(m), hostOf(m.facts), m.facts?.signIn ?? null, why, now);
}

/** This box (the Control Center). `failed`: its own read did not work. */
export function selfRow(
  host: HostCheck | null,
  mode: FleetFacts['signIn'] | null,
  failed: boolean,
  now: number = Date.now(),
): SecurityRow {
  return row(SELF, 'This box', host, mode, failed ? 'Could not read this box.' : null, now);
}

/** How a box does, in one pill. */
export function summary(r: SecurityRow): { tone: Tone | 'muted'; label: string } {
  if (!r.host) return { tone: 'muted', label: 'No check yet' };
  const bad = r.checks.filter((c) => c.tone === 'bad').length;
  const warn = r.checks.filter((c) => c.tone === 'warn').length;
  if (bad > 0) return { tone: 'bad', label: `${bad} to fix` };
  if (r.note) return { tone: 'warn', label: 'Old check' };
  if (warn > 0) return { tone: 'warn', label: `${warn} to look at` };
  return { tone: 'ok', label: 'Good' };
}

/** "Ubuntu 24.04.5 LTS · checked 12 min ago". */
export function rowLine(r: SecurityRow, now: number = Date.now()): string {
  return r.host ? `${systemName(r.host.os)} · checked ${ageText(r.host.at, now)}` : 'Not checked';
}

/** What needs a look first: the most to fix, then the most to look at, then
 *  the boxes with no check, then by name. */
export function sortRows(rows: readonly SecurityRow[]): SecurityRow[] {
  const count = (r: SecurityRow, tone: string) => r.checks.filter((c) => c.tone === tone).length;
  const old = (r: SecurityRow) => (r.host && r.note ? 1 : 0);
  return [...rows].sort(
    (a, b) =>
      count(b, 'bad') - count(a, 'bad') ||
      old(b) - old(a) ||
      count(b, 'warn') - count(a, 'warn') ||
      Number(!!a.host) - Number(!!b.host) ||
      a.name.localeCompare(b.name),
  );
}

/** Per measure, the boxes that need a look, worst first: what to do next. */
export function openPoints(
  rows: readonly SecurityRow[],
): { check: Pick<Check, 'id' | 'label'>; tone: 'bad' | 'warn'; boxes: SecurityRow[] }[] {
  const out = new Map<string, { check: Check; tone: 'bad' | 'warn'; boxes: SecurityRow[] }>();
  for (const r of rows) {
    for (const c of r.checks) {
      if (c.tone !== 'bad' && c.tone !== 'warn') continue;
      const hit = out.get(c.id);
      if (!hit) out.set(c.id, { check: c, tone: c.tone, boxes: [r] });
      else {
        hit.boxes.push(r);
        if (c.tone === 'bad') hit.tone = 'bad';
      }
    }
  }
  return [...out.values()].sort(
    (a, b) =>
      Number(b.tone === 'bad') - Number(a.tone === 'bad') || b.boxes.length - a.boxes.length,
  );
}
