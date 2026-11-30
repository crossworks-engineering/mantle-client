import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * A large folder comes in pages (product audit T4): the Files list asks for
 * 500 rows, the two-pane view for 200 a pane, and the next page when the
 * list is scrolled near its end. The mock folder has two pages.
 */

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  api.fileFolders = true;
});
test.afterEach(async () => {
  await api.close();
});

const NOW = '2026-11-30T09:00:00.000Z';
const row = (name: string, i: number) => ({
  id: `77777777-7777-4777-8777-${String(i).padStart(12, '0')}`,
  parentPath: 'files',
  filename: name,
  extension: 'md',
  mimeType: 'text/markdown',
  sizeBytes: 10,
  isText: true,
  summary: null,
  indexing: null,
  indexingApplied: null,
  createdAt: NOW,
  updatedAt: NOW,
  mayEdit: true,
  mayManage: true,
});
const FIRST = Array.from({ length: 60 }, (_, i) =>
  row(`a-${String(i).padStart(2, '0')}.md`, i + 1),
);
const LAST = row('zz-last.md', 999);

/** The root folder in two pages; the asks it got, as their query strings. */
async function twoPages(page: Page): Promise<URLSearchParams[]> {
  const asks: URLSearchParams[] = [];
  await page.route(
    (u) => u.pathname === '/api/files/files',
    async (route) => {
      const u = new URL(route.request().url());
      if (route.request().method() !== 'GET' || u.searchParams.get('parent') !== 'files') {
        return route.fallback();
      }
      asks.push(u.searchParams);
      return u.searchParams.get('cursor') === 'c1'
        ? route.fulfill({ json: { files: [LAST], nextCursor: null } })
        : route.fulfill({ json: { files: FIRST, nextCursor: 'c1' } });
    },
  );
  return asks;
}

test('the Files list shows the first page, then the next one near its end', async ({ page }) => {
  const asks = await twoPages(page);
  await signIn(page, 'admin');
  await page.goto('/files?path=files');

  const main = page.getByRole('main');
  await expect(main.getByText('a-00.md')).toBeVisible();
  // Scrolling to the end shows the Load more files row, which reads the next page.
  await main.getByText('a-59.md').hover();
  await page.mouse.wheel(0, 20000);
  await expect(main.getByText('zz-last.md')).toBeVisible();
  await expect(main.getByRole('button', { name: 'Load more files' })).toHaveCount(0);

  expect(asks[0]?.get('limit')).toBe('500');
  expect(asks[0]?.has('cursor')).toBe(false);
  expect(asks.some((q) => q.get('cursor') === 'c1' && q.get('limit') === '500')).toBe(true);
});

test('a sort reads the rest of the folder first', async ({ page }) => {
  const asks = await twoPages(page);
  await signIn(page, 'admin');
  await page.goto('/files?path=files');

  const main = page.getByRole('main');
  await expect(main.getByText('a-00.md')).toBeVisible();
  await main.getByRole('button', { name: 'Size', exact: true }).click();
  await expect(main.getByText('zz-last.md')).toBeAttached();
  expect(asks.some((q) => q.get('cursor') === 'c1')).toBe(true);
  await expect(main.getByRole('button', { name: 'Load more files' })).toHaveCount(0);
});

test('a pane of the two-pane view reads its folder in pages of 200', async ({ page }) => {
  const asks = await twoPages(page);
  await page.addInitScript(() => localStorage.setItem('files:view', 'dual'));
  await signIn(page, 'admin');
  await page.goto('/files?path=files');

  const main = page.getByRole('main');
  await expect(main.getByText('a-00.md').first()).toBeVisible();
  await main.getByText('a-59.md').first().hover();
  await page.mouse.wheel(0, 20000);
  await expect(main.getByText('zz-last.md').first()).toBeVisible();
  expect(asks.some((q) => q.get('limit') === '200' && !q.has('cursor'))).toBe(true);
  expect(asks.some((q) => q.get('limit') === '200' && q.get('cursor') === 'c1')).toBe(true);
});
