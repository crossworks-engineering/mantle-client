import { expect, test, type Page } from '@playwright/test';
import { newMockShared, sharedPeers, tallCanvas, type MockSharedBox } from './mock-shared';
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
  await expect(nav(page).getByText('Contacts only')).toHaveCount(0);
  for (const screen of ['draw', 'tables', 'formulas', 'tasks', 'events', 'recall', 'secrets']) {
    await expect(row(page, library, 'Plant work', screen)).toBeVisible();
  }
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

test('a shared table shows its formats, its tabs and the rest of a long one', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'Plant work', 'tables').click();
  const tree = page.getByRole('tree');
  await tree.getByRole('button', { name: 'Unfold Pumps' }).click();
  await tree.getByRole('treeitem', { name: 'Pump register' }).click();
  await expect(page.getByText('USD 1250.50')).toBeVisible();
  await shot(page, 'table');
  await page.getByRole('tab', { name: 'Spares' }).click();
  await expect(page.getByText('Seal kit')).toBeVisible();
  await tree.getByRole('treeitem', { name: 'Flow readings' }).click();
  await expect(page.getByText('showing 1,000 of 1,500 rows')).toBeVisible();
  await page.getByRole('button', { name: 'Load more rows' }).click();
  await expect(page.getByText('showing 1,000 of 1,500 rows')).toHaveCount(0);
});

test('a shared drawing opens on its canvas, with its picture', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'Plant work', 'draw').click();
  const picture = page.waitForResponse((r) => /\/api\/shared\/[^/]+\/files\//.test(r.url()));
  await page.getByRole('tree').getByRole('treeitem', { name: 'Pump loop' }).click();
  expect((await picture).status()).toBe(200);
  await expect(page.locator('.excalidraw canvas').first()).toBeVisible();
  // The box put HTML in it, which never runs here.
  await expect(page.locator('.excalidraw iframe')).toHaveCount(0);
  await shot(page, 'drawing');
});

test('a shared formula calculates on its own box', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'Plant work', 'formulas').click();
  await page.getByRole('tree').getByRole('treeitem', { name: 'Pump power' }).click();
  await page.getByRole('textbox', { name: /^Q/ }).fill('60');
  await page.getByRole('textbox', { name: /^H/ }).fill('30');
  await page.getByRole('button', { name: 'Evaluate formula' }).click();
  await expect(page.getByText('7.01', { exact: true })).toBeVisible();
  await shot(page, 'formula');
  await page.getByRole('textbox', { name: /^Q/ }).fill('0');
  await page.getByRole('button', { name: 'Evaluate formula' }).click();
  await expect(page.getByRole('alert').getByText(/missing required input/)).toBeVisible();
});

test('shared tasks show in their tree and on the board, with nothing to change', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'Plant work', 'tasks').click();
  await page
    .getByRole('tree')
    .getByRole('treeitem', { name: /Replace the seal/ })
    .click();
  await expect(page.getByText('Order the seal kit')).toBeVisible();
  await expect(page.getByRole('checkbox', { name: 'Isolate the pump' })).toBeDisabled();
  await expect(page.getByPlaceholder('Add a step…')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Attach' })).toHaveCount(0);
  // Its file is asked for with the task that holds it.
  const picture = page.getByRole('img', { name: 'Leak at the seal.png' });
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeTruthy();
  // A link in its text opens on its own box.
  await expect(page.getByRole('link', { name: 'the guide' })).toHaveAttribute(
    'href',
    'https://library-box.example.invalid/pages/seal',
  );
  await shot(page, 'task');
  await page.getByRole('button', { name: 'Board view' }).click();
  await expect(page.getByRole('heading', { name: 'In progress' })).toBeVisible();
  await expect(page.getByText('Order gaskets')).toBeVisible();
  await shot(page, 'task-board');
  await page.getByText('Check the relief valves').click();
  await expect(page.getByRole('heading', { name: 'Check the relief valves' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Check the relief valves' })).toHaveCount(0);
});

test('a shared event shows its time and can go to a calendar', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'Plant work', 'events').click();
  await page
    .getByRole('tree')
    .getByRole('treeitem', { name: /Pump shutdown/ })
    .click();
  await expect(page.getByText('Pump house')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add to calendar' })).toBeVisible();
  await shot(page, 'event');
});

test('a shared Recall map shows its cards and its graph, and an Admin user accepts it', async ({
  page,
}) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'Plant work', 'recall').click();
  await page.getByRole('tree').getByRole('treeitem', { name: 'Pump work' }).click();
  await expect(page.getByText(/Every pump job starts with the isolation/)).toBeVisible();
  // An option leads to its card, and Back comes back.
  await page.getByRole('button', { name: /^Change a seal The seal leaks/ }).click();
  await expect(page.getByText(/Use the kit for the size/)).toBeVisible();
  await page.goBack();
  await expect(page.getByText(/Every pump job starts/)).toBeVisible();
  const accept = page.getByRole('switch', { name: /Let agents here use this map/ });
  await expect(accept).not.toBeChecked();
  await accept.click();
  await expect(page.getByText('Used by agents here')).toBeVisible();
  await expect(accept).toBeChecked();
  expect(boxes[0]!.maps).toHaveLength(1);
  await page.getByText('The agents here can use this map now.').waitFor({ state: 'hidden' });
  await shot(page, 'recall');
  await page.getByRole('tab', { name: 'Graph' }).click();
  await expect(page.locator('.react-flow__node').first()).toBeVisible();
  await shot(page, 'recall-graph');
});

