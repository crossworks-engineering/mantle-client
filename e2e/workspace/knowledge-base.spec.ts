import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * The knowledge base view of Pages (lib/kb.ts): Pages opens on it when a
 * workspace has one, Folders brings the folders back and stays, a section
 * leads to its items, a search shows its hits and goes away with its words,
 * and a Moderator's layout goes to the memory core whole. A login with no
 * knowledge base sees Pages as it was. GET and PUT /api/kb answer here, not
 * in the shared mock.
 */

const WS = '7b1f8a52-0f0e-4c57-9d3e-3f1f0c7a5e01';
const page1 = { id: 'aa000000-0000-4000-8000-000000000001', title: 'Enter a vessel' };
const page2 = { id: 'aa000000-0000-4000-8000-000000000002', title: 'Lock and tag' };
const item = (p: { id: string; title: string }) => ({
  ...p,
  kind: 'page',
  icon: null,
  mime: null,
  size: null,
  updatedAt: '2026-12-01T08:00:00Z',
  summary: null,
  section: 's1',
});
const head = {
  id: 's1',
  title: 'Get the permit',
  description: 'Which permit you need.',
  icon: 'shield',
  step: true,
};
const workspace = { id: WS, name: 'Operations' };
const settings = {
  on: true,
  title: 'Operations handbook',
  intro: '',
  start: [page1.id],
  sections: [{ ...head, hidden: false, folder: null, items: [page1.id, page2.id] }],
};

/** A memory core with one knowledge base; returns the changes it was sent. */
async function serveKb(page: Page): Promise<Record<string, unknown>[]> {
  const changes: Record<string, unknown>[] = [];
  await page.route('**/api/kb**', async (route) => {
    const req = route.request();
    if (req.method() === 'PUT') changes.push(req.postDataJSON());
    const q = new URL(req.url()).searchParams;
    const home = {
      workspace,
      on: true,
      title: settings.title,
      intro: '',
      moderator: true,
      start: [item(page1)],
      sections: [{ ...head, count: 2, kinds: ['page'], top: [item(page1), item(page2)] }],
      changed: [item(page2)],
      settings,
      refs: Object.fromEntries([page1, page2].map((p) => [p.id, { kind: 'page', title: p.title }])),
    };
    await route.fulfill({
      json: q.get('section')
        ? {
            workspace,
            section: head,
            count: 2,
            groups: [{ name: null, items: [item(page1), item(page2)] }],
          }
        : q.get('q')
          ? { workspace, hits: [item(page2)] }
          : q.get('workspace') || req.method() === 'PUT'
            ? home
            : { workspaces: [{ ...workspace, title: settings.title, on: true, moderator: true }] },
    });
  });
  return changes;
}

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
});
test.afterEach(async () => {
  await api.close();
});

test('Pages opens on the knowledge base, and Folders stays on the folders', async ({ page }) => {
  await serveKb(page);
  await signIn(page, 'member');
  await page.goto('/pages');
  await expect(page.getByRole('heading', { level: 1, name: 'Operations handbook' })).toBeVisible();
  await expect(page).toHaveURL(`/pages?kb=${WS}`);

  await page.getByRole('radio', { name: 'Folders' }).click();
  await expect(page.getByText('All pages')).toBeVisible();
  await expect(page).toHaveURL('/pages?view=folders');
  await page.getByRole('radio', { name: 'Knowledge base' }).click();
  await expect(page.getByRole('heading', { name: 'Follow the work' })).toBeVisible();
});

