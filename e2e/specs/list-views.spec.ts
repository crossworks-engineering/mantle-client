import { expect, test } from '../lib/fixtures';

/**
 * The Folders / List switch (tree-or-list.tsx): events, formulas, contacts
 * and Recall show their item tree, and List shows the paged list with its
 * own search and filters. Files has Recent and Not read beside Needs
 * attention. All of it against a real brain, so a list route the brain no
 * longer serves fails here.
 */

test.describe('list views', () => {
  test.skip(({ topology }) => topology === 'same-origin', 'owner UI lives on the client app');

  test('events: List shows the search and the window filter, Folders the tree', async ({
    ownerPage,
  }) => {
    await ownerPage.goto('/events');
    const list = ownerPage.locator('[data-testid="list"]');
    await expect(list.getByPlaceholder('Find events and folders by name…')).toBeVisible();
    await expect(list.getByRole('combobox', { name: 'Filter events' })).toHaveCount(0);

    await list.getByRole('radio', { name: 'List view' }).click();
    await expect(ownerPage).toHaveURL(/[?&]list=1/);
    await expect(list.getByPlaceholder('Search events…')).toBeVisible();
    await expect(list.getByRole('combobox', { name: 'Filter events' })).toBeVisible();

    await list.getByRole('radio', { name: 'Folder view' }).click();
    await expect(list.getByPlaceholder('Find events and folders by name…')).toBeVisible();
  });

  test('formulas: List shows the search and the standard filter', async ({ ownerPage }) => {
    await ownerPage.goto('/formulas?list=1');
    const list = ownerPage.locator('[data-testid="list"]');
    await expect(list.getByPlaceholder('Search formulas…')).toBeVisible();
    await expect(list.getByText('Any standard')).toBeVisible();
  });

  test('contacts: List shows the search', async ({ ownerPage }) => {
    await ownerPage.goto('/contacts?list=1');
    const list = ownerPage.locator('[data-testid="list"]');
    await expect(list.getByPlaceholder('Search contacts…')).toBeVisible();
  });

  test('recall: List shows the map catalog and its search', async ({ ownerApi, ownerPage }) => {
    const title = `E2E list map ${Date.now()}`;
    const res = await ownerApi.post('/api/recall/maps', {
      data: { title, enterWhen: 'an e2e run checks the list view' },
    });
    expect(res.ok(), `POST /api/recall/maps ${res.status()}`).toBeTruthy();
    const { mapId } = (await res.json()) as { mapId: string };
    try {
      await ownerPage.goto('/recall?list=1');
      const list = ownerPage.locator('[data-testid="list"]');
      await expect(list.getByPlaceholder('Search maps…')).toBeVisible();
      await list.getByPlaceholder('Search maps…').fill(title);
      await expect(list.getByText(title)).toBeVisible();
    } finally {
      await ownerApi.delete(`/api/recall/maps/${mapId}`);
    }
  });

  test('files: Recent and Not read open beside Needs attention', async ({ ownerPage }) => {
    await ownerPage.goto('/files');
    const list = ownerPage.locator('[data-testid="list"]');
    await list.getByRole('button', { name: 'Recent', exact: true }).click();
    await expect(ownerPage.getByRole('heading', { name: 'Recent files' })).toBeVisible();
    await list.getByRole('button', { name: 'Not read', exact: true }).click();
    await expect(ownerPage.getByRole('heading', { name: 'Not read' })).toBeVisible();
  });
});
