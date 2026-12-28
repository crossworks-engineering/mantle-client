/**
 * The made-up tables, drawings, formulas, tasks, events, Recall maps and
 * secrets of the shared workspaces (mock-shared.ts), each in the answer of the box's own tool.
 */
import type { Item } from './mock-shared';

export type WorkKind = 'draw' | 'tables' | 'formulas' | 'tasks' | 'events' | 'recall' | 'secrets';

const id = (n: number) => `71000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const DAY = 86_400_000;
const inDays = (d: number) => new Date(Date.now() + d * DAY).toISOString();

const TASKS = [
  {
    id: id(1),
    title: 'Replace the seal on pump P-101',
    body: 'The seal leaks a little at start.\n\n- Isolate the pump\n- Use the new seal kit\n\nSee [the guide](/pages/seal).',
    status: 'in_progress',
    priority: 'high',
    dueAt: inDays(2),
    tags: ['pumps'],
    todos: [
      { id: 'a', text: 'Order the seal kit', done: true },
      { id: 'b', text: 'Isolate the pump', done: false },
      { id: 'c', text: 'Test for leaks', done: false },
    ],
  },
  {
    id: id(2),
    title: 'Check the relief valves',
    body: '',
    status: 'open',
    priority: 'normal',
    dueAt: inDays(12),
    tags: ['valves'],
    todos: [],
  },
  {
    id: id(3),
    title: 'Order gaskets',
    body: '',
    status: 'blocked',
    priority: 'normal',
    dueAt: null,
    tags: [],
    todos: [],
  },
  {
    id: id(4),
    title: 'Paint the pump house',
    body: '',
    status: 'done',
    priority: 'low',
    dueAt: null,
    tags: [],
    todos: [],
  },
].map((t) => ({
  ...t,
  summary: null,
  rank: null,
  archivedAt: null,
  createdAt: inDays(-9),
  updatedAt: inDays(-1),
}));

/** The picture in the drawing, and the one on the first task. */
const PICTURE = id(90);
const LEAK = id(92);
const FILES = [
  { id: LEAK, filename: 'Leak at the seal.png', mimeType: 'image/png', sizeBytes: 182_000 },
  { id: id(91), filename: 'Seal kit.pdf', mimeType: 'application/pdf', sizeBytes: 74_000 },
];

const EVENTS = [
  { id: id(21), title: 'Pump shutdown', startsAt: inDays(3), location: 'Pump house' },
  { id: id(22), title: 'Safety walk', startsAt: inDays(9), location: 'North gate' },
].map((e) => ({
  ...e,
  endsAt: new Date(new Date(e.startsAt).getTime() + 7_200_000).toISOString(),
  body: 'Bring your lock and your tag.\nWe start at the gate.',
  summary: null,
  tags: ['shutdown'],
  recur: 'none',
  recurUntil: null,
  remindMinutesBefore: 60,
  remindAt: new Date(new Date(e.startsAt).getTime() - 3_600_000).toISOString(),
  reminderSentAt: null,
  timezone: 'UTC',
  createdAt: inDays(-4),
  updatedAt: inDays(-4),
}));

const TABLES = [
  { id: id(31), title: 'Pump register', icon: '⚙️' },
  { id: id(32), title: 'Flow readings', icon: null },
];
const TABS = [
  { id: 'pumps', name: 'Pumps' },
  { id: 'spares', name: 'Spares' },
];
const PUMP_COLUMNS = [
  { id: 'tag', name: 'Tag', type: 'text' },
  { id: 'service', name: 'Service', type: 'text' },
  {
    id: 'state',
    name: 'State',
    type: 'select',
    options: [
      { id: 'ok', label: 'Running' },
      { id: 'off', label: 'Stopped' },
    ],
  },
  { id: 'flow', name: 'Flow (m³/h)', type: 'number' },
  { id: 'cost', name: 'Upkeep', type: 'currency', format: { currency: 'USD', decimals: 2 } },
  { id: 'seen', name: 'Checked', type: 'checkbox' },
];
const SERVICES = ['Cooling water', 'Boiler feed', 'Fire water', 'Drains', 'Transfer'];
const pumpRows = SERVICES.map((service, i) => ({
  id: `r${i}`,
  cells: {
    tag: `P-10${i + 1}`,
    service,
    state: i === 3 ? 'Stopped' : 'Running',
    flow: 40 + i * 12,
    cost: 1250.5 + i * 300,
    seen: i % 2 === 0,
  },
}));
/** More rows than one page of the read holds. */
export const READINGS = 1500;
function grid(args: Record<string, unknown>) {
  const table = TABLES.find((t) => t.id === args.id);
  if (!table) return 'not found';
  if (args.grid !== true) return 'the screen asks for the grid';
  const from = Number(args.offset ?? 0);
  const size = Number(args.limit);
  const base = { ...table, tags: ['pumps'], summary: null, updated_at: inDays(-2) };
  if (table.id === TABLES[1]!.id) {
    const rows = Array.from({ length: READINGS }, (_, i) => ({
      id: `f${i}`,
      cells: { at: `Reading ${i + 1}`, flow: 40 + (i % 9) },
    })).slice(from, from + size);
    const columns = [
      { id: 'at', name: 'Reading', type: 'text' },
      { id: 'flow', name: 'Flow', type: 'number' },
    ];
    const aggregates = { flow: 'max' };
    return { ...base, tabs: [], tab_id: null, columns, aggregates, rows, total_rows: READINGS };
  }
  const spares = args.tab === 'spares';
  const rows = spares ? [{ id: 's1', cells: { part: 'Seal kit', stock: 4 } }] : pumpRows;
  return {
    ...base,
    tabs: TABS.map((t) => ({ ...t, rows: t.id === 'pumps' ? pumpRows.length : 1 })),
    tab_id: spares ? 'spares' : 'pumps',
    columns: spares
      ? [
          { id: 'part', name: 'Part', type: 'text' },
          { id: 'stock', name: 'In stock', type: 'number' },
        ]
      : PUMP_COLUMNS,
    aggregates: spares ? {} : { flow: 'sum' },
    rows,
    total_rows: rows.length,
  };
}

const DRAWING = { id: id(41), title: 'Pump loop' };
const shape = (n: number, type: string, at: [number, number, number, number], more = {}) => ({
  id: `e${n}`,
  type,
  x: at[0],
  y: at[1],
  width: at[2],
  height: at[3],
  angle: 0,
  strokeColor: '#1e1e1e',
  backgroundColor: 'transparent',
  fillStyle: 'solid',
  strokeWidth: 2,
  strokeStyle: 'solid',
  roughness: 1,
  opacity: 100,
  groupIds: [],
  frameId: null,
  roundness: null,
  seed: n,
  version: 1,
  versionNonce: n,
  isDeleted: false,
  boundElements: null,
  updated: 1,
  link: null,
  locked: false,
  ...more,
});
const words = (n: number, text: string, x: number, y: number) =>
  shape(n, 'text', [x, y, text.length * 10, 25], {
    text,
    originalText: text,
    fontSize: 20,
    fontFamily: 5,
    textAlign: 'left',
    verticalAlign: 'top',
    containerId: null,
    autoResize: true,
    lineHeight: 1.25,
  });
const arrow = (n: number, x: number, y: number, to: [number, number]) =>
  shape(n, 'arrow', [x, y, Math.abs(to[0]), Math.abs(to[1])], {
    points: [[0, 0], to],
    startBinding: null,
    endBinding: null,
    startArrowhead: null,
    endArrowhead: 'arrow',
    lastCommittedPoint: null,
    elbowed: false,
  });
const SCENE = {
  elements: [
    shape(1, 'rectangle', [0, 0, 200, 110], { backgroundColor: '#a5d8ff' }),
    words(2, 'Tank T-1', 55, 42),
    arrow(3, 210, 55, [130, 0]),
    shape(4, 'ellipse', [350, 0, 150, 110], { backgroundColor: '#b2f2bb' }),
    words(5, 'P-101', 398, 42),
    arrow(6, 510, 55, [130, 0]),
    shape(7, 'rectangle', [650, 0, 200, 110], { backgroundColor: '#ffec99' }),
    words(8, 'Cooler E-2', 700, 42),
    arrow(9, 750, 120, [0, 110]),
    shape(10, 'image', [650, 240, 200, 125], {
      fileId: 'picture',
      status: 'saved',
      scale: [1, 1],
      crop: null,
    }),
  ],
  appState: { viewBackgroundColor: '#ffffff' },
};
/** What a hostile box could add: HTML that the canvas would run. */
const TRAP = shape(11, 'iframe', [350, 200, 150, 120], {
  customData: { generationData: { status: 'done', html: '<p>Sign in again</p>' } },
});

const FORMULA = {
  id: id(51),
  title: 'Pump power',
  tags: ['pumps'],
  summary: 'The power a pump takes at its shaft.',
  updated_at: inDays(-6),
  spec: {
    id: 'pump-power',
    title: 'Pump power',
    unitSystem: 'SI',
    source: { standard: 'Plant handbook', sections: ['4.2'] },
    variables: [
      { symbol: 'Q', name: 'Flow', unit: 'm³/h', role: 'input' },
      { symbol: 'H', name: 'Head', unit: 'm', role: 'input' },
      { symbol: 'eta', name: 'Pump efficiency', role: 'input', value: 0.7 },
      { symbol: 'P', name: 'Shaft power', unit: 'kW', role: 'output' },
    ],
    expressions: [
      {
        id: 'shaft-power',
        equation: '4-1',
        resultSymbol: 'P',
        unit: 'kW',
        expression: 'Q * H / (367 * eta)',
        latex: 'P = \\frac{Q \\cdot H}{367 \\cdot \\eta}',
      },
    ],
    piecewise: [],
    lookups: [],
    classifications: [],
  },
  targets: [
    {
      id: 'shaft-power',
      kind: 'expression',
      produces: 'P',
      unverified: [],
      inputs: [
        { symbol: 'Q', name: 'Flow', unit: 'm³/h', required: true },
        { symbol: 'H', name: 'Head', unit: 'm', required: true },
        { symbol: 'eta', name: 'Pump efficiency', required: false, default: 0.7 },
      ],
    },
  ],
  coverage_gaps: [],
  dimension_issues: [],
};
function evaluate({ inputs, target }: Record<string, unknown>) {
  const { Q, H, eta = 0.7 } = inputs as Record<string, number>;
  if (!Q || !H) return "missing required input 'Q' (m³/h).";
  const value = Math.round((Q * H * 100) / (367 * eta)) / 100;
  return { value, target, trace: [{ kind: 'expression', id: target, value }] };
}

const opt = (target: string, label: string, use_when: string) => ({ label, use_when, target });
const MAP = {
  id: id(61),
  slug: 'pump-work',
  title: 'Pump work',
  enter_when: 'You plan or do work on a pump at the plant.',
  cards: [
    {
      node: 'start',
      kind: 'index',
      title: 'Pump work',
      use_when: '',
      body_md: 'Every pump job starts with the isolation. Then follow the card for the job.',
      options: [
        opt('isolate', 'Isolate the pump', 'Before you open any part of it'),
        opt('seal', 'Change a seal', 'The seal leaks or its time is up'),
        opt('vibration', 'Read the vibration', 'The pump is loud or warm'),
      ],
    },
    {
      node: 'isolate',
      kind: 'prompt',
      title: 'Isolate the pump',
      use_when: 'Someone asks how to make a pump safe to open',
      body_md:
        '1. Stop the motor.\n2. Close the suction and discharge valves.\n3. Put on your lock.',
      options: [opt('seal', 'Change a seal', 'The pump is isolated')],
    },
    {
      node: 'seal',
      kind: 'knowledge',
      title: 'Change a seal',
      use_when: '',
      body_md: 'Use the kit for the size of the shaft. **Never** use a seal twice.',
      options: [],
    },
    {
      node: 'vibration',
      kind: 'knowledge',
      title: 'Read the vibration',
      use_when: '',
      body_md: 'Above 7 mm/s, stop the pump and call the workshop.',
      options: [opt('isolate', 'Isolate the pump', 'It is above the limit')],
    },
  ].map((c) => ({ ...c, updated_at: inDays(-5) })),
};
function card(args: Record<string, unknown>) {
  const found = MAP.cards.find((c) => c.node === (args.target ?? 'start'));
  if (args.map !== MAP.id || !found) return 'No Recall map.';
  const { id: mapId, title, enter_when } = MAP;
  return {
    map: MAP.slug,
    ...found,
    version: 4,
    ...(args.cards === true
      ? {
          about: { id: mapId, title, enter_when },
          cards: MAP.cards.map(({ body_md: _body, ...c }) => c),
        }
      : {}),
  };
}

const SECRET = {
  id: id(70),
  title: 'Pump panel PIN',
  tags: ['pumps'],
  data: {
    description: 'Opens the control panel of pump P-101.',
    kind: 'password',
    has_note: true,
    field_count: 2,
  },
  updatedAt: inDays(-4),
};
/** Its value: made up, and never in the answer of a tool. */
export const SHARED_SECRET = {
  id: SECRET.id,
  payload: {
    note: 'The panel locks after three wrong tries.',
    fields: [
      { label: 'User', value: 'operator' },
      { label: 'PIN', value: 'mock-pin-4711' },
    ],
  },
};

/** The items of the workspace, as its folders list them. */
export const workItems = (folder: string): Record<WorkKind, Item[]> => ({
  tables: TABLES.map((t) => ({
    id: t.id,
    title: t.title,
    icon: t.icon ?? undefined,
    updatedAt: inDays(-2),
    ...(t.icon ? { folder } : {}),
  })),
  draw: [{ ...DRAWING, updatedAt: inDays(-3) }],
  formulas: [{ id: FORMULA.id, title: FORMULA.title, updatedAt: FORMULA.updated_at }],
  tasks: TASKS.map((t) => ({
    id: t.id,
    title: t.title,
    tags: t.tags,
    updatedAt: t.updatedAt,
    meta: { ...(t.dueAt ? { due: t.dueAt } : {}), done: t.status === 'done' },
  })),
  events: EVENTS.map((e) => ({
    id: e.id,
    title: e.title,
    updatedAt: e.updatedAt,
    meta: { start: e.startsAt },
  })),
  recall: [{ id: MAP.id, title: MAP.title, updatedAt: inDays(-5) }],
  secrets: [{ id: SECRET.id, title: SECRET.title, tags: SECRET.tags, updatedAt: SECRET.updatedAt }],
});

/** The box's answer to a read of one of these; a string is its error, null a
 *  tool that is not here. */
export function workAnswer(
  tool: string,
  args: Record<string, unknown>,
  held: (kind: WorkKind) => Item[],
): object | string | null {
  const here = (kind: WorkKind) => held(kind).some((i) => i.id === args.id);
  switch (tool) {
    case 'table_get':
      return here('tables') ? grid(args) : 'not found';
    case 'draw_get':
      if (!here('draw') || args.scene !== true) return 'not found';
      return {
        ...DRAWING,
        tags: ['pumps'],
        summary: null,
        scene: { ...SCENE, elements: [...SCENE.elements, TRAP] },
        file_refs: { picture: PICTURE },
      };
    case 'formula_get':
      return here('formulas') ? FORMULA : 'not found';
    case 'formula_evaluate':
      return here('formulas') ? evaluate(args) : 'not found';
    case 'task_list':
      return { tasks: TASKS, count: TASKS.length, total: TASKS.length, truncated: false };
    case 'task_get': {
      const task = here('tasks') && TASKS.find((t) => t.id === args.id);
      return task ? { ...task, files: task === TASKS[0] ? FILES : [] } : 'not found';
    }
    case 'recall_open':
    case 'recall_go':
      return held('recall').length ? card(args) : 'not found';
    case 'node_read':
      return held('secrets').some((i) => i.id === args.node_id) ? SECRET : 'not found';
    case 'event_get':
      return (here('events') && EVENTS.find((e) => e.id === args.id)) || 'not found';
  }
  return null;
}

/** What a picture of the drawing or of the first task shows: a task's file is
 *  served only when the task that holds it is named. */
export function workPicture(fileId: string | undefined, task: string | null): string | null {
  if (fileId === PICTURE) return 'Cooler E-2';
  return fileId === LEAK && task === TASKS[0]!.id ? 'Seal of P-101' : null;
}
