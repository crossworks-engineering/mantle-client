import { expect, test, type Page } from '@playwright/test';
import { LOGINS, signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';
import { newMockFleet } from './mock-fleet';
import { newMockSwitchboard } from './mock-switchboard';

/**
 * The Switchboard (brain docs/switchboard.md): a chat with a person on
 * another box of the company from New chat to a line that did not go, the
 * company switch on the Control Center's Overview, and a box's own opt-out
 * in Settings, Services. In-memory brain (mock-chats.ts, mock-switchboard.ts).
 */

const SHOTS = process.env.SWITCHBOARD_SHOTS;
const BOB = {
  id: 'b0000000-0000-4000-8000-000000000001/b0000000-0000-4000-8000-000000000002',
  name: 'Bob Stone',
  site: 'Plant two',
  email: 'bob@plant.example',
};
const CHAT = BOB.id.split('/')[1]!;

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  api.chats.on = true;
  api.switchboard = newMockSwitchboard();
});
test.afterEach(async () => {
  await api.close();
});

const main = (page: Page) => page.getByRole('main');
const shot = async (page: Page, name: string) => {
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/${name}.png` });
};

test('a person on another box is found by name, box or whole email, and written to', async ({
  page,
}) => {
  api.chats.far.push(BOB);
  await signIn(page, 'admin');
  await page.goto('/chats');
  await main(page).getByRole('button', { name: 'New chat' }).first().click();
  const pane = main(page).getByTestId('new-chat');
  const others = pane.getByRole('region', { name: 'People on other boxes' });
  await expect(others.getByRole('button')).toContainText(['Bob Stone']);
  await expect(others).toContainText('Plant two');
  const search = pane.getByRole('searchbox');
  await search.fill('plant tw');
  await expect(others.getByRole('button')).toHaveCount(1);
  await search.fill('bob@plant');
  await expect(others).toHaveCount(0);
  await search.fill(BOB.email);
  await expect(others.getByRole('button')).toHaveCount(1);
  await others.getByRole('button').click();
  await shot(page, 'switchboard-new-chat');
  await pane.getByRole('combobox', { name: 'Message' }).fill('Hello from here');
  await pane.getByRole('combobox', { name: 'Message' }).press('Enter');

  const room = main(page).getByTestId('chat-room');
  await expect(room).toContainText('On Plant two');
  await expect.poll(() => api.chats.sent).toEqual([{ chat: CHAT, body: 'Hello from here' }]);
});

test('my line says how far it got, and a chat with another box offers no reaction', async ({
  page,
}) => {
  api.chats.addChat(CHAT, BOB.name);
  Object.assign(api.chats.rows[0]!, {
    far: BOB,
    participants: [
      { kind: 'remote', id: BOB.id, name: BOB.name, site: BOB.site, admin: false, leftAt: null },
    ],
  });
  const mine = { authorId: LOGINS.admin.loginId, authorName: LOGINS.admin.name };
  api.chats.addLine(CHAT, {
    authorKind: 'remote',
    authorId: null,
    authorName: BOB.name,
    body: 'Can you send the drawing?',
  });
  api.chats.addLine(CHAT, { ...mine, body: 'Here it is', delivery: 'delivered' });
  api.chats.addLine(CHAT, { ...mine, body: 'And the list', delivery: 'sent' });
  api.chats.addLine(CHAT, {
    ...mine,
    body: 'One more',
    delivery: 'failed',
    deliveryError: 'The other box left the Switchboard.',
  });
  await signIn(page, 'admin');
  await page.goto(`/chats/${CHAT}`);
  const room = main(page).getByTestId('chat-room');
  await expect(room.getByRole('img', { name: 'Delivered' })).toBeVisible();
  await expect(room.getByRole('img', { name: 'Sent', exact: true })).toBeVisible();
  await expect(room.getByTestId('chat-undelivered')).toHaveText(
    'Not delivered. The other box left the Switchboard.',
  );
  await expect(main(page).getByTestId('chat-row')).toContainText('Bob Stone · Plant two');
  await room.getByText('Can you send the drawing?').hover();
  await expect(room.getByRole('button', { name: 'Reply' }).first()).toBeVisible();
  await expect(room.getByRole('button', { name: 'React' })).toHaveCount(0);
  await shot(page, 'switchboard-chat');
});

test('the Control Center turns the company switch, and shows how each box stands', async ({
  page,
}) => {
  api.fleet = newMockFleet();
  await signIn(page, 'admin');
  await page.goto('/admin/fleet');
  await main(page)
    .getByRole('button', { name: /Switchboard/ })
    .click();
  const toggle = main(page).getByRole('switch', { name: 'Chats between boxes' });
  await expect(toggle).not.toBeChecked();
  await toggle.click();
  await expect(toggle).toBeChecked();
  const boxes = main(page)
    .getByRole('list', { name: 'Boxes on the Switchboard' })
    .getByRole('listitem');
  await expect(boxes.filter({ hasText: 'Plant one' })).toContainText('Connected');
  await expect(boxes.filter({ hasText: 'Plant two' })).toContainText('2 waiting');
  await expect(boxes.filter({ hasText: 'Plant three' })).toContainText('Not on');
  await shot(page, 'switchboard-fleet');
});

test('an Admin keeps the box out in Settings, and nothing shows without the edition switch', async ({
  page,
}) => {
  api.switchboard!.on = true;
  await signIn(page, 'admin');
  await page.goto('/settings/services');
  const toggle = main(page).getByRole('switch', { name: 'Chats with other boxes' });
  await expect(toggle).toBeChecked();
  await expect(main(page)).toContainText('4 people on 1 other box');
  await shot(page, 'switchboard-settings');
  await toggle.click();
  await expect(toggle).not.toBeChecked();
  await expect(main(page)).toContainText('Nobody here is listed on another box');
  expect(api.switchboard!.closed).toBe(true);

  api.switchboard = null;
  await page.reload();
  await expect(main(page).getByText('Services', { exact: true }).first()).toBeVisible();
  await expect(toggle).toHaveCount(0);
});
