/**
 * The edition slot for the client (docs/editions.md). Base ships this file
 * with MantleOS's own name and marks and no extra menu groups. An edition
 * build replaces it, and only it, with the edition's name, its marks (files
 * the edition adds under client/web/public/) and the menu groups it adds.
 * Every other edition file must be new (scripts/edition-check.sh).
 *
 * Colour themes are not here: they are generated in the mantle repo's
 * share-ui package (themes/edition-seeds.mjs), which an edition build takes
 * from the edition's own server tree.
 */
import type { NavGroup } from '@mantle/share-ui/nav-items';

export type ClientEdition = Readonly<{
  /** The product name where a box has no site name of its own. */
  productName: string;
  /** The product marks: paths under client/web/public/. */
  marks: Readonly<{ icon: string; wordmark: string; stacked: string }>;
  /** Menu groups, each placed after a named group (withAddedGroups in
   *  layout/nav-items.ts). A group whose label the list already has is
   *  skipped: an edition adds groups, it never replaces one. */
  navGroups: ReadonlyArray<{ after: string; group: NavGroup }>;
}>;

export const EDITION: ClientEdition = {
  productName: 'MantleOS',
  marks: {
    icon: '/brand/mantleos-icon.svg',
    wordmark: '/brand/mantleos-logo.svg',
    stacked: '/brand/mantleos-logo-stacked.svg',
  },
  navGroups: [],
};
