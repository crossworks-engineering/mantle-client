import { describe, expect, it } from 'vitest';
import {
  ownSwitchboardLine,
  switchboardBoxLine,
  switchboardCardLine,
  type BoxSwitchboard,
  type FleetSwitchboardBox,
} from './switchboard';

const NOW = Date.parse('2026-12-23T12:00:00Z');
const box = (over: Partial<FleetSwitchboardBox>): FleetSwitchboardBox => ({
  id: 'a',
  name: 'Plant one',
  state: 'in',
  reason: null,
  people: 3,
  waiting: 0,
  lastSeenAt: '2026-12-23T11:59:40Z',
  ...over,
});

describe('how a box stands on the Switchboard', () => {
  it('is connected while the hub heard it lately', () => {
    expect(switchboardBoxLine(box({}), NOW).text).toBe('Connected');
    expect(switchboardBoxLine(box({ lastSeenAt: '2026-12-23T11:50:00Z' }), NOW).text).toBe(
      'Not connected',
    );
    expect(switchboardBoxLine(box({ lastSeenAt: null }), NOW).text).toBe('Not connected');
  });

  it('says why a box is not on', () => {
    expect(switchboardBoxLine(box({ state: 'out' }), NOW).text).toBe('Opted out');
    expect(switchboardBoxLine(box({ state: 'off', reason: 'switch-off' }), NOW).why).toContain(
      '.env',
    );
    expect(switchboardBoxLine(box({ state: 'off', reason: 'unreachable' }), NOW).why).toContain(
      'HTTPS',
    );
    expect(switchboardBoxLine(box({ state: 'off' }), NOW).why).toBe('It joins at the next run.');
  });

  it('counts the connected boxes on the card', () => {
    expect(switchboardCardLine(undefined)).toBe('Loading…');
    expect(switchboardCardLine({ on: false, boxes: [] })).toMatch(/^Off/);
    expect(switchboardCardLine({ on: true, boxes: [box({ lastSeenAt: null })] })).toBe(
      'On: 0 of 1 connected',
    );
  });
});

describe("a box's own place", () => {
  const own: BoxSwitchboard = {
    state: 'in',
    closed: false,
    name: 'Plant one',
    connectedAt: '2026-12-23T11:00:00Z',
    error: null,
    boxes: [
      { name: 'IT', people: 1 },
      { name: 'Plant two', people: 4 },
    ],
  };

  it('counts the people it reaches', () => {
    expect(ownSwitchboardLine(own)).toBe('Connected as Plant one: 5 people on 2 other boxes.');
  });

  it('says why it reaches nobody', () => {
    expect(ownSwitchboardLine({ ...own, state: 'off' })).toContain('company switch is off');
    expect(ownSwitchboardLine({ ...own, state: 'out' })).toContain('Nobody here is listed');
    expect(ownSwitchboardLine({ ...own, connectedAt: null, error: 'No answer.' })).toBe(
      'Not connected. No answer.',
    );
    expect(ownSwitchboardLine({ ...own, connectedAt: null })).toBe('Connecting…');
  });
});
