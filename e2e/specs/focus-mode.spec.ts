import type { APIRequestContext, Page } from '@playwright/test';

import { expect, test } from '../lib/fixtures';
import { ARTIFACTS_DIR } from '../lib/env';
import { openFromTree } from '../lib/tree';

/**
 * Focus mode on the three list screens that have it — Notes, Draw and Pages.
 *
 * Their scaffold half is one row each in `master-detail-screens.spec.ts`. What
 * is here is the half the port could get wrong for free: in focus mode the list
 * column goes to zero width but is **still mounted**. The cheap version is
 * `list={zen ? null : …}`, which looks identical in a screenshot and throws the
 * column away on every toggle.
 *
 * ⚠ `inputValue()` is deliberately NOT the guard here, unlike `apps.spec.ts`.
 * On all three screens the search box is a controlled input whose state lives in
 * the SCREEN component, not inside the list subtree — so React re-renders it
 * with the same text even after a real unmount, and an `inputValue` assertion
 * would pass with `{zen ? null : list}` deliberately put back. `count()` is what
 * actually separates the two, so `count()` is what this file asserts. (Not
 * `toBeVisible()`: a zero-width element is correctly invisible, and that is the
 * distinction these tests exist to draw.)
 */

type Screen = {
  path: string;
  /** The list column's search box — a thing that lives INSIDE the column. */
  search: string;
  /** Create the row the preview needs; hand back its title and a cleanup. */
  fixture: (api: APIRequestContext) => Promise<{ title: string; cleanup: () => Promise<void> }>;
  /** Put the toggle on screen. The default opens the fixture from the item
   *  tree, which opens nothing by itself, and the toggle lives in the
   *  preview's header. */
  reveal?: (page: Page, title: string) => Promise<void>;
};

/** POST a row, hand back its title and a deleter. Every one takes `{ title }`. */
function creates(collection: string): Screen['fixture'] {
  return async (api) => {
    const title = `E2E focus ${Date.now()}`;
    const res = await api.post(`/api/${collection}`, { data: { title } });
    expect(res.status(), `could not create the ${collection} fixture`).toBeLessThan(300);
    const body = (await res.json()) as Record<string, { id: string }>;
    const id = Object.values(body)[0]?.id;
    return {
      title,
      cleanup: async () => {
        if (id) await api.delete(`/api/${collection}/${id}`);
      },
    };
  };
}

const openFixture: NonNullable<Screen['reveal']> = (page, title) =>
  openFromTree(page, title, page.getByRole('button', { name: 'Focus mode' }).first());

const SCREENS: Screen[] = [
  {
    path: '/notes',
    search: 'Find notes and folders by name…',
    fixture: creates('notes'),
    // Notes puts the toggle in the EDITOR header rather than the preview's, so
    // the mode only exists once something is being written.
    reveal: async (page) => {
      await page.getByRole('button', { name: 'New', exact: true }).click();
      await expect(page.getByPlaceholder('Untitled note')).toBeVisible();
    },
  },
  {
    path: '/draw',
    search: 'Find drawings and folders by name…',
    fixture: creates('draws'),
    reveal: openFixture,
  },
  {
    path: '/pages',
    search: 'Find pages and folders by name…',
    fixture: creates('pages'),
    reveal: openFixture,
  },
];

test.describe('focus mode', () => {
  test.skip(({ topology }) => topology === 'same-origin', 'owner UI lives on the client app');

  for (const screen of SCREENS) {
    test(`${screen.path} collapses the list WITHOUT unmounting it`, async ({
      ownerApi,
      ownerPage,
    }) => {
      const { title, cleanup } = await screen.fixture(ownerApi);
      try {
        await ownerPage.setViewportSize({ width: 1600, height: 900 });
        await ownerPage.goto(screen.path);

        const list = ownerPage.locator('[data-testid="list"]');
        await expect(list, 'no list panel — still a hand-written grid?').toBeVisible();
        await screen.reveal?.(ownerPage, title);

        // A handle on something that lives INSIDE the list column, so "is it
        // still there" is a question about the column and not about the screen
        // around it.
        const inList = ownerPage.getByPlaceholder(screen.search);
        expect(await inList.count(), 'no search box to count').toBe(1);

        const widthOf = () => list.evaluate((el) => (el as HTMLElement).offsetWidth);
        const expanded = await widthOf();
        expect(expanded, 'the list should start at its own column width').toBeGreaterThan(200);

        const countHandles = () =>
          ownerPage
            .locator('[data-slot="resizable-panel-group"] [data-slot="resizable-handle"]')
            .count();
        const handlesExpanded = await countHandles();
        expect(handlesExpanded, 'no divider to lose — is this a MasterDetail?').toBeGreaterThan(0);

        await ownerPage.getByRole('button', { name: 'Focus mode' }).first().click();

        // Collapsed...
        await expect.poll(widthOf, 'the list did not collapse').toBeLessThanOrEqual(1);
        // ...but STILL THERE. This is the assertion the whole file exists for:
        // `list={zen ? null : …}` takes this to 0.
        expect(await inList.count(), 'the list was UNMOUNTED, not collapsed').toBe(1);
        const handleCount = await countHandles();
        // And no divider left hanging at the screen edge, dragging a column the
        // user has just asked to be rid of.
        //
        // Asserted as a DELTA, not as zero. A screen without `listFills` or
        // `detailFills` also carries the spacer's handle, which governs the
        // detail's measure and has nothing to do with the list — counting every
        // handle in the group and demanding zero quietly asserts "this screen
        // has no spacer". That held for `/draw` and `/pages` (both `detailFills`)
        // and broke the day `/notes` deliberately moved OFF it to keep a spacer,
        // which is a layout choice the screen is entitled to make. One fewer
        // handle than before the collapse is the thing actually being claimed.
        expect(handleCount, 'the list divider should have gone with the list').toBe(
          handlesExpanded - 1,
        );
        await ownerPage.screenshot({
          path: `${ARTIFACTS_DIR}focus-${screen.path.slice(1)}-collapsed.png`,
        });

        await ownerPage.getByRole('button', { name: 'Exit focus mode' }).first().click();

        // And back, to the SAME width. Polled on the delta rather than on a bare
        // threshold: leaving focus gives the shell its chrome back, so the panel
        // group narrows a frame or two after the list reappears and a width
        // sampled in between is legitimately wider.
        await expect
          .poll(async () => Math.abs((await widthOf()) - expanded), {
            message: 'the list did not come back to the width it left at',
          })
          .toBeLessThan(3);
        expect(await inList.count()).toBe(1);

        // A collapse must not be PERSISTED. `onlySaveAfterUserInteractions` is
        // what stops it; without it the list would be gone after a reload with
        // no handle left to drag it back.
        await ownerPage.reload();
        await expect(list).toBeVisible();
        await expect.poll(widthOf, 'a collapsed width was saved and reloaded').toBeGreaterThan(200);
      } finally {
        await cleanup();
      }
    });
  }
});
