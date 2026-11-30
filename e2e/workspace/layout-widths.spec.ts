import { expect, test, type Page } from '@playwright/test';
import { PAGES, signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * The shell at a phone, a tablet and a desktop width (T7). At each width the
 * content area keeps its room and no screen runs wider than the window. With
 * LAYOUT_SHOTS=<dir> each screen is also saved as a picture, for a person to
 * look at. In-memory brain, no real one.
 */

const WIDTHS = [
  { name: 'phone', width: 375, height: 812 },
  { name: 'tablet', width: 768, height: 1024 },
  { name: 'desktop', width: 1440, height: 900 },
] as const;

const SCREENS = [
  { name: 'home', path: '/' },
  { name: 'pages', path: '/pages' },
  { name: 'page', path: `/pages/${PAGES.policy.id}` },
  { name: 'notes', path: '/notes' },
  { name: 'files', path: '/files' },
  { name: 'tables', path: '/tables' },
  { name: 'email', path: '/inbox' },
  { name: 'studio', path: '/studio' },
  { name: 'users', path: '/settings/users' },
] as const;

const SHOTS = process.env.LAYOUT_SHOTS;

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

/** How far the content runs past its box, sideways: 0 when it fits. */
async function sideOverflow(page: Page): Promise<number> {
  return page.evaluate(() => {
    const doc = document.documentElement.scrollWidth - window.innerWidth;
    const main = document.querySelector('main');
    const inMain = main ? main.scrollWidth - main.clientWidth : 0;
    return Math.max(doc, inMain);
  });
}

for (const w of WIDTHS) {
  for (const s of SCREENS) {
    test(`${s.path} fits a ${w.name} (${w.width} px)`, async ({ page }) => {
      await page.setViewportSize({ width: w.width, height: w.height });
      await signIn(page, 'admin');
      await page.goto(s.path);
      await expect(page.getByRole('main')).toBeVisible();
      // Let the lists and the lazy panes land.
      await expect(page.locator('main [aria-busy="true"]')).toHaveCount(0);
      await page.waitForTimeout(800);
      if (SHOTS) await page.screenshot({ path: `${SHOTS}/${w.name}-${s.name}.png` });
      expect(await sideOverflow(page), `${s.path} runs wider than the window`).toBeLessThanOrEqual(
        1,
      );
    });
  }
}

const POLICY_TEXT = 'Read the policy before you change the brain.';

test('on a phone a list screen shows the list, then the item with a way back', async ({ page }) => {
  api.pageDocs[PAGES.policy.id] = {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: POLICY_TEXT }] }],
  };
  await page.setViewportSize({ width: 375, height: 812 });
  await signIn(page, 'admin');
  await page.goto('/pages');
  const main = page.getByRole('main');
  await expect(main.locator('[data-layout="one-pane"]')).toBeVisible();
  await expect(main.locator('[data-pane="detail"]')).toBeHidden();
  const row = main.getByRole('treeitem', { name: PAGES.policy.title });
  await row.click();
  await expect(page).toHaveURL((u) => u.pathname === `/pages/${PAGES.policy.id}`);
  // The reader is split out of the first load (T6): it lands, no empty pane.
  await expect(main.getByText(POLICY_TEXT)).toBeVisible();
  await expect(main.locator('[data-pane="list"]')).toBeHidden();
  await main.getByTestId('item-header-back').click();
  await expect(page).toHaveURL((u) => u.pathname === '/pages');
  await expect(row).toBeVisible();
  await expect(main.locator('[data-pane="detail"]')).toBeHidden();
});

test('a deep link to a page loads its split-out reader', async ({ page }) => {
  api.pageDocs[PAGES.policy.id] = {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: POLICY_TEXT }] }],
  };
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'admin');
  await page.goto(`/pages/${PAGES.policy.id}`);
  const main = page.getByRole('main');
  await expect(main.getByText(POLICY_TEXT)).toBeVisible();
  // Wide enough for both panes: side by side, no one-pane or stacked layout.
  await expect(main.getByText(PAGES.handbook.title, { exact: true })).toBeVisible();
  await expect(main.locator('[data-layout]')).toHaveCount(0);
});

test('a narrow window floats Activity over the content, which keeps 680 px', async ({ page }) => {
  // Activity open, the nav dragged to its widest: on main this left the
  // content 360 px of a 1,100 px window.
  await page.addInitScript(() => {
    localStorage.setItem('mantle_pref:mantle_activity_collapsed', JSON.stringify({ v: '0' }));
    localStorage.setItem('mantle_pref:mantle_nav_w', JSON.stringify({ v: '420' }));
  });
  await page.setViewportSize({ width: 1100, height: 800 });
  await signIn(page, 'admin');
  await page.goto('/pages');
  await expect(page.locator('.mantle-shell')).toHaveAttribute('data-activity-float', 'true');
  await expect(page.locator('[data-tour="activity"]')).toBeVisible();
  const main = (await page.getByRole('main').boundingBox())!;
  expect(main.width).toBeGreaterThanOrEqual(680);
  // Room enough again: Activity takes its place beside the content.
  await page.setViewportSize({ width: 1800, height: 800 });
  await expect(page.locator('.mantle-shell')).toHaveAttribute('data-activity-float', 'false');
});

test('a floating Activity never covers the docked assistant', async ({ page }) => {
  // The audit's case: 1,440 px with the nav, Activity and the docked assistant
  // open left the content 384 px on main.
  api.chats.on = true;
  await page.addInitScript(() => {
    localStorage.setItem('mantle_pref:mantle_activity_collapsed', JSON.stringify({ v: '0' }));
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'admin');
  await page.goto('/pages');
  await page.getByRole('button', { name: 'Toggle chats (⌘I)' }).click();
  const dock = page.locator('[data-assistant-panel]');
  const activity = page.locator('[data-tour="activity"]');
  await expect(dock).toBeVisible();
  await expect(page.locator('.mantle-shell')).toHaveAttribute('data-dock-float', 'true');
  await expect(page.locator('.mantle-shell')).toHaveAttribute('data-activity-float', 'true');
  const d = (await dock.boundingBox())!;
  const a = (await activity.boundingBox())!;
  expect(d.x + d.width, 'the assistant ends where Activity starts').toBeLessThanOrEqual(a.x + 1);
  const main = (await page.getByRole('main').boundingBox())!;
  expect(main.width).toBeGreaterThanOrEqual(680);
});
