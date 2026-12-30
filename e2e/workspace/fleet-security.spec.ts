import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';
import { newMockFleet } from './mock-fleet';
import { goodHost, withSecurity } from './mock-fleet-security';

/**
 * Control Center > Security (docs/control-center.md in the mantle repo): how
 * the machine of each box is protected, what needs a look first, and "not
 * known" where a box could not tell. In-memory brain (mock-fleet.ts,
 * mock-fleet-security.ts). CC_SECURITY_SHOTS=<dir> also saves screenshots.
 */
const SHOTS = process.env.CC_SECURITY_SHOTS;

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  api.fleet = withSecurity(newMockFleet());
  api.status.host = goodHost();
});
test.afterEach(async () => {
  await api.close();
});

const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};
async function open(page: Page, query = '') {
  await signIn(page, 'admin');
  await page.goto(`/admin/fleet/security${query}`);
  return page.getByRole('main');
}
const boxes = (page: Page) =>
  page.getByRole('main').getByRole('list', { name: 'Boxes' }).getByRole('listitem');
const line = (page: Page, group: string, label: string) =>
  page
    .getByRole('main')
    .getByRole('list', { name: group })
    .getByRole('listitem')
    .filter({ has: page.getByText(label, { exact: true }) });

test('every box side by side, what must be fixed first', async ({ page }) => {
  const main = await open(page);
  await expect(boxes(page)).toHaveCount(7);
  await expect(boxes(page).first()).toContainText('Old office server');
  await expect(boxes(page).first()).toContainText('4 to fix');
  await expect(boxes(page).filter({ hasText: 'This box' })).toContainText('Ubuntu 24.04.5 LTS');
  await expect(boxes(page).filter({ hasText: 'Training' })).toContainText('No check yet');
  await expect(boxes(page).filter({ hasText: 'Test lab' })).toContainText('Old check');

  const table = main.getByRole('table', { name: 'Security of every box' });
  const south = table.getByRole('row').filter({ hasText: 'South plant' });
  await expect(south).toContainText('Keys only');
  await expect(south).toContainText('2 waiting');
  await expect(
    main.getByRole('list', { name: 'Needs a look' }).getByRole('listitem').first(),
  ).toContainText('Old office server');
  await shot(page, 'all');

  await table.getByRole('button', { name: 'Old office server' }).click();
  await expect(line(page, 'Ways in', 'Firewall')).toContainText('Off');
  await expect(line(page, 'Ways in', 'SSH')).toContainText('Takes passwords');
  await expect(line(page, 'Ways in', 'Open ports')).toContainText('5432');
  await expect(line(page, 'Machine', 'System')).toContainText('Debian 11.11');
  await expect(line(page, 'Machine', 'Disk')).toContainText('Not known');
  await shot(page, 'weak');
});

test('one box: the link opens it, and Secwall opens the same box', async ({ page }) => {
  const main = await open(page, '?box=self');
  await expect(main.getByRole('heading', { name: 'This box' })).toBeVisible();
  await expect(line(page, 'Ways in', 'Password guard')).toContainText('3 addresses banned now');
  await expect(line(page, 'Machine', 'System')).toContainText('Ubuntu 24.04.5 LTS');
  await shot(page, 'box');
  await main.getByRole('link', { name: 'Secwall' }).click();
  await expect(page).toHaveURL(/\/admin\/fleet\/secwall\?box=self$/);
});

test('a box with no check says why, never that it is fine', async ({ page }) => {
  const main = await open(page);
  await boxes(page).filter({ hasText: 'Training' }).getByRole('button').first().click();
  await expect(main.getByText(/The box sends none\. Update it/)).toBeVisible();
  await expect(main.getByRole('list', { name: 'Ways in' })).toHaveCount(0);
  await boxes(page).filter({ hasText: 'New site' }).getByRole('button').first().click();
  await expect(main.getByText(/The box sends none/)).toHaveCount(0);
  await expect(main.getByRole('status')).toHaveCount(0);
});

test('a phone shows the list, then the box', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page);
  await boxes(page).filter({ hasText: 'South plant' }).getByRole('button').first().click();
  await expect(line(page, 'Machine', 'Restart')).toContainText('Needed');
  await shot(page, 'phone');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
