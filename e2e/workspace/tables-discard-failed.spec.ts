import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * A table's "Discard the draft" must tell the truth. Before this a failed
 * discard call was swallowed and the screen still said "Draft discarded".
 */

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

/** Import a one-row table as a member; the new table opens. */
async function openImportedTable(page: Page) {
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
  const cell = page.getByRole('main').getByRole('textbox', { name: 'Name', exact: true });
  await expect(cell).toHaveValue('First row');
  return cell;
}

test('a failed discard shows the error, never "Draft discarded"', async ({ page }) => {
  // The draft saves go through; only the discard call fails.
  await page.route('**/api/tables/*/draft', (route) =>
    route.fulfill({ status: 200, json: { draft_rev: 1 } }),
  );
  let discards = 0;
  await page.route('**/api/tables/*/discard-draft', (route) => {
    discards += 1;
    return route.fulfill({ status: 500, json: { error: 'The brain could not discard it' } });
  });
  const cell = await openImportedTable(page);
  await cell.fill('Changed');
  await cell.blur();

  await page.getByRole('main').getByRole('button', { name: 'Discard the draft' }).click();

  await expect(page.getByText('The brain could not discard it')).toBeVisible();
  await expect(page.getByText('Draft discarded')).toHaveCount(0);
  expect(discards).toBe(1);
  // The edit is still on screen: nothing was thrown away.
  await expect(cell).toHaveValue('Changed');
  await test.info().attach('discard-failed', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });
});
