import { CONTENT_MIN } from '@mantle/web-ui/lib/content-min';
import { NAV_W_MIN } from './nav-width';

/**
 * The room the content area keeps beside the shell's side columns (T7).
 *
 * The side columns (the nav rail on the left; Activity, the docked
 * assistant and the help column on the right) each have a width the user
 * chose. On a narrow window their sum left the content a strip: a 1,440 px
 * window with all of them open kept 384 px. The rule here keeps the content
 * at least CONTENT_MIN wide (MasterDetail's default two panes, 260 + 420, so
 * opening a column does not flip a list screen to one pane), in three steps,
 * each only when the one before was not enough:
 *
 * 1. The open nav narrows, down to its own least width (it never floats: it
 *    is how a person gets anywhere).
 * 2. An open Activity column floats over the content, with a shadow; the
 *    content keeps only its collapsed rail's width beside it.
 * 3. The docked assistant and help columns float over the content too. They
 *    float whenever Activity does: they sit beside Activity's full width, so
 *    a floating Activity would otherwise cover them.
 *
 * A floating column is still the column the person opened, at its width, and
 * closes the same way; only the content stops making room for it. Below the
 * `lg` width Activity is hidden and the assistant and help already cover the
 * content, so only step 1 applies there. Below `md` the nav is a drawer and
 * none of this applies.
 */

/** The least width the content area keeps, in CSS px (shared with MasterDetail). */
export { CONTENT_MIN };
/** A collapsed rail (3.5rem at the default text size). */
export const RAIL_W = 56;

export type ShellRoomInput = {
  /** The window's width, CSS px. */
  window: number;
  /** A collapsed rail's width, CSS px (3.5rem: it grows with the text size). */
  rail?: number;
  /** At or above `lg` (64rem): Activity shows and the assistant docks. */
  wide: boolean;
  /** The nav's width as the person set it (RAIL_W when collapsed). */
  nav: number;
  navCollapsed: boolean;
  /** Activity's drawn width: 0 (none), RAIL_W (collapsed) or its width. */
  activity: number;
  /** The docked assistant and help columns, together. */
  dock: number;
};

export type ShellRoom = {
  /** The nav's drawn width. */
  nav: number;
  /** What the content leaves for Activity. */
  activity: number;
  /** What the content leaves for the assistant and help columns. */
  dock: number;
  activityFloats: boolean;
  dockFloats: boolean;
};

export function shellRoom(i: ShellRoomInput): ShellRoom {
  const rail = i.rail ?? RAIL_W;
  const activityRail = i.wide ? Math.min(i.activity, rail) : 0;
  const nav = i.navCollapsed
    ? i.nav
    : Math.min(i.nav, Math.max(NAV_W_MIN, i.window - CONTENT_MIN - activityRail));
  if (!i.wide) {
    return { nav, activity: i.activity, dock: i.dock, activityFloats: false, dockFloats: false };
  }
  let room = i.window - nav - i.activity - i.dock;
  let activity = i.activity;
  if (room < CONTENT_MIN && i.activity > rail) {
    room += i.activity - rail;
    activity = rail;
  }
  const activityFloats = activity !== i.activity;
  const dockFloats = i.dock > 0 && (activityFloats || room < CONTENT_MIN);
  return {
    nav,
    activity,
    dock: dockFloats ? 0 : i.dock,
    activityFloats,
    dockFloats,
  };
}
