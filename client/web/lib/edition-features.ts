/**
 * The edition switches (mantle docs/editions.md, "Edition switches"): an
 * edition feature's screen is in this client, and the brain says whether it
 * is on in GET /api/shell `features.edition`. Off, or not named there (a
 * base box, an older brain), the client hides the screen's menu item and
 * its search entry, and the screen shows a plain notice.
 *
 * The rule is one check: shown only when the brain says `true` for its key.
 *
 * Pure helpers only: no DOM here.
 */

/** Each edition screen and the switch that shows it. A local list: the
 *  switch keys are the edition's, so the contract carries no list of them. */
export const EDITION_FEATURE_HREFS: ReadonlyMap<string, string> = new Map([['/bulletin', 'atlas']]);

/** `features.edition` on GET /api/shell, until the pinned contract package
 *  (@mantle/client-types) carries it. */
export type EditionShellFeatures = { edition?: Record<string, unknown> | null };

/** The switches the shell names as on. Nothing until the shell is read. */
export function editionFeaturesOf(shell: unknown): ReadonlySet<string> {
  if (shell === null || typeof shell !== 'object') return new Set();
  const features = (shell as { features?: EditionShellFeatures | null }).features;
  const edition = features?.edition;
  if (!edition || typeof edition !== 'object') return new Set();
  return new Set(Object.keys(edition).filter((k) => edition[k] === true));
}

/** What the edition calls the menu's Shared group (`features.sharedName`);
 *  null when it names none. */
export function sharedNameOf(shell: unknown): string | null {
  const name = (shell as { features?: { sharedName?: unknown } | null } | null)?.features
    ?.sharedName;
  return typeof name === 'string' && name.trim() ? name.trim() : null;
}

/** The switch an href needs: the screen itself or one under it. */
export function editionFeatureFor(href: string): string | null {
  for (const [h, key] of EDITION_FEATURE_HREFS) {
    if (href === h || href.startsWith(`${h}/`) || href.startsWith(`${h}?`)) return key;
  }
  return null;
}

/** Whether the nav offers `href`: not an edition screen, or its switch on.
 *  The sidebar and the search palette ask this. */
export function editionOffered(href: string, on: ReadonlySet<string>): boolean {
  const key = editionFeatureFor(href);
  return key === null || on.has(key);
}

/** The nav without the edition screens whose switch is off. A hidden href
 *  leaves a collapsible group's cold-start head too, and a group left empty
 *  goes. */
export function withEditionFeatures<
  G extends { items: { href: string }[]; defaultHead?: readonly string[] },
>(groups: readonly G[], on: ReadonlySet<string>): G[] {
  return groups
    .map((g) => ({
      ...g,
      items: g.items.filter((i) => editionOffered(i.href, on)),
      ...(g.defaultHead ? { defaultHead: g.defaultHead.filter((h) => editionOffered(h, on)) } : {}),
    }))
    .filter((g) => g.items.length > 0);
}