test('a section leads to its items, and a search comes and goes', async ({ page }) => {
  await serveKb(page);
  await signIn(page, 'member');
  await page.goto(`/pages?kb=${WS}`);
  await page.getByRole('link', { name: /Get the permit/ }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'Get the permit' })).toBeVisible();
  await page.getByRole('link', { name: page1.title }).click();
  await expect(page).toHaveURL(new RegExp(`section=s1&page=${page1.id}`));
  const next = page.getByRole('navigation', { name: 'Previous and next' }).getByRole('link');
  await expect(next).toContainText(page2.title);

  const breadcrumb = page.getByRole('navigation', { name: 'Breadcrumb' });
  await breadcrumb.getByRole('link', { name: 'Operations handbook' }).click();
  await expect(page.getByRole('heading', { name: 'Follow the work' })).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Search this knowledge base' });
  await search.fill('lock');
  await expect(page.getByRole('region', { name: 'Search results' })).toContainText(page2.title);
  await search.fill('');
  await expect(page.getByRole('heading', { name: 'Follow the work' })).toBeVisible();
  await expect(page).toHaveURL(`/pages?kb=${WS}`);
});

test('the reader sets the width: centred, left with a handle, or full', async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 900 });
  await serveKb(page);
  await signIn(page, 'member');
  await page.goto(`/pages?kb=${WS}`);
  await page.getByRole('link', { name: /Get the permit/ }).click();
  const list = page.getByRole('region', { name: head.title });
  const box = async () => (await list.boundingBox())!;
  const handle = page.getByRole('separator', { name: 'Page width' });
  const unlock = page.getByRole('button', { name: 'Unlock page width' });
  const choice = (name: string) =>
    page.getByRole('radiogroup', { name: 'Width' }).getByRole('radio', { name });
  await expect(choice('Centred')).toBeChecked();
  await expect(handle).toHaveCount(0);

  // Left: a handle, and a drag to the edge locks, which is full width.
  await choice('Left').click();
  await expect(handle).toBeVisible();
  const left = await box();
  const grip = (await handle.boundingBox())!;
  await page.mouse.move(grip.x + 5, 400);
  await page.mouse.down();
  await page.mouse.move(grip.x - 195, 400, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => Math.round(left.width - (await box()).width)).toBe(200);
  expect((await box()).x).toBe(left.x);
  await page.mouse.move(grip.x - 195, 400);
  await page.mouse.down();
  await page.mouse.move(1919, 400, { steps: 4 });
  await page.mouse.up();
  await expect(choice('Full width')).toBeChecked();
  await expect(handle).toHaveCount(0);
  expect((await box()).width).toBeGreaterThan(left.width);

  // The choice stays, and the lock on the edge gives the handle back.
  await page.reload();
  await expect(choice('Full width')).toBeChecked();
  await unlock.click();
  await expect(choice('Left')).toBeChecked();
  await expect(handle).toBeVisible();
  await choice('Centred').click();
  await expect(handle).toHaveCount(0);
});

test('a Moderator changes the layout, and it is saved whole', async ({ page }) => {
  const changes = await serveKb(page);
  await signIn(page, 'member');
  await page.goto(`/pages?kb=${WS}`);
  await page.getByRole('button', { name: 'Edit layout' }).click();
  await page.getByRole('button', { name: 'Move Lock and tag up' }).click();
  await page.getByLabel('Section title').fill('Permits');
  await page.getByRole('button', { name: 'Save layout' }).click();
  await expect(page.getByRole('heading', { name: 'Follow the work' })).toBeVisible();
  expect(changes).toEqual([
    {
      workspace: WS,
      ...settings,
      sections: [{ ...settings.sections[0], title: 'Permits', items: [page2.id, page1.id] }],
    },
  ]);
});

test('with no knowledge base, Pages is as it was', async ({ page }) => {
  await signIn(page, 'member');
  await page.goto('/pages?view=folders');
  await expect(page.getByText('All pages')).toBeVisible();
  await expect(page.getByRole('radio', { name: 'Knowledge base' })).toHaveCount(0);
  await page.goto('/pages');
  await expect(page.getByText('All pages')).toBeVisible();
  await expect(page).toHaveURL('/pages');
  // An older memory core answers 404: asked once for each load, not again and again.
  expect(api.asked('member').filter((r) => r === 'GET /api/kb')).toHaveLength(2);
});
