/**
 * Open the ⌘K search palette from anywhere, with a query already typed.
 *
 * A list's own search box (the item tree) matches names only. When it finds
 * nothing, it offers the palette, which searches inside items too. The shell
 * owns the palette and listens for this event; the palette takes the query
 * when it opens. Only an Admin seat has the palette (the shell's rule), so the
 * caller checks `holdsAdminSeat` before it offers the button.
 */

export const OPEN_SEARCH_EVENT = 'mantle:open-search';

let pending: string | null = null;

/** Ask the shell to open the palette with `query` typed in it. */
export function openSearch(query: string): void {
  pending = query.trim() || null;
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(OPEN_SEARCH_EVENT));
}

/** The query a caller asked for, once: the palette reads it as it opens. */
export function takeSearchQuery(): string | null {
  const q = pending;
  pending = null;
  return q;
}
