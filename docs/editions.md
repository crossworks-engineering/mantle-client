# Editions

An edition is a private layer on base. It is built from one base tag, and it
only adds files. Base stays the same with or without an edition: a build with
no edition is plain MantleOS, exactly as before.

## An edition feature's screen lives here

The client half of an edition feature (its screen, its menu item and its
client tests) is in this repo, hidden by the feature's switch (owner,
2026-12-15; mantle docs/editions.md, "Edition switches"). So one client
serves every box, the desktop app (which builds the client in) shows the
screen on an edition box, and an edition box runs the public client image.
The server half (routes, tools) stays in the edition.

The brain sends its switches in `GET /api/shell` `features.edition`. The
one list here is `EDITION_FEATURE_HREFS` in `client/web/lib/edition-features.ts`:
each screen and its switch key. The sidebar and the search palette show an
edition screen only when the brain says `true` for its key; a base box, or
a brain before the field, sends none, so nothing shows. The screen itself
says so when its switch is off. Its path gets its row in `PATH_AREAS`
(`client/web/lib/workspaces.ts`) as any base screen does.

The workspaces' Bulletin is the first: `/bulletin`, switch `atlas`. The same
switch adds a Bulletin tab to a shared workspace (`/shared/[id]`), and
`features.sharedName` names the menu's Shared group.

## The one stub

An edition may replace one base file in this repo:
`packages/web-ui/src/edition.ts` (exported as `@mantle/web-ui/edition`). The
list of such stubs is `scripts/edition-stubs.txt`. Every other file an
edition brings must be new to the tree.

The stub holds five things, and five hooks read them:

- **Product name.** `FALLBACK_NAME` in `client/web/lib/brand.ts`: the name
  shown where a box has no site name of its own. MantleOS in base.
- **Marks.** The icon, the one-line wordmark and the stacked logo, as paths
  under `client/web/public/`. The rail marks
  (`components/layout/rail/mantle-mark.tsx`) and the update notice read them.
  An edition adds its own files there and points the stub at them.
  A box's settings pack may bring its own product marks (mantle
  docs/editions.md, "The settings pack"): they come on the public appearance
  as `productMarks` and win over these at every place
  (`components/layout/rail/product-img.tsx`), the tab icon included
  (`lib/boot/boot-apply.ts`).
- **Menu groups.** Each edition group is placed right after the group its
  `after` names (`NAV_GROUPS` in `packages/web-ui/src/layout/nav-items.ts`).
  Base groups keep their order. A group whose label the list already has is
  skipped: an edition adds groups, it never replaces one. None in base.
- **Menu items.** Each edition item is placed in the base group its `group`
  names, right after the href its `after` names (an empty `after`: first; an
  href the group lacks: last). The edition's items are added to the
  client's whole menu: its own added items (`ADDED_NAV_ITEMS`) and groups
  (`ADDED_NAV_GROUPS`) are in by then. An item whose href the menu already
  has is skipped, in any group: an edition adds items, it never replaces or
  moves one. `group` names a base group; an item for a group the menu lacks
  is left out. An edition's own group (`navGroups`) brings its items itself.
  None in base.

**Who sees an edition's menu group or item.** An edition group or item has
no gate of its own. Its screens fall under the settings area by default. An
href no row of `PATH_AREAS` (`client/web/lib/workspaces.ts`) covers counts as
settings. So only logins with the settings area see it: a group under the
Settings tab, an item in the group it joins (an item in Workspace shows
under the Work tab, to those logins only).

- **Open paths.** The stub's `openPaths` names the edition screens every
  login may open (for example `['/reports']`). `areaForPath` reads them
  after the base rows and before its settings fallback, so a path a base
  row holds keeps that row's area. None in base. A stub written before the
  field has none (`EDITION_OPEN_PATHS` in `edition-added.ts` reads it).

A group that needs its own gate (as the Control Center group has, in
`lib/fleet.ts` and `lib/nav-scope.ts`) brings that gate with its own files.

**Base tests count base.** A base test that pins the menu or the app's
screens leaves the edition's own paths out (`EDITION_PATHS` and
`isEditionPath` in `packages/web-ui/src/edition-added.ts`: its menu hrefs
and open paths), so a merged tree passes it. The stub's test checks its
shape, not base's values. The edition brings its own tests.

**What the slot does not change.** The browser tab icons
(`client/web/app/favicon.ico`, `icon.svg`, `apple-icon.png`) stay MantleOS.
So do a few literal "MantleOS" strings outside the hooks: the build
card, the changelog link, desktop notifications and the system actor's label in
history. An edition does not rename them in this version.

Colour themes are not in the stub. They are generated in the mantle repo's
share-ui package from its edition seeds (`themes/edition-seeds.mjs`), and an
edition build takes them from the edition's own server tree.

## The check

`scripts/edition-check.sh <overlay-dir>` holds the add-only rule. The overlay
holds the edition's files at their base paths. A file that would replace a
base file other than a listed stub is refused with its path, and the script
exits 1. It copies nothing: the edition build copies after it passes. Point it
at the folder that holds the files at their base paths (the `client/` folder of
the edition repo), not a folder above or below it.

The check works by path. So an edition must not add a file that shadows a base
module under another extension, for example a `.js` beside a base `.ts` of the
same name. The edition author is trusted: this is a rule for them, not a guard.

`packages/web-ui/src/edition.test.ts` holds the stub to its shape, checks
that each listed stub exists, and proves the two menu hooks (groups and
items) with a public sample edition. `client/web/lib/workspaces.test.ts`
proves the open paths.
`client/web/lib/brand-edition.test.ts` does the same for the product name.
