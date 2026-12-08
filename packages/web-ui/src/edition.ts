/**
 * The edition slot for the client (docs/editions.md). Base ships this file
 * with MantleOS's own name and marks and no extra menu groups or items. An
 * edition build replaces it, and only it, with the edition's name, its marks
 * (files the edition adds under client/web/public/), the menu groups and
 * menu items it adds, and the paths of its screens every login may open.
 * Every other edition file must be new (scripts/edition-check.sh).
 *
 * Colour themes are not here: they are generated in the mantle repo's
 * share-ui package (themes/edition-seeds.mjs), which an edition build takes
 * from the edition's own server tree.
 */
import type { NavGroup, NavItem } from '@mantle/share-ui/nav-items';

export type ClientEdition = Readonly<{
  /** The product name where a box has no site name of its own. */
  productName: string;
  /** The product marks: paths under client/web/public/. */
  marks: Readonly<{ icon: string; wordmark: string; stacked: string }>;
  /** Menu groups, each placed after a named group (withAddedGroups in
   *  layout/nav-items.ts). A group whose label the list already has is
   *  skipped: an edition adds groups, it never replaces one. */
  navGroups: ReadonlyArray<{ after: string; group: NavGroup }>;
  /** Menu items, each placed in a named base group after a named href
   *  (withAdded in layout/nav-items.ts; an empty `after`: first). They are
   *  added to the client's whole menu, its own added items and groups
   *  included. An item whose href the menu already has is skipped: an
   *  edition adds items, it never replaces one. */
  navItems: ReadonlyArray<{ group: string; after: string; item: NavItem }>;
  /** The edition's own screens every login may open, as path prefixes (for
   *  example '/bulletin'). Read by areaForPath (client/web/lib/workspaces.ts)
   *  after the base rows and before its fallback, so a path a base row holds
   *  keeps that row's area. An edition screen not listed is a settings
   *  screen. None in base. */
  openPaths: ReadonlyArray<string>;
}>;

export const EDITION: ClientEdition = {
  productName: 'MantleOS',
  marks: {
    icon: '/brand/mantleos-icon.svg',
    wordmark: '/brand/mantleos-logo.svg',
    stacked: '/brand/mantleos-logo-stacked.svg',
  },
  navGroups: [],
  navItems: [],
  openPaths: [],
};
