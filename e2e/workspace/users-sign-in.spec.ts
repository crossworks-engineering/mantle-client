import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { LOGINS, signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * Settings > Users: a login's own sign-in. The Company sign-in card (linked
 * or not, when, Remove link with its confirm, the Outside person switch) and
 * Change email, on the in-memory brain (mock-login-sign-in.ts).
 *
 * Screenshots for a review: USERS_SHOTS=/some/dir bun run e2e:workspace users-sign-in
 */
const SHOTS = process.env.USERS_SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  mkdirSync(SHOTS, { recursive: true });
  // A dialog fades in: let it settle so the shot shows it whole.
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: true });
};

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

const openUsers = async (page: Page, selected?: string) => {
  await signIn(page, 'admin');
  await page.goto(`/settings/users${selected ? `?selected=${selected}` : ''}`);
  await expect(page.getByRole('main').getByText(LOGINS.member.name).first()).toBeVisible();
};

test('mode off: no company sign-in part; Change email checks, saves and shows the new email', async ({
  page,
}) => {
  await openUsers(page, LOGINS.member.loginId);
  const main = page.getByRole('main');
  await expect(main.getByText('Company sign-in', { exact: true })).toHaveCount(0);

  await main.getByRole('button', { name: 'Change email' }).click();
  const dialog = page.getByRole('dialog', { name: 'Change email' });
  await expect(dialog).toContainText('sessions, devices and company sign-in link stay');
  await dialog.getByLabel('New email').fill('not an email');
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await expect(dialog).toContainText('Enter a valid email address.');
  // Taken by another login, in another case: the brain's refusal shows.
  await dialog.getByLabel('New email').fill(LOGINS.admin.email.toUpperCase());
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await expect(dialog).toContainText('Another login already uses that email.');
  await shot(page, 'users-change-email-dialog');

  await dialog.getByLabel('New email').fill('  Mo.New@Example.invalid ');
  await dialog.getByRole('button', { name: 'Change email' }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Email changed to mo.new@example.invalid')).toBeVisible();
  await expect(main.getByText('mo.new@example.invalid').first()).toBeVisible();
  expect(api.loginSignIn.writes).toEqual([
    `PATCH email ${LOGINS.member.loginId} mo.new@example.invalid`,
  ]);
});

test('required: a linked login shows its link; Remove link says what it does, then the outside switch', async ({
  page,
}) => {
  api.loginSignIn.mode = 'required';
  api.loginSignIn.links[LOGINS.member.loginId] = {
    linkedAt: '2026-11-20T09:30:00.000Z',
    lastUsedAt: '2026-12-10T07:15:00.000Z',
  };
  await openUsers(page, LOGINS.member.loginId);
  const main = page.getByRole('main');
  await expect(main.getByText('Company sign-in', { exact: true })).toBeVisible();
  await expect(main.getByText('Linked to their Contoso account.')).toBeVisible();
  await expect(main.getByText('Last used')).toBeVisible();
  // A linked login cannot be marked outside: no switch.
  await expect(main.getByRole('switch', { name: 'Outside person' })).toHaveCount(0);
  await shot(page, 'users-sso-linked');

  await main.getByRole('button', { name: 'Remove link' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('ends their sessions on every device');
  await expect(confirm).toContainText('must sign in with their password and link again');
  await shot(page, 'users-sso-remove-confirm');
  await confirm.getByRole('button', { name: 'Remove link' }).click();
  await expect(confirm).toBeHidden();
  await expect(
    main.getByText('Not linked. They sign in with their password once, then must link.'),
  ).toBeVisible();
  expect(api.loginSignIn.writes).toEqual([`DELETE oidc ${LOGINS.member.loginId}`]);

  const outside = main.getByRole('switch', { name: 'Outside person' });
  await outside.click();
  await expect(outside).toBeChecked();
  await expect(main.getByText('Turning it off ends their password sessions.')).toBeVisible();
  expect(api.loginSignIn.writes.at(-1)).toBe(`PATCH oidc ${LOGINS.member.loginId} true`);
  await shot(page, 'users-sso-outside');
});

test('Remove link on a login with no password shows the brain refusal and keeps the link', async ({
  page,
}) => {
  api.loginSignIn.mode = 'optional';
  api.loginSignIn.links[LOGINS.member.loginId] = {
    linkedAt: '2026-11-20T09:30:00.000Z',
    lastUsedAt: null,
  };
  api.loginSignIn.noPassword.add(LOGINS.member.loginId);
  await openUsers(page, LOGINS.member.loginId);
  const main = page.getByRole('main');
  await expect(main.getByText('Not used yet')).toBeVisible();
  await main.getByRole('button', { name: 'Remove link' }).click();
  const confirm = page.getByRole('alertdialog');
  await expect(confirm).toContainText('until they link again');
  await confirm.getByRole('button', { name: 'Remove link' }).click();
  await expect(
    page.getByText('This user has no password. Set one before you remove the link.'),
  ).toBeVisible();
  await expect(main.getByText('Linked to their Contoso account.')).toBeVisible();
  expect(api.loginSignIn.writes).toEqual([]);
});

test('your own original account: not linked, no outside switch', async ({ page }) => {
  api.loginSignIn.mode = 'optional';
  await openUsers(page, LOGINS.admin.loginId);
  const main = page.getByRole('main');
  await expect(
    main.getByText('Not linked. The original account always keeps its password.'),
  ).toBeVisible();
  await expect(main.getByRole('switch', { name: 'Outside person' })).toHaveCount(0);
  await expect(main.getByRole('button', { name: 'Remove link' })).toHaveCount(0);
  await shot(page, 'users-sso-owner');
});
