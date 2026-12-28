/**
 * The edition switches (mantle docs/editions.md, "Edition switches"): the
 * client half of an edition feature is in this client, and the brain says
 * whether the feature is on in GET /api/shell `features.edition`. Off, or not
 * named there (an older brain), the client shows nothing of it.
 *
 * The rule is one check: shown only when the brain says `true` for its key.
 *
 * Pure helpers only: no DOM here.
 */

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
