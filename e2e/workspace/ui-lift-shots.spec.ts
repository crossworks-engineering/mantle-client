import { test, type Page } from '@playwright/test';
import {
  LOGINS,
  WORKSPACES,
  signIn,
  startMockWorkspaceApi,
  type MockWorkspaceApi,
} from './mock-workspace-api';

/**
 * Screenshots for the UI lift (solid fields, solid section cards): the Admin
 * workspace screen with mock data, in a dark and a light theme. Not a check:
 * it writes PNGs to UI_LIFT_SHOTS for a person to look at, and is skipped
 * when that is unset (so the workspace suite does not run it).
 *
 *   UI_LIFT_SHOTS=/some/dir UI_LIFT_TAG=after bun run e2e:workspace ui-lift-shots
 */
const OUT = process.env.UI_LIFT_SHOTS ?? '';
const TAG = process.env.UI_LIFT_TAG || 'shot';

test.skip(!OUT, 'screenshots only: set UI_LIFT_SHOTS to a folder');

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

const ws = {
  id: WORKSPACES.admin.id,
  name: 'Admin',
  description: 'Brain management, and everything made before workspaces.',
  contactNodeId: null,
  assistant: null,
  isAdmin: true,
  builtIn: true,
  adminModerated: false,
  archived: false,
  userCount: 2,
  resourceCount: 0,
  me: { member: true, moderator: true },
  kind: 'admin',
};

const detail = {
  workspace: ws,
  users: [
    {
      loginId: LOGINS.admin.loginId,
      name: null,
      email: 'owner@example.invalid',
      moderator: true,
      adminViaArea: false,
      addedBy: null,
      addedAt: '2026-12-10T08:00:00.000Z',
    },
    {
      loginId: '57575757-5757-4575-8575-575757575757',
      name: 'Kim Lee',
      email: 'kim.lee@example.invalid',
      moderator: true,
      adminViaArea: false,
      addedBy: { loginId: LOGINS.admin.loginId, name: 'owner@example.invalid' },
      addedAt: '2026-12-10T08:00:00.000Z',
    },
  ],
  resources: [],
  hasHistory: false,
  landingApp: null,
};

const NEAT =
  '{"v":2,"seed":3578878819,"tone":"auto","speed":0,"style":"aurora","pal":"brand","str":0.55,"scale":1,"warp":0.5,"soft":0.6,"light":0.5,"grain":0.12,"angle":0}';

async function mockWorkspaces(page: Page) {
  // The workspace backdrop (Neat), as on a box that turned one on.
  await page.route('**/api/appearance**', (route) =>
    route.fulfill({ json: { siteName: null, neatBackground: NEAT, shareNeat: true } }),
  );
  await page.route('**/api/workspaces**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/workspaces') return route.fulfill({ json: { workspaces: [ws] } });
    if (path === `/api/workspaces/${ws.id}`) return route.fulfill({ json: detail });
    if (path.endsWith('/connector-options')) return route.fulfill({ json: { connectors: [] } });
    if (path.endsWith('/user-search')) return route.fulfill({ json: [] });
    return route.fulfill({ status: 404, json: { error: 'not found', code: 'not_found' } });
  });
}

/** The theme before the app loads, the way a box sets it: the colour theme
 *  through env.js (the boot script stamps it), the mode through next-themes. */
async function theme(page: Page, id: string, dark: boolean) {
  await page.addInitScript((d) => {
    window.localStorage.setItem('theme', d ? 'dark' : 'light');
  }, dark);
  await page.route('**/env.js', async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    await route.fulfill({
      response: res,
      body: `${body}\n;(function(){var e=(window.__MANTLE_ENV__=window.__MANTLE_ENV__||{});e.appearance=Object.assign({},e.appearance||{},{colorTheme:${JSON.stringify(id)},neatBackground:${JSON.stringify(NEAT)}});})();`,
    });
  });
}