test('a user who is no Admin user reads a shared Recall map, with no switch', async ({ page }) => {
  await signIn(page, 'member');
  await row(page, boxes[0]!, 'Plant work', 'recall').click();
  await page.getByRole('tree').getByRole('treeitem', { name: 'Pump work' }).click();
  await expect(page.getByText(/Every pump job starts/)).toBeVisible();
  await expect(page.getByRole('switch')).toHaveCount(0);
});

test('a shared secret shows its value only once the person presses Reveal', async ({ page }) => {
  await signIn(page, 'member');
  await row(page, boxes[0]!, 'Plant work', 'secrets').click();
  await page.getByRole('tree').getByRole('treeitem', { name: 'Pump panel PIN' }).click();
  await expect(page.getByText('Opens the control panel of pump P-101.')).toBeVisible();
  await expect(page.getByText('2 fields + note · sealed')).toBeVisible();
  expect(boxes[0]!.reveals).toBeUndefined();
  await shot(page, 'secret-sealed');
  const value = page.getByText('mock-pin-4711');
  await page.getByRole('button', { name: 'Reveal' }).click();
  await expect(value).toBeVisible();
  expect(boxes[0]!.reveals).toHaveLength(1);
  // An agent's look paints the value over.
  await expect(page.locator('[data-secret]').filter({ has: value })).toHaveCount(1);
  await shot(page, 'secret-revealed');
  await page.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(value).toHaveCount(0);
  // Turned off on its box: the reveal says so, and nothing shows.
  boxes[0]!.sealed = true;
  await page.getByRole('button', { name: 'Reveal' }).click();
  await expect(page.getByText(/must first let this box reveal secrets/)).toBeVisible();
  await expect(value).toHaveCount(0);
});

test('an Admin user lets a linked box reveal secrets, off by default', async ({ page }) => {
  await page.route('**/api/peers', (route) =>
    route.fulfill({ json: { peers: sharedPeers(boxes, LOGINS.member.loginId) } }),
  );
  await signIn(page, 'admin');
  await page.goto(`/settings/peers?selected=${boxes[1]!.id}`);
  const reveal = page.getByRole('switch', { name: 'Reveal secrets' });
  await expect(reveal).not.toBeChecked();
  await reveal.click();
  await expect(reveal).toBeChecked();
  expect(boxes.map((b) => b.revealSecrets)).toEqual([undefined, true]);
  await page.getByText('Saved', { exact: true }).waitFor({ state: 'hidden' });
  await reveal.scrollIntoViewIfNeeded();
  await shot(page, 'secret-switch');
});

