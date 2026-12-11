import { expect, test, type Locator, type Page } from '@playwright/test';
import { PAGES, signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * The Pages screen's layout (owner, 2026-12-11), on a wide window:
 *
 * 1. A solid background (the forms' card colour), on by default, switched in
 *    the page header and kept.
 * 2. "On this page" (or its button) sits at the left of the page, beside the
 *    folders. The text is centred between it and the width handle. The
 *    handle keeps its place on screen, so when the outline or the folders
 *    collapse the space grows and the text centres again.
 * 3. The page's width handle never hides behind Activity. Dragged into the
 *    16px next to Activity it shows a lock; released there, the page fills
 *    up to Activity and Activity's handle moves both. The lock button splits
 *    them, the handle 20px back.
 *
 * With PAGES_SHOTS=<dir> each step is also saved as a picture, for a person
 * to look at. In-memory brain, no real one.
 */

const SHOTS = process.env.PAGES_SHOTS;

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL, page }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  const para = (text: string) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const heading = (id: string, level: number, text: string) => ({
    type: 'heading',
    attrs: { id, level },
    content: [{ type: 'text', text }],
  });
  const body = 'This paragraph is here to give the page a measure to read. '.repeat(5);
  api.pageDocs[PAGES.policy.id] = {
    type: 'doc',
    content: [
      heading('h-a', 1, 'Security and technology'),
      para(body),
      heading('h-b', 2, 'Identifying our position'),
      para(body),
      heading('h-c', 2, 'What we propose'),
      para(body),
    ],
  };
  await page.setViewportSize({ width: 1920, height: 1080 });
  if (SHOTS) await backdrop(page);
});

const NEAT =
  '{"v":2,"seed":3578878819,"tone":"auto","speed":0,"style":"aurora","pal":"brand","str":0.55,"scale":1,"warp":0.5,"soft":0.6,"light":0.5,"grain":0.12,"angle":0}';

/** For the pictures: the dark theme with a gradient backdrop, as on a box
 *  that turned one on, so solid and not solid look different. */
async function backdrop(page: Page) {
  await page.route('**/api/appearance**', (route) =>
    route.fulfill({ json: { siteName: null, neatBackground: NEAT, shareNeat: true } }),
  );
  await page.addInitScript(() => window.localStorage.setItem('theme', 'dark'));
  await page.route('**/env.js', async (route) => {
    const res = await route.fetch();
    const body = await res.text();
    await route.fulfill({
      response: res,
      body: `${body}\n;(function(){var e=(window.__MANTLE_ENV__=window.__MANTLE_ENV__||{});e.appearance=Object.assign({},e.appearance||{},{colorTheme:"jackdaw",neatBackground:${JSON.stringify(NEAT)}});})();`,
    });
  });
}
test.afterEach(async () => {
  await api.close();
});

