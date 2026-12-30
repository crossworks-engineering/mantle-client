import { oneOf } from './use-persisted-state';

/** How wide a view stands in its room: its own fixed width in the middle,
 *  a column at the left that the reader sets, or all of the room (Jason,
 *  2026-12-30). */
export const VIEW_WIDTHS = ['centred', 'left', 'full'] as const;
export type ViewWidth = (typeof VIEW_WIDTHS)[number];
export const parseViewWidth = oneOf(...VIEW_WIDTHS);

/** Per view and per login: two people on one browser keep their own choice. */
export const viewWidthKey = (view: string, loginId: string | null): string | null =>
  loginId ? `${view}:width:${loginId}` : null;
