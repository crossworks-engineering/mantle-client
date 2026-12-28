import { expect, test, type Page } from '@playwright/test';
import { signIn, startMockWorkspaceApi, type MockWorkspaceApi } from './mock-workspace-api';

/**
 * An open Files screen while the brain reads many files: the live stream
 * names each one, and the screen loads its lists again at a steady pace
 * (lib/refresh-pace.ts), not once for each file. One change alone still
 * shows at once.
 */

let api: MockWorkspaceApi;
test.beforeEach(async ({ baseURL }) => {
  api = await startMockWorkspaceApi(new URL(baseURL!).origin);
  api.fileFolders = true;
});
test.afterEach(async () => {
  await api.close();
});

type Live = Window & { fileRead: (id: string) => void; liveOpen: boolean };

/** The brain's live stream, open and fed by `fileRead` (a mocked route
 *  cannot send a body in parts). */
async function liveStream(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const w = window as unknown as Live;
    const real = window.fetch.bind(window);
    window.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input), location.href);
      if (url.pathname !== '/api/realtime') return real(input, init);
      const text = new TextEncoder();
      const body = new ReadableStream<Uint8Array>({
        start(c) {
          c.enqueue(text.encode(':\n\n'));
          w.fileRead = (id) =>
            c.enqueue(text.encode(`data: ${JSON.stringify({ type: 'file', id })}\n\n`));
          w.liveOpen = true;
        },
      });
      return Promise.resolve(
        new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }),
      );
    };
  });
}

const fileRead = (page: Page, n: number) =>
  page.evaluate(
    (i) =>
      (window as unknown as Live).fileRead(
        `66666666-6666-4666-8666-${String(i).padStart(12, '0')}`,
      ),
    n,
  );

test('an open Files screen loads its lists at a steady pace while many files are read', async ({
  page,
}) => {
  await liveStream(page);
  const asks = { list: 0, tree: 0 };
  page.on('request', (r) => {
    const { pathname } = new URL(r.url());
    if (pathname === '/api/files/files') asks.list += 1;
    if (pathname === '/api/tree/files') asks.tree += 1;
  });
  await signIn(page, 'admin');
  await page.goto('/files?path=files');
  await page.waitForFunction(() => (window as unknown as Live).liveOpen);
  // The first loads are in when both lists asked and nothing more follows.
  await expect.poll(() => Math.min(asks.list, asks.tree)).toBeGreaterThan(0);
  await page.waitForTimeout(1_500);

  // One file: the list and the tree ask again at once.
  Object.assign(asks, { list: 0, tree: 0 });
  await fileRead(page, 0);
  await expect.poll(() => asks.list, { timeout: 3_000 }).toBe(1);
  await expect.poll(() => asks.tree, { timeout: 3_000 }).toBeGreaterThan(0);
  const perRefresh = asks.tree;

  // Forty files in twenty seconds: a few refreshes, not forty.
  Object.assign(asks, { list: 0, tree: 0 });
  for (let i = 1; i <= 40; i++) {
    await fileRead(page, i);
    await page.waitForTimeout(500);
  }
  expect(asks.list).toBeGreaterThan(0);
  expect(asks.list).toBeLessThanOrEqual(5);
  expect(asks.tree).toBeLessThanOrEqual(5 * perRefresh);
});