async function shot(page: Page, name: string, keepPointer = false) {
  if (!SHOTS) return;
  // Off every control, so no hover colour is in the picture.
  if (!keepPointer) await page.mouse.move(1000, 1070);
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/${name}.png` });
}

const box = async (l: Locator) => (await l.boundingBox())!;

async function openPolicy(page: Page) {
  await signIn(page, 'admin');
  await page.goto(`/pages/${PAGES.policy.id}`);
  const detail = page.getByTestId('page-pane');
  const prose = detail.locator('.ProseMirror').first();
  await expect(prose).toBeVisible({ timeout: 20_000 });
  return { detail, prose };
}

test('the page is solid by default, and the header switch is kept', async ({ page }) => {
  const { detail } = await openPolicy(page);
  const pane = detail;
  await expect(pane).toHaveAttribute('data-page-solid', 'true');
  await shot(page, '1-solid-on');

  await detail.getByRole('button', { name: 'Solid background: on' }).click();
  await expect(pane).toHaveAttribute('data-page-solid', 'false');
  await shot(page, '1-solid-off');

  await page.reload();
  await expect(detail).toHaveAttribute('data-page-solid', 'false');
  await detail.getByRole('button', { name: 'Solid background: off' }).click();
  await expect(detail).toHaveAttribute('data-page-solid', 'true');
});

/** The text's gaps: from the outline (or its button, or the pane) on the
 *  left, and to the width handle's rule on the right. */
async function gaps(detail: Locator) {
  const body = await box(detail.getByTestId('page-body'));
  const nav = detail.getByRole('navigation', { name: 'Page outline' });
  const show = detail.getByRole('button', { name: 'Show outline' });
  const leftBox = (await nav.count()) ? await box(nav) : await box(show);
  const handle = await box(detail.getByRole('separator', { name: 'Page width' }));
  // The rule sits 4px into the handle's 16px hitbox.
  const bar = handle.x + 4;
  return {
    left: body.x - (leftBox.x + leftBox.width),
    right: bar - (body.x + body.width),
    bar,
    space: bar - (leftBox.x + leftBox.width),
  };
}

test('the outline sits at the left, and the text is centred between it and the handle', async ({
  page,
}) => {
  const { detail } = await openPolicy(page);
  const outline = detail.getByRole('navigation', { name: 'Page outline' });
  await expect(outline).toBeVisible();

  const pane = await box(detail);
  expect((await box(outline)).x - pane.x, 'the outline floats away from the folders').toBeLessThan(
    64,
  );
  const open = await gaps(detail);
  expect(Math.abs(open.left - open.right), 'the text is not centred').toBeLessThan(4);
  await shot(page, '2-outline-open');

  // Collapse the outline: its button stays at the left, the space grows, and
  // the text centres again in it.
  await outline.getByRole('button', { name: 'Hide outline' }).click();
  const show = detail.getByRole('button', { name: 'Show outline' });
  await expect(show).toBeVisible();
  expect((await box(show)).x - pane.x, 'the outline button floats').toBeLessThan(64);
  await expect
    .poll(async () => (await gaps(detail)).space - open.space, { message: 'no more space' })
    .toBeGreaterThan(150);
  const shut = await gaps(detail);
  expect(Math.abs(shut.left - shut.right), 'the text is not centred').toBeLessThan(4);
  await shot(page, '2-outline-collapsed');
  await show.click();

  // Collapse the folders (focus mode): the handle keeps its place on screen,
  // the outline moves left with the pane, and the text centres again.
  const before = await gaps(detail);
  await detail.getByTestId('focus-toggle').first().click();
  // Wait for the shell's ease to end: the space has grown and stays put.
  let last = before.space;
  await expect
    .poll(
      async () => {
        const g = await gaps(detail);
        const settled = Math.abs(g.space - last) < 1;
        last = g.space;
        return settled && g.space - before.space > 150;
      },
      { message: 'no more space', intervals: [300] },
    )
    .toBe(true);
  const wide = await gaps(detail);
  expect(Math.abs(wide.bar - before.bar), 'the handle moved').toBeLessThan(2);
  expect(Math.abs(wide.left - wide.right), 'the text is not centred').toBeLessThan(4);
  await shot(page, '2-folders-collapsed');
});

test('the width handle locks to Activity, moves with it, and unlocks', async ({ page }) => {
  const { detail, prose } = await openPolicy(page);
  await page.getByRole('button', { name: 'Expand activity' }).click();
  const activityHandle = page.getByRole('separator', { name: 'Resize activity column' });
  await expect(activityHandle).toBeVisible();

  // Wait for Activity to open: the page's room then ends where it starts.
  const activity = page.locator('aside[data-tour="activity"]');
  await expect
    .poll(async () => {
      const r = await box(detail);
      return Math.round(Math.abs((await box(activity)).x - (r.x + r.width)));
    })
    .toBeLessThan(2);

  const handle = detail.getByRole('separator', { name: 'Page width' });
  await expect(handle).toHaveCount(1);
  const room = await box(detail);
  const roomRight = room.x + room.width;

  // Drag near Activity, but not into the lock zone: no lock, and the handle
  // stays clear of Activity.
  const grip = await box(handle);
  const y = grip.y + grip.height / 2;
  await page.mouse.move(grip.x + grip.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(roomRight - 40, y, { steps: 10 });
  await expect(detail.locator('[data-slot="measure-lock-hint"]')).toHaveCount(0);
  // Into the zone: the lock shows, and the handle still does not go under.
  await page.mouse.move(roomRight - 4, y, { steps: 4 });
  await expect(detail.locator('[data-slot="measure-lock-hint"]')).toBeVisible();
  const near = await box(handle);
  expect(near.x + near.width, 'the handle went under Activity').toBeLessThanOrEqual(roomRight);
  await shot(page, '3-lock-shows', true);
  await page.mouse.up();

  // Locked: one edge. The page fills up to Activity.
  const unlock = detail.getByRole('button', { name: 'Unlock page width' });
  await expect(unlock).toBeVisible();
  await expect(handle).toHaveCount(0);
  await shot(page, '3-locked');
  const lockedRight = async () => {
    const r = await box(detail.locator('[data-measure-locked] > div').first());
    return r.x + r.width;
  };
  const paneRight = async () => {
    const r = await box(detail);
    return r.x + r.width;
  };
  await expect
    .poll(async () => Math.abs((await lockedRight()) - (await paneRight())), {
      message: 'the locked page does not reach Activity',
    })
    .toBeLessThan(2);

  // Activity's handle moves both.
  const a = await box(activityHandle);
  await page.mouse.move(a.x + a.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 - 120, y, { steps: 10 });
  await page.mouse.up();
  await expect
    .poll(async () => roomRight - (await lockedRight()), {
      message: 'the page did not follow Activity',
    })
    .toBeGreaterThan(100);
  await shot(page, '3-locked-moved');

  // Unlock: the handle is back, 20px from Activity, and the lock is kept off.
  const newRoom = await box(detail);
  await unlock.click();
  await expect(handle).toHaveCount(1);
  const back = await box(handle);
  // The rule sits 4px into the 16px hitbox.
  const edge = back.x + 4;
  expect(Math.abs(newRoom.x + newRoom.width - edge - 20)).toBeLessThan(3);
  await shot(page, '3-unlocked');

  // The lock is kept with the layout.
  const g = await box(handle);
  await page.mouse.move(g.x + g.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(newRoom.x + newRoom.width, y, { steps: 6 });
  await page.mouse.up();
  await expect(unlock).toBeVisible();
  await page.reload();
  await expect(prose).toBeVisible({ timeout: 20_000 });
  await expect(detail.getByRole('button', { name: 'Unlock page width' })).toBeVisible();
});

test('the editor has the same layout: solid, the outline at the left, a lock', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto(`/pages/${PAGES.policy.id}?edit=1`);
  const detail = page.getByTestId('page-pane');
  await expect(detail.locator('.ProseMirror[contenteditable="true"]').first()).toBeVisible({
    timeout: 20_000,
  });
  await expect(detail).toHaveAttribute('data-page-solid', 'true');
  await expect(detail.getByRole('button', { name: 'Solid background: on' })).toBeVisible();
  const outline = detail.getByRole('navigation', { name: 'Page outline' });
  await expect(outline).toBeVisible();
  expect((await box(outline)).x - (await box(detail)).x).toBeLessThan(64);
  await expect(detail.getByRole('separator', { name: 'Page width' })).toHaveCount(1);
  await shot(page, '4-editor');
});
