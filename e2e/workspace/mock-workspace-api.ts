import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { expect, type Page } from '@playwright/test';
import { GONE_ROUTE, MEMBER_OPEN } from './shell-nav';
import { createMockChats, type MockChats } from './mock-chats';
import { createMockSecrets, type MockSecrets } from './mock-secrets';
import { newMockStatus, statusAnswer, type MockStatus } from './mock-status';
import { newMockSsoSetup, ssoSetupAnswer, type MockSsoSetup } from './mock-sso-setup';
import { loginSignInAnswer, newMockLoginSignIn, type MockLoginSignIn } from './mock-login-sign-in';
import { fleetAnswer, type MockFleet } from './mock-fleet';
import {
  sharedAnswer,
  sharedAppAnswer,
  sharedCanvasFrame,
  sharedPeerChange,
  sharedPicture,
  type MockSharedBox,
} from './mock-shared';
import { switchboardAnswer, type MockSwitchboard } from './mock-switchboard';

/**
 * An in-memory brain for the workspace specs (phase W5c: one shell for every
 * login): a real HTTP server in the spec process. The owner UI runs with
 * MANTLE_SERVER_ORIGIN pointed here (playwright.workspace.config.ts), so the
 * browser calls it cross-origin with the bearer the real /login form got
 * from POST /api/auth/token.
 *
 * Two logins, one password: an admin (every area, every workspace) and a
 * member (a Moderator of Team, a user of Field crew, and its private
 * workspace "Mo Member (only you)"). There is no client login since W8. GET
 * /api/shell answers each as the brain does (`role`, `loginId`,
 * `workspaces`, `areas`, `treeKinds`). Since W6b every login reads and
 * writes on the owner routes in its own scope: a member is refused
 * (403 member-login) every owner route that is not in
 * the brain's open list (MEMBER_OPEN in shell-nav.ts), a create names its
 * workspace with `?ws=` (403 workspace for one the login is not in), and the
 * retired routes answer 410. A member keeps /api/member/realtime and
 * /api/member/home. Every login's Home reads GET /api/home?ws= (task
 * d78e7bde: the current workspace's landing page, Desk here).
 * Every request is recorded with the role that sent it,
 * so a spec can assert what a login never asked for.
 *
 * Only what the specs need is answered. Anything else is a plain 404 (never
 * a 401, which would bounce the page to /login).
 */

export const MOCK_API_PORT = Number(process.env.E2E_WORKSPACE_API_PORT || 3922);
/** The "brain" origin the owner UI is started against. */
export const MOCK_API_ORIGIN = `http://127.0.0.1:${MOCK_API_PORT}`;

/** The one password of every mock login (a test value, nothing real). */
export const PASSWORD = 'workspace-e2e-password-1';

export type Role = 'admin' | 'member';

export const LOGINS: Record<Role, { email: string; name: string; loginId: string }> = {
  admin: {
    email: 'ada@example.invalid',
    name: 'Ada Admin',
    loginId: '48484848-4848-4484-8484-484848484848',
  },
  member: {
    email: 'mo@example.invalid',
    name: 'Mo Member',
    loginId: '49494949-4949-4494-8494-494949494949',
  },
};

export const WORKSPACES = {
  admin: { id: 'a0a0a0a0-a0a0-4a0a-8a0a-a0a0a0a0a0a0', name: 'Admin' },
  team: { id: 'b1b1b1b1-b1b1-4b1b-8b1b-b1b1b1b1b1b1', name: 'Team' },
  field: { id: 'c2c2c2c2-c2c2-4c2c-8c2c-c2c2c2c2c2c2', name: 'Field crew' },
  board: { id: 'd3d3d3d3-d3d3-4d3d-8d3d-d3d3d3d3d3d3', name: 'Board room' },
  desk: { id: 'e4e4e4e4-e4e4-4e4e-8e4e-e4e4e4e4e4e4', name: 'Client desk' },
  /** The member's private workspace (W6b): the brain names it "<name> (only
   *  you)" and the shell marks it `private: true` (fix round); the switcher
   *  calls it Only you by the mark. */
  own: { id: 'f5f5f5f5-f5f5-4f5f-8f5f-f5f5f5f5f5f5', name: 'Mo Member (only you)' },
} as const;
type WorkspaceKey = keyof typeof WORKSPACES;

/** Which workspaces each login is in (a Moderator of the ones marked). */
const MEMBERSHIP: Record<Role, { ws: WorkspaceKey; moderator: boolean }[]> = {
  admin: [
    { ws: 'admin', moderator: true },
    { ws: 'team', moderator: true },
    { ws: 'field', moderator: false },
    { ws: 'board', moderator: true },
    { ws: 'desk', moderator: true },
  ],
  member: [
    { ws: 'team', moderator: true },
    { ws: 'field', moderator: false },
    { ws: 'own', moderator: true },
  ],
};

/** The brain's pages, each in one workspace. The member's answers hold the
 *  pages of its own workspaces only; Board minutes and Brain policy are in
 *  none of them. */
export const PAGES = {
  policy: {
    id: '44444444-4444-4444-8444-444444444444',
    title: 'Brain policy',
    ws: 'admin',
  },
  handbook: {
    id: '55555555-5555-4555-8555-555555555555',
    title: 'Crew handbook',
    ws: 'team',
  },
  survey: {
    id: '77777777-7777-4777-8777-777777777777',
    title: 'Site survey',
    ws: 'field',
  },
  minutes: {
    id: '99999999-9999-4999-8999-999999999999',
    title: 'Board minutes',
    ws: 'board',
  },
} as const satisfies Record<string, { id: string; title: string; ws: WorkspaceKey }>;

/** The other lists' items (Notes, Files and Apps), one in Admin and one in
 *  Team each, so a switch shows which workspace a list was asked for. */
export const KIND_ITEMS = {
  notes: [
    { id: '41414141-4141-4414-8414-414141414141', title: 'Admin note', ws: 'admin' },
    { id: '42424242-4242-4424-8424-424242424242', title: 'Team note', ws: 'team' },
  ],
  files: [
    { id: '43434343-4343-4434-8434-434343434343', title: 'Admin file', ws: 'admin' },
    { id: '45454545-4545-4454-8454-454545454545', title: 'Team file', ws: 'team' },
  ],
  apps: [
    { id: '46464646-4646-4464-8464-464646464646', title: 'Admin app', ws: 'admin' },
    { id: '47474747-4747-4474-8474-474747474747', title: 'Team app', ws: 'team' },
  ],
} as const satisfies Record<string, { id: string; title: string; ws: WorkspaceKey }[]>;

/** The member's snapshot copy of an accepted page (W6b): read only, in its
 *  private workspace (no other login reads it); the member may delete it. */
export const COPY = {
  id: '88888888-8888-4888-8888-888888888888',
  title: 'My accepted rota',
  ws: 'own',
  snapshotOf: PAGES.handbook.id,
} as const satisfies { id: string; title: string; ws: WorkspaceKey; snapshotOf: string };

/** A file in the brain the member reads (Team), for the /n link spec. */
export const FILE = {
  id: '66666666-6666-4666-8666-666666666666',
  filename: 'rota.md',
  parentPath: 'files/crew',
  content: 'Monday: Mo.',
} as const;

const ALL_AREAS = ['settings', 'users', 'assistants', 'connectors', 'keys'];
/** The kinds the tree serves, by the tree's own name (a member's: the
 *  brain's reader kinds, as v0.712.38 names them). */
const MEMBER_TREE_KINDS = [
  'files',
  'notes',
  'pages',
  'draw',
  'tables',
  'apps',
  'present',
  'secrets',
];

const tokenOf = (role: Role) => `ws-e2e-${role}-bearer`;
const roleOfToken = (header: string | undefined): Role | null => {
  const token = header?.replace(/^Bearer\s+/i, '');
  return (['admin', 'member'] as const).find((r) => tokenOf(r) === token) ?? null;
};

