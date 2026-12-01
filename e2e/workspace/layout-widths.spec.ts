import { expect, test, type Locator, type Page } from '@playwright/test';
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
    // The content area, and the screens that frame their own fixed box
    // (Email), which add nothing to the page's own scroll width, and the
    // panes that clip on their own (MasterDetail's).
    const boxes = [
      ...document.querySelectorAll<HTMLElement>(
        'main, [data-mail-shell], [data-layout], [data-pane], [data-slot="resizable-panel"] > div',
      ),
    ];
    return Math.max(doc, ...boxes.map((b) => b.scrollWidth - b.clientWidth));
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
  await main.getByTestId('pane-back').click();
  await expect(page).toHaveURL((u) => u.pathname === '/pages');
  await expect(row).toBeVisible();
  await expect(main.locator('[data-pane="detail"]')).toBeHidden();
});

test('on a tablet an open page shows alone, not in a squeezed pane', async ({ page }) => {
  // 768 - 200 (nav) leaves 568 px: under the list plus the reader's 480.
  await page.setViewportSize({ width: 768, height: 1024 });
  await signIn(page, 'admin');
  await page.goto(`/pages/${PAGES.policy.id}`);
  const main = page.getByRole('main');
  await expect(main.locator('[data-layout="one-pane"]')).toBeVisible();
  await expect(main.locator('[data-pane="list"]')).toBeHidden();
  await expect(main.getByTestId('pane-back')).toBeVisible();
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

test('Activity that does not fit shows its rail and opens as a drawer', async ({ page }) => {
  // Activity open, the nav dragged to its widest: on main this left the
  // content 360 px of a 1,100 px window.
  await page.addInitScript(() => {
    localStorage.setItem('mantle_pref:mantle_activity_collapsed', JSON.stringify({ v: '0' }));
    localStorage.setItem('mantle_pref:mantle_nav_w', JSON.stringify({ v: '420' }));
  });
  await page.setViewportSize({ width: 1100, height: 800 });
  await signIn(page, 'admin');
  await page.goto('/pages');
  const shell = page.locator('.mantle-shell');
  const main = page.getByRole('main');
  await expect(shell).toHaveAttribute('data-activity-collapsed', 'true');
  const before = (await main.boundingBox())!;
  expect(before.width).toBeGreaterThanOrEqual(680);
  // Its button opens it over the content, which keeps its box.
  await page.getByRole('button', { name: 'Expand activity' }).click();
  await expect(shell).toHaveAttribute('data-activity-drawer', 'true');
  // Its width eases open over 200 ms.
  await expect
    .poll(async () => (await page.locator('[data-tour="activity"]').boundingBox())?.width ?? 0)
    .toBeGreaterThan(300);
  expect((await main.boundingBox())!.width).toBe(before.width);
  await page.getByRole('button', { name: 'Collapse activity' }).click();
  await expect(shell).toHaveAttribute('data-activity-drawer', 'false');
  // Room enough again: Activity open beside the content, as the person left it.
  await page.setViewportSize({ width: 1800, height: 800 });
  await expect(shell).toHaveAttribute('data-activity-collapsed', 'false');
});

test('the docked assistant keeps its column at 1440 and covers the content at 1200', async ({
  page,
}) => {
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
  const shell = page.locator('.mantle-shell');
  const dock = page.locator('[data-assistant-panel]');
  const main = page.getByRole('main');
  await expect(dock).toBeVisible();
  await expect(shell).toHaveAttribute('data-assistant-covers', 'false');
  await expect(shell).toHaveAttribute('data-activity-collapsed', 'true');
  // The rails ease to their widths over 200 ms: read the boxes once they rest.
  const box = async (l: Locator) => (await l.boundingBox())!;
  const activity = page.locator('[data-tour="activity"]');
  await expect
    .poll(async () => {
      const [d, a, m] = [await box(dock), await box(activity), await box(main)];
      return (
        d.x + d.width <= a.x + 1 && // the assistant ends where Activity starts
        m.x + m.width <= d.x + 1 && // the content ends where the assistant starts
        m.width >= 680
      );
    })
    .toBe(true);
  // No room for the column: the assistant covers the content area, as below lg.
  await page.setViewportSize({ width: 1200, height: 900 });
  await expect(shell).toHaveAttribute('data-assistant-covers', 'true');
  await expect.poll(async () => (await box(dock)).x <= (await box(main)).x + 1).toBe(true);
});
