import { CONTENT_MIN } from '@mantle/web-ui/lib/content-min';
import { NAV_W_MIN } from './nav-width';

/**
 * The room the content area keeps beside the shell's side columns (T7).
 *
 * The side columns (the nav rail on the left; Activity, the docked
 * assistant and the help column on the right) each have a width the user
 * chose. On a narrow window their sum left the content a strip: a 1,440 px
 * window with all of them open kept 384 px. The rule here keeps the content
 * at least CONTENT_MIN wide, in three steps, each only when the one before
 * was not enough:
 *
 * 1. The open nav narrows, down to its own least width: first for an open
 *    Activity, else for Activity's rail, and for the docked columns.
 * 2. An open Activity that still does not fit shows its rail. Its button then
 *    opens it as a drawer over the content, until it is closed again.
 * 3. The docked assistant and help columns cover the content area whole, as
 *    they always have below the `lg` width.
 *
 * Nothing floats over part of the content for good, so a list screen
 * measures the room it can show. Below `lg` Activity is hidden and the
 * assistant and help already cover the content, so only step 1 applies
 * there. Below `md` the nav is a drawer and none of this applies.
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
  /** The nav's width as the person set it (the rail's when collapsed). */
  nav: number;
  navCollapsed: boolean;
  /** Activity's open width; 0 when this login has no Activity column. */
  activity: number;
  /** The docked assistant and help columns, together. */
  dock: number;
};

export type ShellRoom = {
  /** The nav's drawn width beside an open Activity. */
  navOpen: number;
  /** The nav's drawn width beside Activity's rail (or no Activity). */
  navRail: number;
  /** Activity open fits beside the content. When not, it shows its rail and
   *  opens only as a drawer. Always true with no Activity column. */
  activityFits: boolean;
  /** The widest Activity that still fits (a drag stops there). */
  activityMax: number;
  /** The docked columns cover the content area instead of sitting beside it. */
  dockCovers: boolean;
};

export function shellRoom(i: ShellRoomInput): ShellRoom {
  const rail = i.rail ?? RAIL_W;
  const activityRail = i.wide && i.activity > 0 ? rail : 0;
  const dock = i.wide ? i.dock : 0;
  const navBeside = (right: number) =>
    i.navCollapsed
      ? i.nav
      : Math.min(i.nav, Math.max(NAV_W_MIN, i.window - CONTENT_MIN - right - dock));
  const navRail = navBeside(activityRail);
  if (!i.wide) {
    return {
      navOpen: navRail,
      navRail,
      activityFits: true,
      activityMax: Infinity,
      dockCovers: false,
    };
  }
  const navOpen = i.activity > 0 ? navBeside(i.activity) : navRail;
  return {
    navOpen,
    navRail,
    activityFits: i.activity === 0 || i.window - navOpen - i.activity - i.dock >= CONTENT_MIN,
    activityMax: i.window - CONTENT_MIN - i.dock - (i.navCollapsed ? i.nav : NAV_W_MIN),
    dockCovers: i.dock > 0 && i.window - navRail - activityRail - i.dock < CONTENT_MIN,
  };
}