for (const [id, dark] of [
  ['jackdaw', true],
  ['jackdaw', false],
  ['claude', true],
  ['pinnacle', false],
] as const) {
  test(`admin workspace ${id} ${dark ? 'dark' : 'light'}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await mockWorkspaces(page);
    await theme(page, id, dark);
    await signIn(page, 'admin');
    await page.goto(`/settings/workspaces?selected=${ws.id}`);
    await page.getByRole('heading', { name: 'Users' }).waitFor();
    await page.waitForTimeout(1500);
    await page.screenshot({
      path: `${OUT}/${TAG}-${id}-${dark ? 'dark' : 'light'}.png`,
    });
  });
}

// ── Settings > Provider keys, Settings > Agents ─────────────────────────────

const KEYS = {
  keys: [
    {
      id: '61616161-6161-4616-8616-616161616161',
      service: 'openrouter',
      label: 'default',
      masked: 'sk-or-v1-••••••••3f9a',
      lastUsed: '2026-12-10T07:30:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
    },
    {
      id: '62626262-6262-4626-8626-626262626262',
      service: 'mapbox',
      label: 'default',
      masked: 'pk.ey••••••••a1b2',
      lastUsed: null,
      updatedAt: '2026-11-20T09:00:00.000Z',
    },
  ],
  knownServices: [
    {
      service: 'firecrawl',
      label: 'Firecrawl',
      description: 'Web scraping and crawling.',
      signupUrl: 'https://example.invalid/firecrawl',
      usedFor: 'Web reader',
      configured: false,
    },
  ],
};

async function mockSettings(page: Page) {
  await page.route('**/api/keys**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/keys') return route.fulfill({ json: KEYS });
    return route.fulfill({ json: { ok: true } });
  });
}

for (const [id, dark] of [
  ['jackdaw', true],
  ['jackdaw', false],
] as const) {
  const mode = dark ? 'dark' : 'light';
  test(`keys ${id} ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await mockWorkspaces(page);
    await mockSettings(page);
    await theme(page, id, dark);
    await signIn(page, 'admin');
    await page.goto('/settings/keys');
    await page.getByText('mapbox').first().waitFor();
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${TAG}-keys-view-${id}-${mode}.png` });
    await page.getByRole('button', { name: 'New' }).first().click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/${TAG}-keys-new-${id}-${mode}.png` });
    const custom = page.getByRole('tab', { name: 'Custom API' });
    if (await custom.count()) {
      await custom.click();
      await page.getByRole('button', { name: 'Firecrawl' }).first().click();
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/${TAG}-keys-custom-${id}-${mode}.png` });
    }
  });

  test(`agents ${id} ${mode}`, async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await mockWorkspaces(page);
    await mockSettings(page);
    await theme(page, id, dark);
    await signIn(page, 'admin');
    await page.goto('/settings/agents');
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${OUT}/${TAG}-agents-${id}-${mode}.png` });
    await page.getByRole('button', { name: 'New' }).first().click();
    await page.waitForTimeout(1500);
    // The form scrolls in its own pane: shoot it a screen at a time.
    for (let i = 0; i < 4; i++) {
      await page.screenshot({ path: `${OUT}/${TAG}-agents-new-${i}-${id}-${mode}.png` });
      await page.mouse.move(880, 600);
      await page.mouse.wheel(0, 850);
      await page.waitForTimeout(400);
    }
  });
}

// ── Sweep: one shot per screen, with what the mock serves ───────────────────
// A screen the mock does not serve shows its empty or error state: still the
// frame, the cards and the fields, which is what the shots are for.

const SWEEP = [
  '/settings/profile',
  '/settings/embedding',
  '/settings/network',
  '/settings/backups',
  '/settings/services',
  '/settings/updates',
  '/settings/appearance',
  '/settings/api-access',
  '/settings/mcp',
  '/settings/company-sign-in',
  '/settings/ai-workers',
  '/settings/heartbeats',
  '/settings/tools',
  '/settings/connectors',
  '/settings/skills',
  '/settings/users',
  '/settings/peers',
  '/admin/fleet',
  '/tasks',
  '/tasks?new=1',
  '/events',
  '/contacts',
  '/notes',
  '/secrets',
  '/formulas',
  '/models',
  '/runs',
  '/recall',
  '/files',
  '/chats',
  '/assistant',
  '/',
  '/status',
  '/inbox',
  '/docs',
  '/tables',
  '/pages',
  '/debug',
];

for (const dark of [true, false]) {
  const mode = dark ? 'dark' : 'light';
  test(`sweep jackdaw ${mode}`, async ({ page }) => {
    test.setTimeout(15 * 60_000);
    await page.setViewportSize({ width: 1280, height: 900 });
    await mockWorkspaces(page);
    await mockSettings(page);
    await theme(page, 'jackdaw', dark);
    await page.goto('/login');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${TAG}-sweep-login-${mode}.png` });
    await signIn(page, 'admin');
    for (const path of SWEEP) {
      const slug = path.replace(/^\//, '').replace(/[^a-z0-9]+/gi, '-') || 'desk';
      await page.goto(path).catch(() => undefined);
      await page.waitForTimeout(2500);
      await page.screenshot({ path: `${OUT}/${TAG}-sweep-${slug}-${mode}.png` });
    }
  });
}
