import { expect, test, type Page } from '@playwright/test';
import { newMockShared, type MockSharedBox } from './mock-shared';
import {
  LOGINS,
  WORKSPACES,
  signIn,
  startMockWorkspaceApi,
  type MockWorkspaceApi,
} from './mock-workspace-api';

/**
 * The workspaces other boxes share (/shared/<box>.<workspace>/<kind>): one
 * menu heading for each, with a row for each kind that holds items, and the
 * same ways to look at them as the screens of this box. Made-up boxes in the
 * in-memory brain (mock-shared.ts).
 */

let api: MockWorkspaceApi;
let boxes: MockSharedBox[];
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  boxes = newMockShared();
  api.shared = boxes;
});
test.afterEach(async () => {
  await api.close();
});

const nav = (page: Page) => page.getByRole('navigation', { name: 'Primary' });
const row = (page: Page, box: MockSharedBox, workspace: string, screen: string) =>
  nav(page).locator(
    `a[href^="/shared/${box.id}.${box.workspaces.find((w) => w.name === workspace)!.id}/${screen}"]`,
  );
const shot = async (page: Page, name: string) => {
  const dir = process.env.SHARED_SHOTS;
  if (!dir) return;
  await page.addStyleTag({ content: 'nextjs-portal { display: none }' }); // next dev's own badge
  await page.waitForTimeout(700); // a still for a person: let it settle
  await page.screenshot({ path: `${dir}/${name}.png` });
};

test('the menu shows a heading for each shared workspace, with the kinds that hold items', async ({
  page,
}) => {
  await signIn(page, 'admin');
  const [library, training] = boxes as [MockSharedBox, MockSharedBox];
  await expect(row(page, library, 'App Library', 'apps')).toBeVisible();
  await expect(row(page, library, 'App Library', 'files')).toBeVisible();
  // Nothing in them, or nothing a screen here shows.
  await expect(row(page, library, 'App Library', 'pages')).toHaveCount(0);
  await expect(row(page, library, 'App Library', 'bulletin')).toHaveCount(0);
  await expect(nav(page).getByText('Tables only')).toHaveCount(0);
  for (const screen of ['bulletin', 'files', 'notes', 'pages', 'present']) {
    await expect(row(page, training, 'Safety', screen)).toBeVisible();
  }
  await expect(row(page, training, 'Safety', 'apps')).toHaveCount(0);
  await expect(nav(page).getByText('Training box')).toBeVisible();
  await row(page, training, 'Safety', 'pages').scrollIntoViewIfNeeded();
  await shot(page, 'menu');
});

test('shared pages open in a tree, with the outline, tags and Recent', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[1]!, 'Safety', 'pages').click();
  const tree = page.getByRole('tree');
  await tree.getByRole('treeitem', { name: 'Start here' }).click();
  await expect(page.getByRole('heading', { name: 'What to do' })).toBeVisible();
  await tree.getByRole('button', { name: 'Unfold Guides' }).click();
  await expect(tree.getByRole('treeitem', { name: 'Confined spaces' })).toBeVisible();
  await shot(page, 'pages');
});

test('shared files show the tree, a folder as a table or thumbnails, and a search', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await row(page, boxes[1]!, 'Safety', 'files').click();
  const tree = page.getByRole('tree');
  await tree.getByRole('treeitem', { name: 'Drawings' }).click();
  // The tree shows the file before the folder's own pane has opened.
  await expect(page.getByRole('heading', { name: 'Drawings' })).toBeVisible();
  await expect(page.getByText('Pump house.png').first()).toBeVisible();
  await shot(page, 'files-list');
  await page.getByRole('button', { name: /^View: / }).click();
  await page.getByRole('menuitem', { name: 'Thumbnails' }).click();
  await shot(page, 'files-thumbnails');
});

test('shared notes open beside their tree', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[1]!, 'Safety', 'notes').click();
  await page.getByRole('tree').getByRole('treeitem', { name: 'Weather stops' }).click();
  await expect(page.getByText('Stop at 40 km/h.')).toBeVisible();
  await shot(page, 'notes');
});

test('a shared canvas runs beside its tree, with its source', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[1]!, 'Safety', 'present').click();
  const tree = page.getByRole('tree');
  await tree.getByRole('button', { name: 'Unfold Lessons' }).click();
  await expect(tree.getByRole('treeitem', { name: 'Site induction' })).toBeVisible();
  await tree.getByRole('treeitem', { name: 'Lock out in four steps' }).click();
  const canvas = page.frameLocator('iframe[title="Lock out in four steps"]');
  await expect(canvas.getByText(/your lock/)).toBeVisible();
  // It proved itself, so Full screen has a frame to fill.
  await expect(page.getByRole('button', { name: 'Full screen' })).toBeEnabled();
  await shot(page, 'present');
  await page.getByRole('button', { name: 'Source (read only)' }).click();
  await expect(page.getByLabel('Canvas source (read only)')).toContainText('<h1>');
});

test('shared apps show as a gallery and in their folders', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'App Library', 'apps').click();
  await expect(page.getByText('Valve register').first()).toBeVisible();
  await shot(page, 'apps-gallery');
});

