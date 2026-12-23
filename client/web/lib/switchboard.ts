/**
 * The Switchboard (brain docs/switchboard.md): direct chats between people on
 * the boxes of one company. GET and PUT /api/fleet/switchboard hold the
 * company switch and how each box stands (the Control Center); GET and PATCH
 * /api/switchboard hold a box's own place in it and its opt-out. Both exist
 * only while the edition switch `switchboard` is on. The shapes are local
 * until the contract package carries them. Pure, so it is unit-tested.
 */
import { FLEET_PATH, reasonText } from './fleet';
import type { Tone } from './fleet-view';

export const SWITCHBOARD_SWITCH = 'switchboard';

export const FLEET_SWITCHBOARD_PATH = `${FLEET_PATH}/switchboard`;
export const FLEET_SWITCHBOARD_KEY = ['fleet', 'switchboard'] as const;
export const SWITCHBOARD_PATH = '/api/switchboard';
export const SWITCHBOARD_KEY = [SWITCHBOARD_PATH] as const;

export type FleetSwitchboardBox = {
  id: string;
  name: string;
  /** `out`: the box opted out. `off`: it is not on (`reason`). */
  state: 'in' | 'out' | 'off';
  reason: string | null;
  people: number;
  /** Lines the box has not taken yet. */
  waiting: number;
  lastSeenAt: string | null;
};

export type FleetSwitchboard = { on: boolean; boxes: FleetSwitchboardBox[] };

export type BoxSwitchboard = {
  state: 'in' | 'out' | 'off';
  closed: boolean;
  /** This box's name on the other boxes. */
  name: string | null;
  connectedAt: string | null;
  error: string | null;
  boxes: { name: string; people: number }[];
};

export const peopleText = (n: number): string => (n === 1 ? '1 person' : `${n} people`);

/** A box goes stale past this: it answers a ping every 20 seconds. */
const SEEN_MS = 2 * 60_000;

/** How one box stands on the company's Switchboard. */
export function switchboardBoxLine(
  b: FleetSwitchboardBox,
  now: number = Date.now(),
): { tone: Tone | 'muted'; text: string; why: string | null } {
  if (b.state === 'out') {
    return { tone: 'muted', text: 'Opted out', why: 'An Admin of that box keeps it off.' };
  }
  if (b.state === 'off') {
    return {
      tone: 'warn',
      text: 'Not on',
      why:
        b.reason === 'switch-off'
          ? 'That box has no switchboard=on in its .env.'
          : (reasonText(b.reason) ?? 'It joins at the next run.'),
    };
  }
  const seen = b.lastSeenAt ? new Date(b.lastSeenAt).getTime() : NaN;
  return now - seen < SEEN_MS
    ? { tone: 'ok', text: 'Connected', why: null }
    : { tone: 'warn', text: 'Not connected', why: 'Messages wait for it, for 30 days.' };
}

/** The Overview card's line. */
export function switchboardCardLine(v: FleetSwitchboard | undefined): string {
  if (!v) return 'Loading…';
  if (!v.on) return 'Off: people chat on their own box only';
  const up = v.boxes.filter((b) => switchboardBoxLine(b).tone === 'ok').length;
  return `On: ${up} of ${v.boxes.length} connected`;
}

/** What a box's own Settings say about its place. */
export function ownSwitchboardLine(v: BoxSwitchboard): string {
  if (v.state === 'off') return 'The company switch is off. IT turns it on in the Control Center.';
  if (v.state === 'out') {
    return 'Nobody here is listed on another box, and no message goes to or comes from one.';
  }
  if (!v.connectedAt) return v.error ? `Not connected. ${v.error}` : 'Connecting…';
  const people = v.boxes.reduce((n, b) => n + b.people, 0);
  return `Connected${v.name ? ` as ${v.name}` : ''}: ${peopleText(people)} on ${
    v.boxes.length === 1 ? '1 other box' : `${v.boxes.length} other boxes`
  }.`;
}
