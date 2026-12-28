import { activeSession } from '@mantle/web-ui/session-registry';
import type { TreeMarkView } from '@mantle/web-ui/types/tree';

/**
 * Recent and Most used for a shared workspace. This brain keeps no mark on
 * another box's items, so the login's opens are kept in this browser: ids,
 * counts and times only, never a title or any content. The box is asked for
 * the items when they are shown (tree-api.ts, fetchMarks).
 */
type Open = { id: string; count: number; at: number };

/** The most a tree lists, and the most kept per tree. */
const LISTED = 50;
const KEPT = 200;

/** `scope`: the tree (tree-api.ts, treeScope). A login's own: two people on
 *  one browser keep a list each. */
const keyOf = (scope: string) => `mantle_shared_opens_v1:${activeSession()?.id ?? ''}:${scope}`;

function read(scope: string): Open[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(keyOf(scope)) ?? '[]') as unknown;
    return Array.isArray(v)
      ? v.filter(
          (o): o is Open =>
            typeof o?.id === 'string' && typeof o.count === 'number' && typeof o.at === 'number',
        )
      : [];
  } catch {
    return [];
  }
}

export function recordOpened(scope: string, id: string, now = Date.now()): void {
  const opens = read(scope);
  const count = (opens.find((o) => o.id === id)?.count ?? 0) + 1;
  const next = [{ id, count, at: now }, ...opens.filter((o) => o.id !== id)].slice(0, KEPT);
  try {
    window.localStorage.setItem(keyOf(scope), JSON.stringify(next));
  } catch {
    /* private mode: it is not kept */
  }
}

/** The ids to list, first the newest open, or the most opened. */
export function openedIds(scope: string, view: TreeMarkView): string[] {
  const opens = read(scope).sort((a, b) => b.at - a.at);
  if (view === 'used') opens.sort((a, b) => b.count - a.count);
  return opens.slice(0, LISTED).map((o) => o.id);
}