test('shared apps show as a gallery and in their folders', async ({ page }) => {
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'App Library', 'apps').click();
  await expect(page.getByText('Valve register').first()).toBeVisible();
  await shot(page, 'apps-gallery');

  // The pointer on a card says that the card opens: the hand, and the card lit.
  const card = page.getByRole('main').getByRole('button', { name: /Valve register/ });
  const border = await card.evaluate((el) => getComputedStyle(el).borderColor);
  await card.hover();
  await expect(card).toHaveCSS('cursor', 'pointer');
  await expect(card).not.toHaveCSS('border-color', border);
  await shot(page, 'apps-gallery-hover');
});

test('a shared app shows its guide and runs before someone installs it', async ({ page }) => {
  const library = boxes[0]!.workspaces[0]!;
  const app = library.items.apps![0]!;
  const lockOut = boxes[1]!.workspaces[0]!.items.present!.find(
    (c) => c.title === 'Lock out in four steps',
  )!;
  const guide = { ...lockOut, title: 'How the wall check works', source: tallCanvas };
  library.items.present = [guide];
  library.appPages = {
    [app.id]: {
      cover: true,
      data: true,
      guide: { id: guide.id, kind: 'present', title: guide.title },
    },
  };
  await signIn(page, 'admin');
  await row(page, boxes[0]!, 'App Library', 'apps').click();
  await page.getByRole('button', { name: /Pipe wall check/ }).click();
  const main = page.getByRole('main');
  const header = main.getByTestId('item-header');
  await expect(header.getByRole('button', { name: 'All apps' })).toBeVisible();
  await expect(main.getByRole('button', { name: 'Install App' })).toBeVisible();
  await shot(page, 'app-page');

  // The page is as wide as its handle says.
  const handle = main.getByRole('separator', { name: 'Page width' });
  const wide = (await header.boundingBox())!.width;
  await handle.press('ArrowLeft');
  await expect.poll(async () => (await header.boundingBox())!.width).toBeLessThan(wide);
  await handle.dblclick();

  await main.getByRole('tab', { name: guide.title }).click();
  await expect(main.getByRole('button', { name: 'Full screen' })).toBeEnabled();
  // Named as on the Present screen: it is the present that starts again, not the install.
  await expect(main.getByRole('button', { name: 'Replay from the start' })).toBeVisible();
  await main.getByRole('button', { name: 'Full screen' }).scrollIntoViewIfNeeded();
  await shot(page, 'app-guide');

  // The guide is as tall as its document at any width: the page scrolls.
  const canvas = main.locator('iframe');
  const lastLine = canvas.contentFrame().getByText('The last line of the page.');
  const tall = async () => {
    const { width, height } = (await canvas.boundingBox())!;
    return Math.abs(height - (width * 1754) / 1240);
  };
  await expect.poll(tall).toBeLessThan(30);
  await canvas.hover({ position: { x: 200, y: 20 } });
  await page.mouse.wheel(0, 5000);
  await expect(lastLine).toBeInViewport();
  await shot(page, 'app-guide-end');
  const guideWide = (await canvas.boundingBox())!.width;
  for (let i = 0; i < 4; i++) await handle.press('ArrowLeft');
  await expect.poll(async () => (await canvas.boundingBox())!.width).toBeLessThan(guideWide);
  await expect.poll(tall).toBeLessThan(30);
  await handle.dblclick();

  await main.getByRole('button', { name: 'Preview App' }).click();
  await expect(main.getByText('You see the data on Library box, read only.')).toBeVisible();
  const frame = main.getByTestId('shared-app-trial').frameLocator('iframe');
  await expect(frame.getByText('Point A7: 7.4 mm')).toBeVisible();
  await expect(frame.getByText('Tools are off in a preview.')).toBeVisible();
  await shot(page, 'app-preview');
  await main.getByRole('button', { name: 'Close preview' }).click();

  await main.getByRole('button', { name: 'Install App' }).click();
  await expect(page.getByRole('dialog', { name: 'Install App' })).toBeVisible();
  await shot(page, 'app-install');
  await page.keyboard.press('Escape');
  await header.getByRole('button', { name: 'All apps' }).click();
  await expect(main.getByRole('button', { name: /Valve register/ })).toBeVisible();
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