test('shared pages open on the knowledge base when the workspace has one', async ({ page }) => {
  const training = boxes[1]!;
  const safety = training.workspaces[0]!;
  const [start, height, confined] = safety.items.pages!;
  const drawings = safety.folders.find((f) => f.name === 'Drawings')!;
  const lockOut = safety.items.present!.find((c) => c.title === 'Lock out in four steps')!;
  // A page links another page of its box: it is read here, beside the menu.
  start!.link = confined!.id;
  safety.kb = {
    title: 'Safety handbook',
    sections: [
      { id: 'first', title: 'Before you start', items: [start!.id, height!.id] },
      { id: 'pictures', title: 'Drawings', folder: drawings.id },
      { id: 'training', title: 'Training', items: [lockOut.id] },
    ],
  };
  await signIn(page, 'admin');
  await row(page, training, 'Safety', 'pages').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Safety handbook' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Edit layout' })).toHaveCount(0);
  await shot(page, 'kb-home');

  await page.getByRole('link', { name: /Before you start/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Before you start' })).toBeVisible();
  await page.getByRole('link', { name: 'Start here' }).click();
  await expect(page.getByRole('heading', { name: 'What to do' })).toBeVisible();
  await shot(page, 'kb-page');
  await page.getByRole('link', { name: 'Read more' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Confined spaces' })).toBeVisible();
  await expect(page).toHaveURL(new RegExp(`/pages\\?kb=${safety.id}&page=${confined!.id}`));

  await page.getByRole('link', { name: 'Safety handbook' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Safety handbook' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Search this knowledge base' }).fill('harness');
  await expect(page.getByRole('region', { name: 'Search results' })).toContainText(height!.title);

  await page.getByRole('radio', { name: 'Folders' }).click();
  await page.getByRole('tree').getByRole('treeitem', { name: 'Start here' }).click();
  await expect(page.getByRole('heading', { name: 'What to do' })).toBeVisible();
  await page.getByRole('radio', { name: 'Knowledge base' }).click();
  await page.getByRole('link', { name: /Drawings/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Drawings' })).toBeVisible();
  await page.getByRole('link', { name: 'Site map.png' }).click();
  await expect(page.getByRole('link', { name: 'Download' })).toBeVisible();

  // A present runs here, in a frame of this box.
  await page.getByRole('link', { name: 'Safety handbook' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Safety handbook' })).toBeVisible();
  // A section with one item opens that item.
  await page.getByRole('link', { name: /Training/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: lockOut.title })).toBeVisible();
  const canvas = page.frameLocator(`iframe[title="${lockOut.title}"]`);
  await expect(canvas.getByText(/your lock/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Full screen' })).toBeEnabled();
  await shot(page, 'kb-present');
});

test('the shared Bulletin and the old addresses open', async ({ page }) => {
  await signIn(page, 'admin');
  const [library, training] = boxes as [MockSharedBox, MockSharedBox];
  await row(page, training, 'Safety', 'bulletin').click();
  await expect(page.getByText('New safety guide')).toBeVisible();
  await shot(page, 'bulletin');
  await page.goto(`/shared/${library.id}.${library.workspaces[0]!.id}?tab=apps`);
  await expect(page).toHaveURL(/\/apps$/);
});

test('a silent box and an older box say so', async ({ page }) => {
  boxes[0]!.state = 'silent';
  boxes[1]!.state = 'old';
  await signIn(page, 'admin');
  await expect(nav(page).getByText('No answer')).toBeVisible();
  await row(page, boxes[1]!, 'Safety', 'pages').click();
  await expect(page.getByText('Training box needs an update')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Open on Training box' })).toBeVisible();
  await shot(page, 'old-and-silent');
});

test('a Moderator turns the Bulletin of a workspace on, and the menu shows it', async ({
  page,
}) => {
  const { id, name } = WORKSPACES.team;
  let on = false;
  await page.route('**/api/bulletin**', async (route) => {
    const change = route.request().method() === 'PUT';
    if (change) on = (route.request().postDataJSON() as { on: boolean }).on;
    const board = { id, name, on, moderator: true, cards: 0 };
    await route.fulfill({
      json: change
        ? { workspace: { id, name }, on, title: '', intro: '', moderator: true, cards: [] }
        : { workspaces: [board] },
    });
  });
  const workspace = {
    id,
    name,
    description: 'The people on site.',
    contactNodeId: null,
    assistant: null,
    isAdmin: false,
    builtIn: false,
    adminModerated: false,
    archived: false,
    userCount: 1,
    resourceCount: 0,
    me: { member: true, moderator: true },
    kind: 'normal',
  };
  const user = {
    loginId: LOGINS.admin.loginId,
    name: 'Ada Admin',
    email: 'ada@example.invalid',
    moderator: true,
    adminViaArea: false,
    addedBy: null,
    addedAt: '2026-12-10T08:00:00.000Z',
  };
  await page.route('**/api/workspaces**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/workspaces') return route.fulfill({ json: { workspaces: [workspace] } });
    if (path === `/api/workspaces/${id}`) {
      const detail = { workspace, users: [user], resources: [], hasHistory: false };
      return route.fulfill({ json: { ...detail, landingApp: null } });
    }
    if (path.endsWith('/connector-options')) return route.fulfill({ json: { connectors: [] } });
    return route.fulfill({ status: 404, json: { error: 'not found', code: 'not_found' } });
  });
  await signIn(page, 'admin');
  const local = nav(page).locator('a[href="/bulletin"]');
  await expect(nav(page).locator('a[href="/pages"]')).toBeVisible();
  await expect(local).toHaveCount(0);
  await page.goto(`/settings/workspaces?selected=${id}`);
  const toggle = page.getByRole('switch', { name: 'Show the Bulletin' });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  await toggle.scrollIntoViewIfNeeded();
  await shot(page, 'bulletin-switch');
  await page.getByRole('radio', { name: 'Work' }).click();
  await expect(local).toBeVisible();
});
