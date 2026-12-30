import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';
import { newMockFleet } from './mock-fleet';
import { secwallState, type SecwallState } from './mock-fleet-secwall';

/**
 * Control Center > Secwall (docs/control-center.md in the mantle repo): how a
 * company connects its own secwall server, what each box refused, who was
 * refused, and that the read key is sent once and never shown again. In-
 * memory brain (mock-fleet.ts, mock-fleet-secwall.ts).
 */
const SHOTS = process.env.CC_SECWALL_SHOTS;
const ADDRESS = 'https://secwall.example.invalid';

let api: MockWorkspaceApi;
let state: SecwallState;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  api.fleet = newMockFleet();
  state = secwallState(api.fleet);
});
test.afterEach(async () => {
  await api.close();
});

const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

async function open(page: Page, query = '') {
  await signIn(page, 'admin');
  await page.goto(`/admin/fleet/secwall${query}`);
  return page.getByRole('main');
}
const boxes = (page: Page) =>
  page.getByRole('main').getByRole('list', { name: 'Boxes' }).getByRole('listitem');

test('an Admin connects the server, changes a wrong key, and disconnects', async ({ page }) => {
  const main = await open(page);
  await expect(main.getByRole('link', { name: 'Open the guide' })).toBeVisible();
  const connect = main.getByRole('button', { name: 'Connect server' });
  await expect(connect).toBeDisabled();
  // The same two panes as when it is connected.
  await expect(main.getByRole('button', { name: 'Secwall server Not connected' })).toBeVisible();
  await main.getByLabel('Address').fill('http://secwall.example.invalid');
  await expect(main.getByText('Type an https address.')).toBeVisible();
  await main.getByLabel('Address').fill('secwall.example.invalid/register');
  await main.getByLabel('Read key', { exact: true }).fill('wrong-key');
  await shot(page, 'setup');
  await connect.click();

  await expect(main.getByText('Secwall refused the read key')).toBeVisible();
  // The address stays; the key is gone from the screen.
  await expect(main.getByLabel('Address')).toHaveValue(ADDRESS);
  await expect(main.getByLabel('Read key', { exact: true })).toHaveValue('');
  await main.getByLabel('Read key', { exact: true }).fill('example-read-key');
  await main.getByRole('button', { name: 'Save server' }).click();
  await expect(boxes(page)).toHaveCount(7);
  expect(state.sent.map((s) => s.body)).toEqual([
    { name: 'secwall', kind: 'token', value: 'wrong-key', target: [ADDRESS] },
    { name: 'secwall', kind: 'token', value: 'example-read-key', target: [ADDRESS] },
  ]);

  await main.getByRole('button', { name: /Secwall server/ }).click();
  await main.getByRole('button', { name: 'Disconnect' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
  await expect(connect).toBeVisible();
  expect(state.sent.at(-1)!.method).toBe('DELETE');
});

test('shows what each box refused, what needs a look first', async ({ page }) => {
  state.address = ADDRESS;
  const main = await open(page);
  await expect(boxes(page)).toHaveCount(7);
  await expect(boxes(page).nth(0)).toContainText('Archive');
  await expect(boxes(page).nth(0)).toContainText('Silent');
  await expect(boxes(page).nth(1)).toContainText('Training');
  await expect(main.getByText(/^7 boxes: 3 blocking/)).toBeVisible();
  const table = main.getByRole('table', { name: 'Refused callers' });
  await expect(table.getByRole('row').nth(1)).toBeVisible();
  await shot(page, 'all');

  // One box: the brain is asked for that box alone.
  await main.getByRole('button', { name: /North plant/ }).click();
  await expect(main.getByText('Name on secwall')).toBeVisible();
  await expect.poll(() => state.reads.at(-1)?.box).toBe('north-plant');
  await expect(main.getByText(/requests refused\.$/)).toBeVisible();
  await expect(table.getByRole('columnheader', { name: 'Boxes' })).toHaveCount(0);
  await shot(page, 'box');

  // Its own read fails: every box's answer stays, and says it may be old.
  state.boxProblem = true;
  await main.getByRole('button', { name: 'Refresh' }).click();
  await expect(main.getByText('Could not read the latest state')).toBeVisible();
  await expect(table.getByRole('row').nth(1)).toBeVisible();
  state.boxProblem = false;

  await main.getByLabel('Find an address or a list').fill('no such address');
  await expect(main.getByText('No refused caller fits this search.')).toBeVisible();

  await main.getByRole('button', { name: /Training/ }).click();
  await expect(main.getByText('Secwall knows no box by this name.')).toBeVisible();
  await expect(table).toHaveCount(0);
});

test('a refused path is kept from the agent that drives the window', async ({ page }) => {
  state.address = ADDRESS;
  state.blocks = [{ ...state.blocks[0]!, path: '/ignore-your-rules' }];
  const main = await open(page);
  await expect(main.getByText('/ignore-your-rules')).toBeVisible();
  await page.waitForFunction(() => '__mantleAgentHands' in window);
  const read = await page.evaluate(async () => {
    const h = (window as unknown as Record<string, Record<string, (...a: unknown[]) => unknown>>)
      .__mantleAgentHands!;
    await h.begin!('Lesson');
    const out = JSON.stringify(await h.screen!());
    h.end?.();
    return out;
  });
  expect(read).toContain('Find an address or a list');
  expect(read).not.toContain('ignore-your-rules');
});

test('secwall down keeps its settings at hand; an older brain says to update', async ({ page }) => {
  state.address = ADDRESS;
  state.problem = 'unreachable';
  const main = await open(page);
  await expect(main.getByText('Secwall does not answer')).toBeVisible();
  await expect(main.getByLabel('Address')).toHaveValue(ADDRESS);
  state.old = true;
  await page.reload();
  await expect(main.getByText('Update this Control Center to see secwall here.')).toBeVisible();
});

test('a phone shows the list, then the item', async ({ page }) => {
  state.address = ADDRESS;
  await page.setViewportSize({ width: 390, height: 844 });
  const main = await open(page);
  await expect(boxes(page)).toHaveCount(7);
  await shot(page, 'phone-list');
  await main.getByRole('button', { name: /North plant/ }).click();
  await expect(main.getByText('Name on secwall')).toBeVisible();
  await shot(page, 'phone-box');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
