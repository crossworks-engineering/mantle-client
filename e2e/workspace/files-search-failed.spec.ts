import { expect, test } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * A file search that fails must say so. Before this the Files screen showed
 * a failed search as "0 results" with the "Nothing matched" text, which is a
 * different fact: the person then believes the file is not there.
 */

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  api.fileFolders = true;
});
test.afterEach(async () => {
  await api.close();
});

test('a failed file search shows an error with Retry, not "Nothing matched"', async ({ page }) => {
  let calls = 0;
  let fail = true;
  await page.route('**/api/search?**', (route) => {
    calls += 1;
    return fail
      ? route.fulfill({ status: 503, json: { error: 'Service unavailable' } })
      : route.fulfill({ status: 200, json: { results: [] } });
  });
  await signIn(page, 'admin');
  await page.goto('/files?q=pump');

  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Search failed' })).toBeVisible();
  await expect(main.getByRole('alert')).toContainText('The search failed');
  await expect(main.getByText('Nothing matched')).toHaveCount(0);
  await test.info().attach('search-failed', {
    body: await page.screenshot(),
    contentType: 'image/png',
  });

  // Retry runs the same search again; a good answer with no hit is "Nothing matched".
  fail = false;
  const before = calls;
  await main.getByRole('button', { name: 'Retry', exact: true }).click();
  await expect(main.getByText('Nothing matched')).toBeVisible();
  expect(calls).toBeGreaterThan(before);
});