/** What anyone may ask, signed in or not: what /login asks, and sign-in. */
const PUBLIC = [
  /^\/api\/version$/,
  /^\/api\/update-notice$/,
  /^\/api\/appearance(\/|$)/,
  /^\/api\/auth\/bootstrap-state$/,
  /^\/api\/auth\/token$/,
  /^\/api\/auth\/(mobile-)?logout$/,
];
/** What the brain answers every signed-in login. */
const EVERY_LOGIN = [
  /^\/api\/shell$/,
  /^\/api\/workspaces(\/|$)/,
  /^\/api\/profile\/home-desk$/,
  /^\/api\/profile\/sounds$/,
  /^\/api\/profile\/nav-favorites$/,
  /^\/api\/profile\/agent-ui$/,
  /^\/api\/assistant\/turn\/[^/]+\/ui\/[0-9a-f-]{36}$/,
  // A turn, its live stream and its cancel (agent UI fix round): the 202
  // names the turn `turn-<loginId>.<key>` (a member's `ws-<loginId>.<key>`).
  /^\/api\/assistant\/turn$/,
  /^\/api\/assistant\/turn\/[^/]+\/(stream|cancel)$/,
  /^\/api\/assistant\/messages$/,
  /^\/api\/assistant\/thread$/,
];

export type MockRequest = {
  method: string;
  path: string;
  query: string;
  role: Role | 'anon';
  /** An agent call header a request carried (`x-mantle-agent-call`): the
   *  client sends none since the agent acts with the user's own rights, so
   *  a spec can assert it stays unset. */
  agentCall?: string;
};

/** A page a spec made through POST /api/pages, and where the brain put it. */
export type MockCreated = { id: string; title: string; ws: WorkspaceKey; role: Role };

/** A task a spec made through POST /api/tasks, and where it landed. */
export type MockTask = { id: string; title: string; body: string; ws: WorkspaceKey; role: Role };

/** A table a spec made through POST /api/tables/import, and where it landed. */
export type MockImportedTable = { id: string; title: string; ws: WorkspaceKey; role: Role };

/** A page as the mock holds it (a created one, or one of PAGES). */
type MockPage = { id: string; title: string; ws: WorkspaceKey; snapshotOf?: string };

export type MockWorkspaceApi = {
  /** Every request, in order (CORS preflights left out). */
  requests: MockRequest[];
  /** Every sign-in, with the email asked for and the status answered. */
  signIns: { email: string; status: number }[];
  /** The paths `role` asked for (method and path), in order. */
  asked: (role: Role) => string[];
  /** The tables made through POST /api/tables/import, in order. */
  importedTables: MockImportedTable[];
  /** Answer POST /api/tables/import with this instead of making a table:
   *  a refusal or a gateway error. */
  tableImportAnswer: { status: number; body: unknown } | null;
  /** Read the import's whole body, then keep the answer back until this
   *  settles: the brain still making the table. */
  tableImportHold: Promise<void> | null;
  /** Cut the line once the answer has begun: the browser sees a network fault
   *  with every byte sent. */
  tableImportCut: boolean;
  /** GET /api/shell's `noAutoTables`; undefined sends no field (the client
   *  reads it as false). */
  noAutoTables: boolean | undefined;
  /** GET /api/shell's `features.sync`: the optional Sync service (email,
   *  contacts) is on. Default true. */
  sync: boolean;
  /** What GET /api/shell says in `onboarded`, for every login (default true). */
  onboarded: boolean;
  /** The pages made in this run, with the workspace each landed in. */
  created: MockCreated[];
  /** Whether the shell lists Tasks among the login's tree kinds (default
   *  false, as before): a spec of a tasks tool turns it on. */
  tasksKind: boolean;
  /** The tasks made in this run (POST /api/tasks), with their workspace. */
  tasks: MockTask[];
  /** Workspaces a login was taken out of after its shell loaded: the shell
   *  still lists them, the brain refuses a create there (403 workspace). */
  leftSince: Partial<Record<Role, WorkspaceKey[]>>;
  /** A workspace's home app (task d78e7bde): GET /api/home?ws= names it.
   *  `frame` true: its frame ticket and frame answer (the app loads but
   *  never signals ready); false: the ticket is a 404 (no build), so the
   *  landing page falls back to Desk. */
  homeApps: Partial<Record<WorkspaceKey, { id: string; title: string; frame: boolean }>>;
  /** Each login's Desk as GET /api/profile/home-desk answers it (none: null
   *  and 0). PUT is compare-and-set on `version`, as on a brain, and a body
   *  naming another login is the brain's 401: a spec sets one here to play
   *  another device's save. */
  desks: Partial<Record<Role, { homeDesk: unknown; version: number }>>;
  /** Each login's sound choice as GET /api/profile/sounds answers it (none:
   *  null, so the client keeps its default). PUT stores it, and a body naming
   *  another login, or none, is the brain's 403 login-mismatch, as the Desk's. */
  sounds: Partial<Record<Role, { enabled: boolean; volume: number }>>;
  /** Each login's sidebar favorites (navFavorites), as PUT
   *  /api/profile/nav-favorites stores them. An item entry is `/n/<id>`;
   *  the shell resolves the ones the login reads (navFavoriteItems). */
  favorites: Partial<Record<Role, string[]>>;
  /** What the Status screen's routes answer (mock-status.ts): a spec
   *  changes a container to break it. */
  status: MockStatus;
  /** Company sign-in's setup screen (mock-sso-setup.ts). */
  ssoSetup: MockSsoSetup;
  /** A login's own sign-in on the Users screen (mock-login-sign-in.ts):
   *  company sign-in links and marks, and email changes. */
  loginSignIn: MockLoginSignIn;
  /** The Control Center's Fleet (mock-fleet.ts); null: not a Control
   *  Center, every Fleet route answers 404. */
  fleet: MockFleet | null;
  /** The edition's Switchboard (mock-switchboard.ts); null: its switch is
   *  off, and the shell does not name it. */
  switchboard: MockSwitchboard | null;
  /** Boxes that share a workspace with this one (mock-shared.ts); null: no
   *  box is linked. */
  shared: MockSharedBox[] | null;
  /** A login's disable and archive, by login id, as the Users screen reads
   *  them (GET /api/users) and PATCH /api/users/:id { disabled } sets them. */
  loginState: Record<string, { disabledAt: string | null; archivedAt: string | null }>;
  /** Every PATCH /api/users/:id body, in order. */
  loginPatches: { id: string; body: Record<string, unknown> }[];
  /** GET /api/update-notice's answer: off until a spec turns it on. */
  updateNotice: { on: boolean; version: string };
  /** The brain is restarting: every request is the front door's 502. */
  down: boolean;
  /** Area screenshots saved in this run (POST /api/screenshots): who sent
   *  it, the `?ws=` it named (none: the brain picks the login's own home),
   *  its meta and the PNG's size. */
  screenshots: MockScreenshot[];
  /** The pages tree holds a top-level Lessons folder (components/lessons). */
  lessons: boolean;
  /** The files tree holds the nested FILE_FOLDERS (Collapse all). */
  fileFolders: boolean;
  /** With `fileFolders`, this many empty folders after them at the top
   *  level (default 0), so the tree is long enough to scroll. */
  fileShelves: number;
  /** A page's stored document by page id (GET /api/pages/:id `doc`). A
   *  page with none answers no `doc`, as before. */
  pageDocs: Record<string, unknown>;
  /** Each login's "Agent control" (GET/PUT /api/profile/agent-ui). */
  agentUi: Partial<Record<Role, boolean>>;
  /** The answers windows sent to in-app agent calls
   *  (POST /api/assistant/turn/:turnId/ui/:callId). */
  uiAnswers: { role: Role; turnId: string; callId: string; windowId: unknown; result: unknown }[];
  /** The turns sent (POST /api/assistant/turn): the Idempotency-Key and
   *  the turn id the 202 gave for it, as a brain mints it from the session. */
  turns: {
    role: Role;
    key: string;
    turnId: string;
    windowId: unknown;
    /** What the turn asked, and of which agent (a JSON body). */
    text?: unknown;
    agentSlug?: unknown;
  }[];
  /** What a turn's live stream sends, in order, once it is opened (then it
   *  stays open, quiet). A stream for a turn id that is not the caller's is
   *  a 404, as on a brain. */
  turnEvents: unknown[];
  /** Refuse every turn with this status (a limit, 429), as a brain does. */
  turnRefusal: number | null;
  /** Send one more event on every turn stream open now, and to any opened later. */
  pushTurnEvent: (event: unknown) => void;
  /** The turns a Stop was asked for. */
  cancels: string[];
  /** The chats (mock-chats.ts): off unless a spec turns them on. */
  chats: MockChats;
  /** Shared secrets (mock-secrets.ts). */
  secrets: MockSecrets;
  close: () => Promise<void>;
};

