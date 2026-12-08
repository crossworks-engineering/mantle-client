/**
 * What the edition slot (edition.ts, docs/editions.md) adds to the client:
 * the paths of its menu items and groups, and its open paths. None in base.
 *
 * A base test that pins the menu or the app's screens leaves these out, so
 * an edition build passes it; the edition brings its own tests
 * (docs/editions.md, "Base tests count base").
 */
import { EDITION } from './edition';

/** The edition's open paths. An edition stub written before the field has
 *  none: it is read here, once, so such a stub still builds. */
export const EDITION_OPEN_PATHS: readonly string[] =
  (EDITION as { openPaths?: readonly string[] }).openPaths ?? [];

/** Every path the edition adds: its menu hrefs and its open paths. */
export const EDITION_PATHS: ReadonlySet<string> = new Set([
  ...EDITION.navItems.map((n) => n.item.href),
  ...EDITION.navGroups.flatMap((g) => g.group.items.map((i) => i.href)),
  ...EDITION_OPEN_PATHS,
]);

/** The path is the edition's: one of its paths, or under one. */
export function isEditionPath(path: string): boolean {
  for (const p of EDITION_PATHS) if (path === p || path.startsWith(`${p}/`)) return true;
  return false;
}
