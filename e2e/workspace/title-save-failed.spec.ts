import { expect, test } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * The live save of an item's title must not fail in silence. Before this a
 * refused title write said nothing, and the screen kept a title the brain
 * did not have. Checked on a table (pages and drawings use the same helper).
 */

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

test('a failed title save shows "Could not save the title"', async ({ page }) => {
  let patches = 0;
  await page.route('**/api/tables/abcdef*', (route) => {
    if (route.request().method() !== 'PATCH') return route.fallback();
    patches += 1;
    return route.fulfill({ status: 500, json: { error: 'The brain is busy' } });
  });

  // Import a one-row table as a member; the new table opens.
  await signIn(page, 'member');
  await page.goto('/tables');
  await page
    .getByRole('button', { name: /^Workspace:/ })
    .first()
    .click();
  await page.getByRole('menuitemradio', { name: /^Team( Moderator)?$/ }).click();
  await page.getByRole('main').getByRole('button', { name: 'Import a table', exact: true }).click();
  await page.locator('#table-import-file').setInputFiles({
    name: 'stock-list.csv',
    mimeType: 'text/csv',
    buffer: Buffer.from('Name\nFirst row\n'),
  });
  await page.getByRole('button', { name: 'Import table' }).click();
  await expect(page).toHaveURL((u) => u.pathname.startsWith('/tables/abcdef'));

  await page.getByRole('main').getByRole('textbox', { name: 'Table title' }).fill('Spare parts');
  await expect(page.getByText(/^Could not save the title/)).toBeVisible();
  expect(patches).toBeGreaterThan(0);
  await test.info().attach('title-save-failed', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});
