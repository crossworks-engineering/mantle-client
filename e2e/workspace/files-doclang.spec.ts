import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';
import { DCLG_FILE, PDF_FILE, routeDoclang, type DoclangOptions } from './mock-doclang';

/**
 * A PDF's DocLang file in Files (file-doclang.tsx): read only, a page at a
 * time, its tables in the Tables grid. A made-up `.dclg` and the brain's
 * answer for it, in the browser (mock-doclang.ts); the rest is the
 * in-memory brain.
 */

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

async function openPdf(page: Page, query = '', opts?: DoclangOptions) {
  await routeDoclang(page, opts);
  await signIn(page, 'member');
  await page.goto(`/files?path=${PDF_FILE.parentPath}&file=${PDF_FILE.id}${query}`);
}

const pageText = (page: Page) => page.getByTestId('doclang-page-text');

test('the DocLang button opens the view, page 1 in reading order, and File goes back', async ({
  page,
}) => {
  await openPdf(page);
  const button = page.getByRole('button', { name: 'DocLang', exact: true });
  await expect(button).toBeVisible();
  // Its Data view stays beside it.
  await expect(page.getByRole('button', { name: 'Data', exact: true })).toBeVisible();
  await button.click();
  await expect(page).toHaveURL(/view=doclang/);
  await expect(pageText(page)).toHaveText('Page 1 of 3');

  const body = page.getByRole('region', { name: 'Page 1' });
  await expect(body.getByRole('heading', { name: 'Cooling water pumps' })).toBeVisible();
  await expect(body.getByRole('heading', { name: 'Pump list' })).toBeVisible();
  // List items keep their markers and their depth.
  await expect(body.getByText('a. Top up if it is low.')).toBeVisible();
  // Page furniture is there, dimmed.
  const footer = body.getByText('Page 1', { exact: true });
  await expect(footer).toHaveAttribute('title', 'Page header or footer');

  // The table: its caption above it, its columns from its head cells, the
  // rows of its part on page 2 too (one table that runs on).
  const table = body.getByRole('region', { name: 'Table 1: Pumps: rows' });
  await expect(body.getByText('Table 1: Pumps', { exact: true })).toBeVisible();
  await expect(table.getByRole('columnheader')).toHaveCount(4);
  await expect(table.getByRole('columnheader', { name: /Power kW/ })).toBeVisible();
  await expect(table.getByText('P-107', { exact: true })).toBeVisible();
  await expect(body.getByText('Runs on pages 1 to 2')).toBeVisible();

  // Back to the file.
  await page.getByRole('button', { name: 'File', exact: true }).click();
  await expect(page).not.toHaveURL(/view=doclang/);
  await expect(pageText(page)).toHaveCount(0);
});

test('the pager steps through pages, the page is in the URL, and a reload keeps it', async ({
  page,
}) => {
  await openPdf(page, '&view=doclang');
  await expect(pageText(page)).toHaveText('Page 1 of 3');
  await page.getByRole('button', { name: 'Next page' }).click();
  await expect(page).toHaveURL(/dlpage=2/);
  await expect(pageText(page)).toHaveText('Page 2 of 3');

  const body = page.getByRole('region', { name: 'Page 2' });
  // The part of the table that runs on points back to page 1.
  await expect(body.getByText(/goes on here/)).toBeVisible();
  // A chart is not drawn: its caption and words only.
  await expect(body.getByText('A chart, not drawn here.')).toBeVisible();
  await expect(body.getByText('Figure 1: Flow by month')).toBeVisible();
  await expect(body.locator('img, canvas, svg[role="img"]')).toHaveCount(0);
  // A merged head cell is shown once.
  const points = body.getByRole('region', { name: 'Table 2: Test points: rows' });
  await expect(points.getByRole('columnheader', { name: /Pressure bar \/ Min/ })).toBeVisible();
  await expect(points.getByRole('columnheader', { name: /^Max/ })).toBeVisible();
  // The form fields: label, value, section.
  const fields = body.getByRole('region', { name: 'Form fields' });
  await expect(fields.getByText('Inspection')).toBeVisible();
  await expect(fields.getByText('Inspector')).toBeVisible();
  await expect(fields.getByText('A. Sample')).toBeVisible();

  await page.reload();
  await expect(pageText(page)).toHaveText('Page 2 of 3');

  await page.getByRole('button', { name: 'Last page' }).click();
  const last = page.getByRole('region', { name: 'Page 3' });
  await expect(last.getByRole('region', { name: 'Tags' }).getByText('CW-200-A1')).toBeVisible();
  const title = last.getByRole('region', { name: 'Title block' });
  await expect(title.getByText('SAMPLE-001')).toBeVisible();
  await expect(last.getByText('A picture, not drawn here.')).toBeVisible();

  // The note on page 2 goes back to the table's page.
  await page.getByRole('button', { name: 'Previous page' }).click();
  await page.getByRole('button', { name: 'page 1', exact: true }).click();
  await expect(pageText(page)).toHaveText('Page 1 of 3');
});

test('the .dclg downloads from the PDF', async ({ page }) => {
  await openPdf(page, '&view=doclang');
  const link = page.getByRole('link', { name: /Download \.dclg/ });
  await expect(link).toHaveAttribute('download', DCLG_FILE.filename);
  const [download] = await Promise.all([page.waitForEvent('download'), link.click()]);
  expect(download.suggestedFilename()).toBe(DCLG_FILE.filename);
  const text = readFileSync((await download.path())!, 'utf8');
  expect(text).toContain('<doclang version="0.11"');
});

test('a PDF with no DocLang file has no DocLang button', async ({ page }) => {
  await openPdf(page, '', { none: true });
  await expect(page.getByRole('button', { name: 'Data', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'DocLang', exact: true })).toHaveCount(0);
});

test('a .dclg made from an older version of the PDF says so', async ({ page }) => {
  await openPdf(page, '&view=doclang', { stale: true });
  await expect(page.getByText(/made from an older version of the PDF/)).toBeVisible();
});
