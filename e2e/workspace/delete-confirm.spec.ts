import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * A stored PDF password and the network (Tailscale) key were deleted on one
 * click. Neither can be read back, so each delete now asks first: the call
 * goes out only after the person confirms in the dialog.
 */

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

const shot = async (page: Page, name: string) =>
  test.info().attach(name, { body: await page.screenshot(), contentType: 'image/png' });

test('a PDF password is deleted only after the confirm', async ({ page }) => {
  let rows = [{ id: 'pw1', label: 'Vendor manuals', lastUsedAt: null, createdAt: '2026-11-01' }];
  const deletes: string[] = [];
  await page.route('**/api/pdf-passwords**', (route) => {
    const req = route.request();
    if (req.method() === 'DELETE') {
      deletes.push(new URL(req.url()).pathname);
      rows = [];
      return route.fulfill({ status: 200, json: { ok: true } });
    }
    return route.fulfill({ status: 200, json: { passwords: rows } });
  });
  await signIn(page, 'admin');
  await page.goto('/settings/pdf-passwords');

  const main = page.getByRole('main');
  await expect(main.getByText('Vendor manuals')).toBeVisible();
  await main.getByRole('button', { name: 'Delete Vendor manuals' }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Delete “Vendor manuals”?');
  await shot(page, 'pdf-password-confirm');
  expect(deletes).toEqual([]);

  // Cancel keeps the password.
  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByText('Vendor manuals')).toBeVisible();
  expect(deletes).toEqual([]);

  // Confirm sends the one delete, and says so.
  await main.getByRole('button', { name: 'Delete Vendor manuals' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
  await expect(page.getByText('Password deleted')).toBeVisible();
  await expect(main.getByText('Vendor manuals')).toHaveCount(0);
  expect(deletes).toEqual(['/api/pdf-passwords/pw1']);
});

test('the network key is removed only after the confirm', async ({ page }) => {
  const calls: string[] = [];
  await page.route('**/api/network**', (route) => {
    const req = route.request();
    const path = new URL(req.url()).pathname;
    if (path === '/api/network/key' && req.method() === 'DELETE') {
      calls.push('DELETE');
      return route.fulfill({ status: 200, json: { ok: true, message: 'Key removed' } });
    }
    return route.fulfill({
      status: 200,
      json: {
        status: { available: false, reason: 'no sidecar' },
        config: { hostname: 'mantle', masked: 'tskey-****', lastActivatedAt: null },
      },
    });
  });
  await signIn(page, 'admin');
  await page.goto('/settings/network');

  const main = page.getByRole('main');
  await main.getByRole('button', { name: 'Remove', exact: true }).click();
  const dialog = page.getByRole('alertdialog');
  await expect(dialog).toContainText('Remove the network key?');
  await shot(page, 'network-key-confirm');
  expect(calls).toEqual([]);

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await expect(dialog).toHaveCount(0);
  expect(calls).toEqual([]);

  await main.getByRole('button', { name: 'Remove', exact: true }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await expect(page.getByText('Key removed')).toBeVisible();
  expect(calls).toEqual(['DELETE']);
});
