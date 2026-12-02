import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * The Activity column's queue strip: the `queue` block of GET /api/activity
 * (the extract queue of the whole box, as counts). The strip shows while
 * the queue has work; the collapsed rail gets a waiting pip. A server before
 * the field sends no block, and the column then looks as it did. The shell
 * mounts the column for an Admin user only, so every case signs in as one. With
 * ACTIVITY_SHOTS=<dir> each state is also saved as a picture. In-memory
 * brain, no real one.
 */

const SHOTS = process.env.ACTIVITY_SHOTS;

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

type Queue = {
  running: number;
  waiting: number;
  retrying: number;
  doneLast10Min: number;
  deadLettered: number;
  busy: boolean;
};

/** GET /api/activity answers empty lists, with `queue` when one is given. */
async function activityAnswers(page: Page, queue?: Queue | null) {
  await page.route('**/api/activity', (route) =>
    route.fulfill({
      status: 200,
      json: { active: [], recent: [], failures: [], ...(queue === undefined ? {} : { queue }) },
    }),
  );
}

const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

const column = (page: Page) => page.locator('[data-tour="activity"]');

async function openColumn(page: Page) {
  await page.getByRole('button', { name: 'Expand activity' }).click();
  await expect(page.getByRole('button', { name: 'Collapse activity' })).toBeVisible();
}

test('a busy queue shows its counts, the busy word and the time left', async ({ page }) => {
  await activityAnswers(page, {
    running: 4,
    waiting: 412,
    retrying: 2,
    doneLast10Min: 38,
    deadLettered: 0,
    busy: true,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'admin');
  await page.goto('/pages');

  // Collapsed (the default): the waiting pip, the strip's own "waiting".
  const pip = column(page).getByRole('button', { name: '412 waiting in the queue' });
  await expect(pip).toBeVisible();
  await expect(pip).toContainText('412');
  await shot(page, 'queue-collapsed');

  await openColumn(page);
  const col = column(page);
  await expect(col.getByText('Queue', { exact: true })).toBeVisible();
  await expect(col).toContainText('412 waiting');
  await expect(col).toContainText('4 reading');
  await expect(col).toContainText('2 retry');
  await expect(col).toContainText('38 done in 10 min');
  await expect(col).toContainText('about 1 h 50 min left');
  await expect(col.getByText('busy', { exact: true })).toBeVisible();
  // An Admin user may open Status: the strip is the link to its queues.
  await expect(col.getByRole('link', { name: /412 waiting/ })).toHaveAttribute(
    'href',
    '/status#status-queues',
  );
  // The strip does not push the column wider than its box.
  expect(await col.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  await shot(page, 'queue-open');

  // The link lands on the Status screen's queues section.
  await col.getByRole('link', { name: /412 waiting/ }).click();
  await expect(page).toHaveURL((u) => u.pathname === '/status' && u.hash === '#status-queues');
  await expect(page.locator('#status-queues')).toBeInViewport();
});

test('a calm queue: no busy word, no retry part, and the dead letters are said', async ({
  page,
}) => {
  await activityAnswers(page, {
    running: 1,
    waiting: 3,
    retrying: 0,
    doneLast10Min: 12,
    deadLettered: 2,
    busy: false,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await signIn(page, 'admin');
  await openColumn(page);
  const col = column(page);
  await expect(col).toContainText('3 waiting');
  await expect(col).toContainText('1 reading');
  await expect(col).not.toContainText('retry');
  await expect(col).toContainText('12 done in 10 min');
  await expect(col).toContainText('about 3 min left');
  await expect(col).toContainText('2 could not be read');
  await expect(col.getByText('busy', { exact: true })).toHaveCount(0);
  await shot(page, 'queue-calm');
});

const NO_STRIP: Array<[string, Queue | null | undefined]> = [
  [
    'a quiet queue with old dead letters',
    { running: 0, waiting: 0, retrying: 0, doneLast10Min: 0, deadLettered: 3, busy: false },
  ],
  ['a null block (the counts could not be read)', null],
  ['a server before the field', undefined],
];

for (const [name, queue] of NO_STRIP) {
  test(`${name} shows no strip and no pip`, async ({ page }) => {
    await activityAnswers(page, queue);
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, 'admin');
    const col = column(page);
    await openColumn(page);
    // The activity answer has arrived: the empty state is drawn from it.
    await expect(col).toContainText('No recent activity');
    await expect(col.getByText('Queue', { exact: true })).toHaveCount(0);
    // Collapsed again, with that same answer: no waiting pip.
    await page.getByRole('button', { name: 'Collapse activity' }).click();
    await expect(page.getByRole('button', { name: 'Expand activity' })).toBeVisible();
    await expect(col.getByRole('button', { name: /waiting in the queue/ })).toHaveCount(0);
  });
}