/** The one assistant agent of the mock brain (GET /api/assistant/thread). */
export const MOCK_AGENT = {
  id: '5a5a5a5a-5a5a-45a5-85a5-5a5a5a5a5a5a',
  slug: 'saskia',
  name: 'Saskia',
} as const;

/** Nested folders in the files tree, made-up names: Projects > Alpha >
 *  Drawings, and Archive beside Projects. Each `parent` is a key, or null
 *  for the top level. */
export const FILE_FOLDERS = {
  projects: { id: 'f0f00001-0000-4000-8000-000000000001', name: 'Projects', parent: null },
  alpha: { id: 'f0f00002-0000-4000-8000-000000000002', name: 'Alpha', parent: 'projects' },
  drawings: { id: 'f0f00003-0000-4000-8000-000000000003', name: 'Drawings', parent: 'alpha' },
  archive: { id: 'f0f00004-0000-4000-8000-000000000004', name: 'Archive', parent: null },
} as const satisfies Record<string, { id: string; name: string; parent: string | null }>;
type FileFolderKey = keyof typeof FILE_FOLDERS;

/** The lessons the mock brain holds (components/lessons). */
export const LESSONS = {
  folder: { id: '1e551111-1111-4111-8111-111111111111', name: 'Lessons', path: 'pages.lessons' },
  lesson: { id: '1e552222-2222-4222-8222-222222222222', title: 'Your sounds' },
  stray: { id: '1e553333-3333-4333-8333-333333333333', title: 'Not a lesson' },
  /** A second lesson whose step writes (a quick note on the Desk). */
  note: { id: '1e554444-4444-4444-8444-444444444444', title: 'A quick note' },
  noteYaml: [
    'title: A quick note',
    'steps:',
    '  - say: A quick note lands in Notes.',
    '    do:',
    '      - type: { target: { role: textbox, name: Quick note }, text: Milk }',
    '      - click: { role: button, name: Add note }',
  ].join('\n'),
  yaml: [
    'title: Your sounds',
    'steps:',
    '  - say: Your profile holds your own settings.',
    '    do:',
    '      - go: /settings/profile',
    '    check: { route: /settings/profile }',
    '  - say: Sounds turns the app sounds on or off.',
    '    point: { role: switch, name: Sounds }',
    '    do:',
    '      - click: { role: switch, name: Sounds }',
    '    check: { visible: { role: switch, name: Sounds } }',
    '  - say: That is all. Back to your Desk.',
    '    do:',
    '      - go: /',
    '    check: { route: / }',
  ].join('\n'),
} as const;

export type MockScreenshot = {
  role: Role;
  ws: string | null;
  meta: Record<string, unknown>;
  bytes: number;
};

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

