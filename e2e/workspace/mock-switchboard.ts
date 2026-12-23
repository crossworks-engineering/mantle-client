/**
 * The Switchboard's routes of the in-memory brain (brain docs/switchboard.md):
 * the company switch on the Control Center, and a box's own place in it.
 */
export type MockSwitchboard = {
  on: boolean;
  closed: boolean;
  /** GET /api/fleet/switchboard `boxes`. */
  boxes: {
    id: string;
    name: string;
    state: 'in' | 'out' | 'off';
    reason: string | null;
    people: number;
    waiting: number;
    lastSeenAt: string | null;
  }[];
};

export function newMockSwitchboard(): MockSwitchboard {
  const box = { state: 'in' as const, reason: null, people: 4, waiting: 0 };
  return {
    on: false,
    closed: false,
    boxes: [
      { ...box, id: 'b1', name: 'Plant one', lastSeenAt: new Date().toISOString() },
      { ...box, id: 'b2', name: 'Plant two', waiting: 2, lastSeenAt: null },
      {
        ...box,
        id: 'b3',
        name: 'Plant three',
        state: 'off',
        people: 0,
        reason: 'switch-off',
        lastSeenAt: null,
      },
    ],
  };
}

/** The answer, or null for a path that is not the Switchboard's. */
export function switchboardAnswer(
  s: MockSwitchboard,
  path: string,
  method: string,
  body: Record<string, unknown>,
): { status: number; body: unknown } | null {
  if (path === '/api/fleet/switchboard') {
    if (method === 'PUT') s.on = body.on === true;
    return { status: 200, body: { on: s.on, boxes: s.on ? s.boxes : [] } };
  }
  if (path === '/api/switchboard') {
    if (method === 'PATCH') s.closed = body.closed === true;
    const state = !s.on ? 'off' : s.closed ? 'out' : 'in';
    return {
      status: 200,
      body: {
        state,
        closed: s.closed,
        name: 'IT',
        connectedAt: state === 'in' ? new Date().toISOString() : null,
        error: null,
        boxes: state === 'in' ? [{ name: 'Plant one', people: 4 }] : [],
      },
    };
  }
  return null;
}