export async function startMockWorkspaceApi(clientOrigin: string): Promise<MockWorkspaceApi> {
  const now = new Date().toISOString();
  // The open turn streams: pushTurnEvent writes to them.
  const turnStreams = new Set<ServerResponse>();
  const state: MockWorkspaceApi = {
    requests: [],
    signIns: [],
    asked: (role) =>
      state.requests.filter((r) => r.role === role).map((r) => `${r.method} ${r.path}`),
    onboarded: true,
    created: [],
    tasksKind: false,
    tasks: [],
    importedTables: [],
    tableImportAnswer: null,
    tableImportHold: null,
    tableImportCut: false,
    noAutoTables: undefined,
    sync: true,
    leftSince: {},
    homeApps: {},
    desks: {},
    sounds: {},
    favorites: {},
    status: newMockStatus(),
    ssoSetup: newMockSsoSetup(),
    loginSignIn: newMockLoginSignIn(),
    fleet: null,
    switchboard: null,
    shared: null,
    loginState: {},
    loginPatches: [],
    updateNotice: { on: false, version: 'mock' },
    down: false,
    screenshots: [],
    lessons: false,
    fileFolders: false,
    fileShelves: 0,
    pageDocs: {},
    agentUi: {},
    uiAnswers: [],
    turns: [],
    turnEvents: [],
    turnRefusal: null,
    pushTurnEvent: (event) => {
      // Kept too, so a stream that opens late hears it, as a brain replays
      // a turn's buffer to a new reader.
      state.turnEvents.push(event);
      for (const s of turnStreams) s.write(`data: ${JSON.stringify(event)}\n\n`);
    },
    cancels: [],
    chats: createMockChats(),
    secrets: createMockSecrets({
      team: WORKSPACES.team,
      field: WORKSPACES.field,
      board: WORKSPACES.board,
    }),
    close: async () => undefined,
  };

  const cors = {
    'access-control-allow-origin': clientOrigin,
    'access-control-allow-methods': 'GET, POST, PUT, PATCH, DELETE, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization, last-event-id, idempotency-key',
    'access-control-max-age': '600',
  };
  const send = (res: ServerResponse, status: number, type: string, body: string) => {
    res.writeHead(status, { ...cors, 'content-type': type, 'cache-control': 'no-store' });
    res.end(body);
  };
  const json = (res: ServerResponse, status: number, body: unknown) =>
    send(res, status, 'application/json', JSON.stringify(body));

  const shellWorkspaces = (role: Role) =>
    MEMBERSHIP[role].map(({ ws, moderator }) => ({
      id: WORKSPACES[ws].id,
      name: WORKSPACES[ws].name,
      isAdmin: ws === 'admin',
      moderator,
      ...(ws === 'own' ? { private: true as const } : {}),
    }));
  /** The pages a login reads (its workspaces; the admin is in all of
   *  them), narrowed to `ws` when a list names one. */
  const pagesOf = (role: Role, ws: string | null = null) => {
    const mine = new Set<WorkspaceKey>(MEMBERSHIP[role].map((m) => m.ws));
    const all: MockPage[] = [...Object.values(PAGES), COPY, ...state.created];
    return all.filter((p) => mine.has(p.ws) && (!ws || WORKSPACES[p.ws].id === ws));
  };
  /** A kind's items a login reads, narrowed to `ws` like pagesOf. */
  const itemsOf = (kind: string, role: Role, ws: string | null = null): MockPage[] => {
    if (kind === 'pages') return pagesOf(role, ws);
    if (kind === 'tables') {
      return state.importedTables.filter(
        (t) => t.role === role && (!ws || WORKSPACES[t.ws].id === ws),
      );
    }
    if (!(kind in KIND_ITEMS)) return [];
    const mine = new Set<WorkspaceKey>(MEMBERSHIP[role].map((m) => m.ws));
    return KIND_ITEMS[kind as keyof typeof KIND_ITEMS].filter(
      (p) => mine.has(p.ws) && (!ws || WORKSPACES[p.ws].id === ws),
    );
  };
  const keyOfWs = (id: string): WorkspaceKey | null =>
    (Object.keys(WORKSPACES) as WorkspaceKey[]).find((k) => WORKSPACES[k].id === id) ?? null;
  /** Where a create lands (W6b contract item 3): `?ws=` when the login
   *  moderates it, else the login's private workspace (a member), else
   *  Admin; or a refusal. */
  const createHome = (
    role: Role,
    asked: string | null,
  ): { ws: WorkspaceKey } | { status: number; body: unknown } => {
    const fallback: WorkspaceKey = role === 'admin' ? 'admin' : 'own';
    if (!asked) return { ws: fallback };
    const key = keyOfWs(asked);
    const m = key ? MEMBERSHIP[role].find((x) => x.ws === key) : undefined;
    if (!key || !m || state.leftSince[role]?.includes(key)) {
      return {
        status: 403,
        body: {
          error: 'forbidden',
          reason: 'workspace',
          message: 'You are not in that workspace.',
        },
      };
    }
    return { ws: m.moderator ? key : fallback };
  };

  /** The `/n/<id>` favorites a login reads, as the brain resolves them. */
  const favoriteItemsOf = (role: Role) =>
    (state.favorites[role] ?? []).flatMap((href) => {
      const id = /^\/n\/([0-9a-f-]{36})$/.exec(href)?.[1];
      if (!id) return [];
      for (const kind of ['pages', ...Object.keys(KIND_ITEMS)]) {
        const hit = itemsOf(kind, role).find((p) => p.id === id);
        if (hit) return [{ href, id, kind, title: hit.title, icon: null, color: null }];
      }
      return [];
    });
  const shell = (role: Role) => ({
    role,
    loginId: LOGINS[role].loginId,
    // The brain's anchor login (W6b fix round 2): Ada is the owner here.
    isOwner: role === 'admin',
    workspaces: shellWorkspaces(role),
    areas: role === 'admin' ? ALL_AREAS : [],
    treeKinds: [...MEMBER_TREE_KINDS, ...(state.tasksKind ? ['tasks'] : [])],
    navFavorites: state.favorites[role] ?? [],
    navFavoriteItems: favoriteItemsOf(role),
    ...(state.noAutoTables === undefined ? {} : { noAutoTables: state.noAutoTables }),
    features: {
      sync: state.sync,
      ...(state.switchboard ? { edition: { switchboard: true } } : {}),
    },
    onboarded: state.onboarded,
    displayName: LOGINS[role].name,
    email: LOGINS[role].email,
    avatar: null,
    avatarPhotoVersion: null,
    pendingApprovals: 0,
    assetToken: '',
    siteName: null,
    peerName: null,
    logoVersion: null,
    logoDarkVersion: null,
    colorTheme: null,
    fontLogo: null,
    fontTitle: null,
    fontUi: null,
    fontProse: null,
    fontSize: null,
    fontLogoSize: null,
    fontTitleSize: null,
    fontProseSize: null,
  });

  /** An imported table as GET /api/tables/:id gives it: one column, one row. */
  const tableDetail = (role: Role, t: MockImportedTable) => ({
    id: t.id,
    title: t.title,
    icon: null,
    tags: [],
    summary: null,
    description: null,
    visibility: 'private',
    columnCount: 1,
    rowCount: 1,
    createdAt: now,
    updatedAt: now,
    data: {
      columns: [{ id: 'c1', name: 'Name', type: 'text' }],
      rows: [{ id: 'r1', cells: { c1: 'First row' } }],
    },
    draft: null,
    draftRev: 0,
    mayEdit: true,
    mayManage: role === 'admin',
    mayMove: role === 'admin',
  });

  /** A tree answer in the brain's shape, every item at the top level. */
  const tree = (kind: string, items: Record<string, unknown>[], url: URL) => ({
    kind,
    folder: null,
    crumbs: [],
    folders: [],
    items,
    sort: url.searchParams.get('sort') ?? 'name',
    nextCursor: null,
  });
  /** The caller's caps on a page (W6b fix round, ItemCaps): an admin may
   *  do everything (the system pool); a member edits, manages and moves in
   *  the workspaces it moderates and only reads the rest. A snapshot copy is
   *  read only for everyone; its author may delete it. */
  const capsOf = (role: Role, p: MockPage) => {
    if (role === 'admin') return { mayEdit: true, mayManage: true, mayMove: true };
    const mod = MEMBERSHIP[role].some((m) => m.ws === p.ws && m.moderator);
    if (p.snapshotOf) {
      return {
        mayEdit: false,
        mayManage: mod,
        mayMove: false,
        readOnly: true,
        snapshotOf: p.snapshotOf,
      };
    }
    return { mayEdit: mod, mayManage: mod, mayMove: mod };
  };
  const treeItem = (role: Role) => (p: MockPage) => ({
    id: p.id,
    title: p.title,
    icon: null,
    color: null,
    subtype: null,
    level: 'team',
    state: null,
    updatedAt: now,
    ...capsOf(role, p),
  });

  /** A member's own routes kept in W6b (/api/member/*); true when it
   *  answered. */
  const handleMember = (res: ServerResponse, path: string): boolean => {
    if (path === '/api/member/realtime')
      return (send(res, 200, 'text/event-stream', ':\n\n'), true);
    if (path === '/api/member/home') return (json(res, 200, { homeApp: null, hub: null }), true);
    return false;
  };

  /** The owner item routes every login uses in its own scope (W6b); true
   *  when it answered. */
  const handleItems = async (
    req: IncomingMessage,
    res: ServerResponse,
    url: URL,
    path: string,
    role: Role,
  ): Promise<boolean> => {
    const method = req.method ?? 'GET';
    const ws = url.searchParams.get('ws');
    const treeM = /^\/api\/tree\/([a-z]+)(\/search)?$/.exec(path);
    if (treeM && method === 'GET') {
      const kind = treeM[1]!;
      const items = itemsOf(kind, role, ws).map(treeItem(role));
      const echo = ws ? { ws } : {};
      if (treeM[2]) {
        const q = (url.searchParams.get('q') ?? '').trim().toLowerCase();
        const hits = items
          .filter((i) => String(i.title).toLowerCase().includes(q))
          .map((i) => ({ ...i, crumbs: [] }));
        return (
          json(res, 200, { kind, folders: [], items: hits, nextCursor: null, ...echo }),
          true
        );
      }
      // The Lessons folder, when a spec asks for it (components/lessons).
      if (kind === 'pages' && state.lessons) {
        const folder = url.searchParams.get('folder');
        const lessons = { ...LESSONS.folder, depth: 1, parentId: null, system: false };
        if (folder === LESSONS.folder.id) {
          const listed = [LESSONS.note, LESSONS.lesson].map((l) => ({ id: l.id, title: l.title }));
          return (
            json(res, 200, {
              ...tree(kind, listed, url),
              folder: lessons,
            }),
            true
          );
        }
        if (!folder) {
          return (json(res, 200, { ...tree(kind, items, url), folders: [lessons], ...echo }), true);
        }
      }
      const at = url.searchParams.get('folder');
      const here = (Object.keys(FILE_FOLDERS) as FileFolderKey[]).find(
        (k) => FILE_FOLDERS[k].id === at,
      );
      // A folder of FILE_FOLDERS, or the top level; any other folder id falls
      // through to the plain answer below.
      if (kind === 'files' && state.fileFolders && (here || !at)) {
        const kids = (Object.keys(FILE_FOLDERS) as FileFolderKey[])
          .filter((k) => FILE_FOLDERS[k].parent === (here ?? null))
          .map(fileTreeFolder);
        // Empty folders after them at the top level, so the tree can scroll.
        const shelves = here
          ? []
          : Array.from({ length: state.fileShelves }, (_, i) => {
              const n = String(i + 1).padStart(2, '0');
              return {
                ...fileTreeFolder('archive'),
                id: `f0f0f1${n}-0000-4000-8000-000000000000`,
                path: `files.shelf_${n}`,
                name: `Shelf ${n}`,
                folderCount: 0,
              };
            });
        return (
          json(res, 200, {
            ...tree(kind, here ? [] : items, url),
            folder: here ? fileTreeFolder(here) : null,
            folders: [...kids, ...shelves],
            ...(here ? {} : echo),
          }),
          true
        );
      }
      return (json(res, 200, { ...tree(kind, items, url), ...echo }), true);
    }
    // The landing page of the current workspace (task d78e7bde): the
    // Desk's data, kept to `ws` (none: every workspace of the
    // login). A workspace the login is not in is 404.
    if (path === '/api/home' && method === 'GET') {
      const key = ws ? keyOfWs(ws) : null;
      if (ws && (!key || !MEMBERSHIP[role].some((m) => m.ws === key))) {
        return (json(res, 404, { error: 'Workspace not found.', code: 'not_found' }), true);
      }
      const sections = pagesOf(role, ws).map((p) => ({
        token: p.id,
        title: p.title,
        icon: null,
        summary: null,
        updatedAt: now,
        parentToken: null,
      }));
      const counts = {
        page: sections.length,
        note: itemsOf('notes', role, ws).length,
        file: itemsOf('files', role, ws).length,
        table: 0,
        draw: 0,
      };
      const apps = itemsOf('apps', role, ws).map((a) => ({
        token: a.id,
        title: a.title,
        description: null,
        updatedAt: now,
      }));
      const homeApp = key ? state.homeApps[key] : undefined;
      return (
        json(res, 200, {
          ws: ws ?? null,
          homeApp: homeApp
            ? { appId: homeApp.id, title: homeApp.title, icon: null, color: null }
            : null,
          hub: {
            siteName: null,
            memberName: LOGINS[role].name,
            version: '0.0.0',
            sections,
            counts,
            apps,
          },
        }),
        true
      );
    }
    // A home app's frame (task d78e7bde): a ticket, then a page that never
    // signals ready; or a 404 ticket (no build).
    const frameM = /^\/api\/apps\/([0-9a-f-]{36})\/(frame-ticket|frame)$/.exec(path);
    const framed = frameM
      ? Object.values(state.homeApps).find((a) => a?.id === frameM[1])
      : undefined;
    if (frameM && framed) {
      if (!framed.frame) return (json(res, 404, { error: 'no build' }), true);
      if (frameM[2] === 'frame-ticket' && method === 'POST') {
        return (json(res, 200, { ticket: `ticket-${framed.id}` }), true);
      }
      if (frameM[2] === 'frame' && method === 'GET') {
        return (send(res, 200, 'text/html', '<!doctype html><p>home app</p>'), true);
      }
    }
    // The Apps screen's paged list (this mock's tree serves no apps).
    if (path === '/api/apps' && method === 'GET') {
      const apps = itemsOf('apps', role, ws).map((a) => ({
        id: a.id,
        title: a.title,
        icon: null,
        color: null,
        tags: [],
        summary: null,
        description: null,
        toolCount: 0,
        hasBuild: false,
        hasDraft: false,
        shareMode: null,
        isHub: false,
        ...capsOf(role, a),
      }));
      const echo = ws ? { ws } : {};
      return (json(res, 200, { apps, total: apps.length, page: 1, pageSize: 50, ...echo }), true);
    }
    if (path === '/api/pages' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}') as { title?: string };
      const home = createHome(role, ws);
      if ('status' in home) return (json(res, home.status, home.body), true);
      const n = state.created.length + 1;
      const id = `abcdef${String(n).padStart(2, '0')}-0000-4000-8000-000000000000`;
      const made: MockCreated = { id, title: body.title ?? 'Untitled', ws: home.ws, role };
      state.created.push(made);
      return (json(res, 201, { page: pageRow(role, made) }), true);
    }
    if (path === '/api/tasks' && method === 'POST') {
      const body = JSON.parse((await readBody(req)) || '{}') as { title?: string; body?: string };
      const home = createHome(role, ws);
      if ('status' in home) return (json(res, home.status, home.body), true);
      const id = `abcdef${String(state.tasks.length + 1).padStart(2, '0')}-0000-4000-8000-0000000000aa`;
      const made: MockTask = {
        id,
        title: body.title ?? '',
        body: body.body ?? '',
        ws: home.ws,
        role,
      };
      state.tasks.push(made);
      return (
        json(res, 201, { task: { id, title: made.title, body: made.body, status: 'open' } }),
        true
      );
    }
    // The Tables screen's Import: a new committed table, where `?ws=` says.
    if (path === '/api/tables/import' && method === 'POST') {
      const sent = await readBody(req);
      await state.tableImportHold;
      if (state.tableImportCut) {
        res.writeHead(201, { 'content-type': 'application/json', 'content-length': '1000' });
        res.write('{');
        return (res.socket?.destroy(), true);
      }
      if (state.tableImportAnswer) {
        return (json(res, state.tableImportAnswer.status, state.tableImportAnswer.body), true);
      }
      const name = /filename="([^"]+)"/.exec(sent)?.[1] ?? 'Imported table';
      const home = createHome(role, ws);
      if ('status' in home) return (json(res, home.status, home.body), true);
      const n = state.importedTables.length + 1;
      const made: MockImportedTable = {
        id: `abcdef${String(n).padStart(2, '0')}-1111-4000-8000-000000000000`,
        title: name.replace(/\.[a-z]+$/i, ''),
        ws: home.ws,
        role,
      };
      state.importedTables.push(made);
      return (json(res, 201, { table: tableDetail(role, made) }), true);
    }
    const tableM = /^\/api\/tables\/([0-9a-f-]{36})$/.exec(path);
    if (tableM && method === 'GET') {
      const t = state.importedTables.find((x) => x.id === tableM[1]);
      return (
        t
          ? json(res, 200, { table: tableDetail(role, t) })
          : json(res, 404, { error: 'not found' }),
        true
      );
    }
    // An area screenshot: kept, and answered as the brain does (an Admin
    // user's lands in Auto-filed, anyone else's in its private workspace;
    // either way private to the login that took it).
    if (path === '/api/screenshots' && method === 'POST') {
      const raw = await readBody(req);
      const meta = /name="meta"\r\n\r\n([^\r]*)\r\n/.exec(raw)?.[1];
      const png = raw.includes('Content-Type: image/png') && raw.includes('PNG');
      if (!meta || !png) return (json(res, 400, { error: 'meta and a PNG file required' }), true);
      const n = state.screenshots.length + 1;
      const id = `5c5c5c5c-5c5c-45c5-85c5-${String(n).padStart(12, '0')}`;
      state.screenshots.push({
        role,
        ws: url.searchParams.get('ws'),
        meta: JSON.parse(meta) as Record<string, unknown>,
        bytes: raw.length,
      });
      // As an upload to Files: the named workspace (one of the login's),
      // else the login's own home.
      const named = MEMBERSHIP[role].find(
        (mm) => WORKSPACES[mm.ws].id === url.searchParams.get('ws'),
      );
      const home = named
        ? WORKSPACES[named.ws]
        : role === 'admin'
          ? WORKSPACES.admin
          : WORKSPACES.own;
      return (
        json(res, 201, {
          file: {
            id,
            filename: `screenshot-${n}.png`,
            sizeBytes: raw.length,
            mimeType: 'image/png',
          },
          landedIn: { id: home.id, name: home.name },
        }),
        true
      );
    }
    // A file sent to Files; the screen's lists do not change here.
    if (path === '/api/files/files' && method === 'POST') {
      await readBody(req);
      return (json(res, 201, { ok: true }), true);
    }
    // A lesson page (components/lessons), in or outside the Lessons folder.
    const lessonM = /^\/api\/pages\/([0-9a-f-]{36})$/.exec(path);
    if (
      lessonM &&
      method === 'GET' &&
      [LESSONS.lesson.id, LESSONS.stray.id, LESSONS.note.id].includes(lessonM[1]! as never)
    ) {
      const yaml =
        lessonM[1] === LESSONS.lesson.id
          ? LESSONS.yaml
          : lessonM[1] === LESSONS.note.id
            ? LESSONS.noteYaml
            : 'title: Stray\nsteps:\n  - say: x';
      return (
        json(res, 200, {
          page: {
            id: lessonM[1],
            mayEdit: role === 'admin',
            doc: {
              type: 'doc',
              content: [
                {
                  type: 'codeBlock',
                  attrs: { language: 'lesson' },
                  content: [{ type: 'text', text: yaml }],
                },
              ],
            },
            draft: null,
          },
        }),
        true
      );
    }
    const pageM = /^\/api\/pages\/([0-9a-f-]{36})$/.exec(path);
    if (pageM && method === 'GET') {
      const p = pagesOf(role).find((x) => x.id === pageM[1]);
      return (
        p ? json(res, 200, { page: pageRow(role, p) }) : json(res, 404, { error: 'not found' }),
        true
      );
    }
    // A /n link (GET /api/nodes/:id) and the Files screen: the member reads
    // the file's detail on the owner route (W6b fix round, contract
    // change 4); since W7e its bytes are on the owner route too.
    const nodeM = /^\/api\/nodes\/([0-9a-f-]{36})$/.exec(path);
    if (nodeM && method === 'GET') {
      const page = pagesOf(role).find((x) => x.id === nodeM[1]);
      if (nodeM[1] === FILE.id) {
        return (json(res, 200, { node: { id: FILE.id, type: 'file' } }), true);
      }
      return (
        page
          ? json(res, 200, { node: { id: page.id, type: 'page', ...capsOf(role, page) } })
          : json(res, 404, { error: 'not found' }),
        true
      );
    }
    if (path === '/api/files/folders' && method === 'GET') {
      return (
        json(res, 200, {
          folders: [
            folderRow('files', 'Files'),
            folderRow(FILE.parentPath, 'crew'),
            ...(state.fileFolders
              ? (Object.keys(FILE_FOLDERS) as FileFolderKey[]).map((k) =>
                  folderRow(fileFolderPath(k), FILE_FOLDERS[k].name),
                )
              : []),
          ],
        }),
        true
      );
    }
    if (path === '/api/files/files' && method === 'GET') {
      const parent = url.searchParams.get('parent');
      const files = parent === FILE.parentPath ? [fileRow()] : [];
      return (json(res, 200, { files }), true);
    }
    if (path === `/api/files/files/${FILE.id}` && method === 'GET') {
      if (url.searchParams.has('raw') || url.searchParams.has('thumb')) {
        return (json(res, 401, { error: 'Unauthorized' }), true);
      }
      return (json(res, 200, { file: fileRow(), content: FILE.content }), true);
    }
    return false;
  };
  /** A FILE_FOLDERS folder's ltree path: files.projects.alpha. */
  const fileFolderPath = (k: FileFolderKey): string => {
    const parent: FileFolderKey | null = FILE_FOLDERS[k].parent;
    return `${parent ? fileFolderPath(parent) : 'files'}.${k}`;
  };
  /** A FILE_FOLDERS folder as the tree answers it. */
  const fileTreeFolder = (k: FileFolderKey) => {
    const path = fileFolderPath(k);
    return {
      id: FILE_FOLDERS[k].id,
      path,
      name: FILE_FOLDERS[k].name,
      icon: null,
      color: null,
      depth: path.split('.').length - 1,
      parentId: FILE_FOLDERS[k].parent ? FILE_FOLDERS[FILE_FOLDERS[k].parent].id : null,
      share: null,
      system: false,
      folderCount: Object.values(FILE_FOLDERS).filter((f) => f.parent === k).length,
      itemCount: 0,
      workspaces: [],
      hasLink: false,
    };
  };
  const folderRow = (p: string, title: string) => ({
    id: `folder-${title}`,
    path: p,
    title,
    slug: title.toLowerCase(),
    description: '',
    indexing: null,
    childFolderCount: 0,
    fileCount: p === FILE.parentPath ? 1 : 0,
    createdAt: now,
    updatedAt: now,
  });
  /** The member reads the file through Team, where it is a Moderator. */
  const fileRow = () => ({
    id: FILE.id,
    parentPath: FILE.parentPath,
    filename: FILE.filename,
    extension: 'md',
    mimeType: 'text/markdown',
    sizeBytes: FILE.content.length,
    isText: true,
    summary: null,
    indexing: null,
    indexingApplied: null,
    createdAt: now,
    updatedAt: now,
    mayEdit: true,
    mayManage: true,
  });
  const pageRow = (role: Role, p: MockPage) => ({
    id: p.id,
    title: p.title,
    icon: null,
    tags: [],
    parentId: null,
    folderId: null,
    content: { type: 'doc', content: [] },
    hasDraft: false,
    visibility: 'private',
    width: 'narrow',
    createdAt: now,
    updatedAt: now,
    workspaces: [{ id: WORKSPACES[p.ws].id, name: WORKSPACES[p.ws].name }],
    hasLink: false,
    ...(state.pageDocs[p.id] ? { doc: state.pageDocs[p.id], draft: null } : {}),
    ...capsOf(role, p),
  });

  /** Company sign-in's setup screen (mock-sso-setup.ts); true when it
   *  answered. */
  /** A login's own sign-in (mock-login-sign-in.ts); true when it answered. */
  const handleLoginSignIn = async (
    req: IncomingMessage,
    res: ServerResponse,
    path: string,
    method: string,
  ): Promise<boolean> => {
    if (!/^\/api\/users\/(oidc|scim|[0-9a-f-]{36}\/(oidc|email))$/.test(path)) return false;
    const body =
      method === 'GET' || method === 'DELETE'
        ? {}
        : (JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>);
    const logins = (Object.keys(LOGINS) as Role[]).map((r) => ({
      loginId: LOGINS[r].loginId,
      email: LOGINS[r].email,
      name: LOGINS[r].name,
      owner: r === 'admin',
      admin: r === 'admin',
    }));
    const answer = loginSignInAnswer(
      state.loginSignIn,
      logins,
      LOGINS.admin.loginId,
      path,
      method,
      body,
    );
    if (!answer) return false;
    return (json(res, answer.status, answer.body), true);
  };

  const handleSsoSetup = async (
    req: IncomingMessage,
    res: ServerResponse,
    path: string,
    method: string,
  ): Promise<boolean> => {
    if (!path.startsWith('/api/users/sso-setup')) return false;
    const body = method === 'GET' ? {} : (JSON.parse((await readBody(req)) || '{}') as object);
    if (method === 'GET' && state.ssoSetup.statusHold) await state.ssoSetup.statusHold;
    const answer = ssoSetupAnswer(
      state.ssoSetup,
      path,
      method,
      body,
      PASSWORD,
      state.fleet != null,
    );
    if (!answer) return false;
    return (json(res, answer.status, answer.body), true);
  };

  /** The Fleet routes (mock-fleet.ts), and the Users screen's disable and
   *  enable (PATCH /api/users/:id { disabled }); true when it answered. */
  const handleFleetAndLogins = async (
    req: IncomingMessage,
    res: ServerResponse,
    path: string,
    method: string,
  ): Promise<boolean> => {
    const patch = /^\/api\/users\/([0-9a-f-]{36})$/.exec(path);
    // The pool list too: the Fleet's pool entry form reads it; and the
    // Default Model's catalog.
    const fleetPath =
      path.startsWith('/api/fleet') ||
      path === '/api/model-pools' ||
      path === '/api/models' ||
      path === '/api/switchboard' ||
      (path.startsWith('/api/keys') && method !== 'GET');
    if (!fleetPath && !(patch && method === 'PATCH')) return false;
    const body =
      method === 'GET' || method === 'DELETE'
        ? {}
        : (JSON.parse((await readBody(req)) || '{}') as Record<string, unknown>);
    if (patch) {
      state.loginPatches.push({ id: patch[1]!, body });
      if (typeof body.disabled === 'boolean') {
        // A disable writes a new time; an enable ends an archive too.
        state.loginState[patch[1]!] = body.disabled
          ? {
              disabledAt: new Date().toISOString(),
              archivedAt: state.loginState[patch[1]!]?.archivedAt ?? null,
            }
          : { disabledAt: null, archivedAt: null };
      }
      return (json(res, 200, { ok: true }), true);
    }
    const query = new URL(req.url ?? '/', MOCK_API_ORIGIN).searchParams;
    const answer =
      (state.switchboard && switchboardAnswer(state.switchboard, path, method, body)) ??
      fleetAnswer(state.fleet, path, method, body, query);
    if (!answer) return false;
    return (json(res, answer.status, answer.body), true);
  };

  /** The owner routes the admin's Users screen needs; true when it
   *  answered. */
  const handleAdmin = (res: ServerResponse, url: URL, path: string): boolean => {
    // Settings > Users: every login, in the brain's UserRow shape.
    if (path === '/api/users') {
      const users = (Object.keys(LOGINS) as Role[]).map((r) => ({
        id: LOGINS[r].loginId,
        email: state.loginSignIn.emails[LOGINS[r].loginId] ?? LOGINS[r].email,
        displayName: LOGINS[r].name,
        isOwner: r === 'admin',
        createdAt: '2026-09-01T08:00:00.000Z',
        lastLoginAt: null,
        agent: null,
        role: r,
        contactId: null,
        disabledAt: state.loginState[LOGINS[r].loginId]?.disabledAt ?? null,
        archivedAt: state.loginState[LOGINS[r].loginId]?.archivedAt ?? null,
      }));
      return (json(res, 200, { users, currentActorId: LOGINS.admin.loginId }), true);
    }
    // The flat Users screen's other reads (kept W5c routes): open invites,
    // and the agents a personal assistant copies from.
    if (path === '/api/team-admin/invites') return (json(res, 200, { invites: [] }), true);
    if (path === '/api/agents') return (json(res, 200, { agents: [] }), true);
    // Status (the box's health screen): its reads, in the brain's shapes.
    const status = statusAnswer(path, state.status);
    if (status !== null) return (json(res, 200, status), true);
    return false;
  };

  const handle = async (req: IncomingMessage, res: ServerResponse) => {
    const method = req.method ?? 'GET';
    if (method === 'OPTIONS') return send(res, 204, 'text/plain', '');
    const url = new URL(req.url ?? '/', MOCK_API_ORIGIN);
    const path = url.pathname;
    const role = roleOfToken(req.headers.authorization);
    const agentCall = req.headers['x-mantle-agent-call'];
    state.requests.push({
      method,
      path,
      query: url.search,
      role: role ?? 'anon',
      ...(typeof agentCall === 'string' ? { agentCall } : {}),
    });
    if (state.down) return send(res, 502, 'text/html', '<h1>502 Bad Gateway</h1>');

    if (PUBLIC.some((re) => re.test(path))) {
      if (path === '/api/version') return json(res, 200, { version: 'mock' });
      if (path === '/api/update-notice') {
        return json(res, 200, state.updateNotice);
      }
      if (path.startsWith('/api/appearance')) return json(res, 200, { siteName: null });
      if (path === '/api/auth/bootstrap-state') return json(res, 200, { firstRun: false });
      if (path === '/api/auth/token' && method === 'POST') {
        const body = JSON.parse((await readBody(req)) || '{}') as {
          email?: string;
          password?: string;
        };
        const who = (Object.keys(LOGINS) as Role[]).find((r) => LOGINS[r].email === body.email);
        const status = who && body.password === PASSWORD ? 200 : 401;
        state.signIns.push({ email: body.email ?? '', status });
        return who && status === 200
          ? json(res, 200, { token: tokenOf(who) })
          : json(res, 401, { error: 'Invalid email or password.' });
      }
      return json(res, 200, { ok: true });
    }
    // A shared picture: an <img> carries no bearer (a real brain reads its
    // cookie).
    const picture = sharedPicture(state.shared ?? [], path, url.searchParams.get('task'));
    if (picture) return send(res, 200, 'image/svg+xml', picture);
    // A shared app's page and run: its picture and its frame carry no bearer.
    const shown = sharedAppAnswer(state.shared ?? [], method, path, url.searchParams);
    if (typeof shown === 'string') {
      const svg = shown.startsWith('<svg');
      if (!svg) res.setHeader('allow-csp-from', '*');
      return send(res, 200, svg ? 'image/svg+xml' : 'text/html', shown);
    }
    if (role && shown) return json(res, 200, shown);
    // The frame of a shared canvas opens with its ticket, not a bearer.
    const canvas = sharedCanvasFrame(state.shared ?? [], method, path, url.searchParams);
    if (typeof canvas === 'string') {
      res.setHeader('allow-csp-from', '*');
      return send(res, 200, 'text/html', canvas);
    }
    if (role && canvas) return json(res, 200, canvas);
    if (!role) return json(res, 401, { error: 'Unauthorized' });

    if (await state.chats.handle(req, res, url, path, json, cors, readBody)) return;

    if (EVERY_LOGIN.some((re) => re.test(path))) {
      if (path === '/api/shell') return json(res, 200, shell(role));
      // A turn: 202 with the id minted from the session and the key, never
      // the key itself; the reply comes over the stream.
      if (path === '/api/assistant/turn' && method === 'POST') {
        const raw = await readBody(req);
        if (state.turnRefusal) {
          return json(res, state.turnRefusal, { error: 'Too many turns. Wait a moment.' });
        }
        const key = String(req.headers['idempotency-key'] ?? '');
        let sent: { windowId?: unknown; text?: unknown; agentSlug?: unknown } = {};
        try {
          sent = JSON.parse(raw) as typeof sent;
        } catch {
          sent = {};
        }
        const turnId = `${role === 'admin' ? 'turn' : 'ws'}-${LOGINS[role].loginId}.${key}`;
        state.turns.push({
          role,
          key,
          turnId,
          windowId: sent.windowId,
          text: sent.text,
          agentSlug: sent.agentSlug,
        });
        return json(res, 202, { turnId, stream: true });
      }
      const turnM = /^\/api\/assistant\/turn\/([^/]+)\/(stream|cancel)$/.exec(path);
      if (turnM) {
        const own = state.turns.some((t) => t.turnId === turnM[1] && t.role === role);
        if (!own) return json(res, 404, { error: 'not found' });
        if (turnM[2] === 'cancel') {
          state.cancels.push(turnM[1]!);
          return json(res, 200, { ok: true });
        }
        res.writeHead(200, {
          ...cors,
          'content-type': 'text/event-stream',
          'cache-control': 'no-store',
        });
        res.write(':\n\n');
        for (const ev of state.turnEvents) res.write(`data: ${JSON.stringify(ev)}\n\n`);
        turnStreams.add(res);
        req.on('close', () => turnStreams.delete(res));
        return;
      }
      if (path === '/api/assistant/messages') return json(res, 200, { messages: [] });
      // The chat a turn is sent from: one agent, an empty thread.
      if (path === '/api/assistant/thread') {
        const agent = { id: MOCK_AGENT.id, slug: MOCK_AGENT.slug, name: MOCK_AGENT.name };
        return json(res, 200, {
          agents: [{ ...agent, role: 'assistant', model: 'mock' }],
          agent: { ...agent, model: 'mock', avatar: null },
          messages: [],
          assigned: null,
        });
      }
      if (path === '/api/profile/nav-favorites' && method === 'PUT') {
        const body = JSON.parse((await readBody(req)) || '{}') as { navFavorites?: unknown };
        if (!Array.isArray(body.navFavorites)) {
          return json(res, 400, { error: 'navFavorites (array of hrefs) required' });
        }
        state.favorites[role] = [
          ...new Set(body.navFavorites.filter((h) => typeof h === 'string')),
        ];
        return json(res, 200, {
          navFavorites: state.favorites[role],
          navFavoriteItems: favoriteItemsOf(role),
        });
      }
      if (path === '/api/profile/home-desk') {
        const stored = state.desks[role] ?? { homeDesk: null, version: 0 };
        if (method === 'GET') return json(res, 200, stored);
        if (method === 'PUT') {
          const body = JSON.parse((await readBody(req)) || '{}') as {
            homeDesk?: unknown;
            version?: unknown;
            loginId?: unknown;
          };
          if (body.loginId !== LOGINS[role].loginId) {
            return json(res, 403, {
              error: 'loginId is not the login of this session',
              code: 'login-mismatch',
            });
          }
          if (body.version !== stored.version) return json(res, 409, stored);
          const saved = { homeDesk: body.homeDesk, version: stored.version + 1 };
          state.desks[role] = saved;
          return json(res, 200, saved);
        }
      }
      // A window's answer to an in-app agent's ui call: kept for the spec.
      const uiM = /^\/api\/assistant\/turn\/([^/]+)\/ui\/([0-9a-f-]{36})$/.exec(path);
      if (uiM && method === 'POST') {
        const body = JSON.parse((await readBody(req)) || '{}') as {
          windowId?: unknown;
          result?: unknown;
        };
        state.uiAnswers.push({
          role,
          turnId: uiM[1]!,
          callId: uiM[2]!,
          windowId: body.windowId,
          result: body.result,
        });
        return json(res, 200, { ok: true });
      }
      // "Agent control" (agent UI phase 3): the login's own.
      if (path === '/api/profile/agent-ui') {
        if (method === 'GET') return json(res, 200, { enabled: state.agentUi[role] === true });
        if (method === 'PUT') {
          const body = JSON.parse((await readBody(req)) || '{}') as {
            enabled?: unknown;
            loginId?: unknown;
          };
          if (body.loginId !== LOGINS[role].loginId) {
            return json(res, 403, { error: 'login-mismatch', code: 'login-mismatch' });
          }
          state.agentUi[role] = body.enabled === true;
          return json(res, 200, { enabled: state.agentUi[role] });
        }
      }
      if (path === '/api/profile/sounds') {
        // The login's sound choice: none stored until a PUT, so the client
        // keeps its default.
        if (method === 'GET') return json(res, 200, { sounds: state.sounds[role] ?? null });
        if (method === 'PUT') {
          const body = JSON.parse((await readBody(req)) || '{}') as {
            sounds?: { enabled?: unknown; volume?: unknown };
            loginId?: unknown;
          };
          const { enabled, volume } = body.sounds ?? {};
          if (typeof enabled !== 'boolean' || typeof volume !== 'number') {
            return json(res, 400, {
              error: 'sounds ({ enabled: boolean, volume: number }) required',
            });
          }
          if (body.loginId !== LOGINS[role].loginId) {
            return json(res, 403, {
              error: 'loginId is not the login of this session',
              code: 'login-mismatch',
            });
          }
          state.sounds[role] = { enabled, volume: Math.min(1, Math.max(0, volume)) };
          return json(res, 200, { sounds: state.sounds[role] });
        }
      }
      return json(res, 404, { error: `not mocked: ${method} ${path}` });
    }
    // The routes a W6b, W7 or W8 brain retired (the client portal among
    // them): 410.
    if (GONE_ROUTE.test(path)) {
      return json(res, 410, { error: 'This was removed from the brain.', code: 'gone' });
    }
    // Every login's own chats (W7c): no unread replies in the mock.
    if (path === '/api/assistant/conversations') return json(res, 200, { conversations: [] });
    // Telegram per user (W7d): no chats paired, none moderated.
    if (path === '/api/telegram/my-chats' || path === '/api/telegram/moderated-chats') {
      return json(res, 200, { chats: [] });
    }
    // The messenger, open to every login: nothing unread, no chats, nobody
    // to chat with, and a stream that stays quiet.
    if (method === 'GET' && path === '/api/messenger/unread') {
      return json(res, 200, { total: 0, messenger: 0, agents: 0 });
    }
    if (method === 'GET' && path === '/api/messenger/conversations') {
      return json(res, 200, { rows: [] });
    }
    if (method === 'GET' && path === '/api/messenger/directory') {
      return json(res, 200, { entries: [] });
    }
    if (method === 'GET' && path === '/api/messenger/stream') {
      return send(res, 200, 'text/event-stream', ':\n\n');
    }
    // Company sign-in is off on this box, as a brain answers with it off.
    if (
      method === 'GET' &&
      (path === '/api/auth/oidc/status' || path === '/api/auth/oidc/config')
    ) {
      return json(res, 200, { mode: 'off' });
    }
    // Calls are off on this box, as a brain answers with the service off.
    if (method === 'GET' && path === '/api/messenger/capabilities') {
      return json(res, 200, { calls: false, callsAgent: false, video: false });
    }
    // Shared secrets (mock-secrets.ts), open to every login.
    if (await state.secrets.handle(req, res, url, path, role, json, readBody)) {
      return;
    }
    if (role === 'admin' && method === 'PATCH' && path.startsWith('/api/peers/')) {
      const answer = sharedPeerChange(
        state.shared ?? [],
        method,
        path,
        JSON.parse(await readBody(req)),
      );
      if (answer) return json(res, answer.status, answer.body);
    }
    // The workspaces other boxes share (mock-shared.ts), open to every login.
    if (path.startsWith('/api/shared')) {
      const answer = sharedAnswer(state.shared ?? [], path, url.searchParams);
      if (answer) return json(res, answer.status, answer.body);
    }
    // The brain's gates (W6b): a member keeps its own /api/member/* routes; a
    // member uses the owner routes the brain opened to it; an
    // admin every owner route.
    if (/^\/api\/member\//.test(path)) {
      if (role !== 'member') return json(res, 403, { error: 'forbidden', reason: `${role}-login` });
      if (handleMember(res, path)) return;
    } else if (role !== 'admin' && !MEMBER_OPEN.some((re) => re.test(`${method} ${path}`))) {
      return json(res, 403, { error: 'forbidden', reason: `${role}-login` });
    } else if (await handleItems(req, res, url, path, role)) {
      return;
    } else if (role === 'admin' && (await handleSsoSetup(req, res, path, method))) {
      return;
    } else if (role === 'admin' && (await handleLoginSignIn(req, res, path, method))) {
      return;
    } else if (role === 'admin' && (await handleFleetAndLogins(req, res, path, method))) {
      return;
    } else if (role === 'admin' && handleAdmin(res, url, path)) {
      return;
    }
    return json(res, 404, { error: `not mocked: ${method} ${path}` });
  };

  const server = createServer((req, res) => {
    handle(req, res).catch((err: unknown) => json(res, 500, { error: String(err) }));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(MOCK_API_PORT, '127.0.0.1', () => resolve());
  });
  state.close = () =>
    new Promise<void>((resolve) => {
      server.closeAllConnections();
      server.close(() => resolve());
    });
  return state;
}

/**
 * Sign in through the real /login form: the password goes to the mock's
 * POST /api/auth/token, the form keeps the bearer (the token store) and
 * lands on the home.
 */
export async function signIn(page: Page, role: Role): Promise<void> {
  await page.goto('/login');
  await page.locator('#email').fill(LOGINS[role].email);
  await page.locator('#password').fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/', { timeout: 60_000 });
}
