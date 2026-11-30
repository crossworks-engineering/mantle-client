import { CONTENT_MIN } from '@mantle/web-ui/lib/content-min';
import { ASSISTANT_W_MIN, NAV_W_MIN } from './nav-width';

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
 * 3. The docked help column, then the docked assistant, cover the content
 *    area whole, as they always have below the `lg` width. A drag of the
 *    assistant stops where it would have to.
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
  /** The docked assistant column; 0 when it is not docked and open. */
  assistant: number;
  /** The help column; 0 when it is closed. */
  help: number;
};

export type ShellRoom = {
  /** The nav's drawn width beside an open Activity, and the widest a drag
   *  may make it there. */
  navOpen: number;
  navOpenMax: number;
  /** The same beside Activity's rail (or no Activity). */
  navRail: number;
  navRailMax: number;
  /** Activity open fits beside the content. When not, it shows its rail and
   *  opens only as a drawer. Always true with no Activity column. */
  activityFits: boolean;
  /** The widest Activity that still fits (a drag stops there). */
  activityMax: number;
  /** The docked assistant's drawn width: the person's, or less while the
   *  window is narrow (down to its least width). */
  assistantWidth: number;
  /** The docked assistant, and the help column, cover the content area
   *  instead of sitting beside it: the assistant once even its least width
   *  does not fit, help once it does not fit beside the assistant. */
  assistantCovers: boolean;
  helpCovers: boolean;
  /** The widest the docked assistant may be dragged and still sit beside
   *  the content: beside Activity's rail, and beside an open Activity. */
  assistantMax: number;
  assistantMaxOpen: number;
};

export function shellRoom(i: ShellRoomInput): ShellRoom {
  const rail = i.rail ?? RAIL_W;
  const activityRail = i.wide && i.activity > 0 ? rail : 0;
  const dock = i.wide ? i.assistant + i.help : 0;
  // The least the nav can be: none in focus mode, its rail when collapsed.
  const navLeast = Math.min(i.nav, NAV_W_MIN);
  // The widest the nav may be with `right` beside it and the content its room.
  const navMax = (right: number) =>
    i.navCollapsed ? i.nav : Math.max(navLeast, i.window - CONTENT_MIN - right);
  const navRailMax = navMax(activityRail + dock);
  const navRail = Math.min(i.nav, navRailMax);
  if (!i.wide) {
    return {
      navOpen: navRail,
      navOpenMax: navRailMax,
      navRail,
      navRailMax,
      activityFits: true,
      activityMax: Infinity,
      assistantWidth: i.assistant,
      assistantCovers: false,
      helpCovers: false,
      assistantMax: Infinity,
      assistantMaxOpen: Infinity,
    };
  }
  const room = i.window - navRail - activityRail - CONTENT_MIN;
  const assistantCovers = i.assistant > 0 && room < ASSISTANT_W_MIN;
  const assistantWidth = assistantCovers ? i.assistant : Math.min(i.assistant, room);
  const helpCovers = i.help > 0 && room - (assistantCovers ? 0 : assistantWidth) < i.help;
  // Beside an open Activity, only the columns that sit beside the content
  // count: a covering assistant or help column takes no column.
  const besideDock = (assistantCovers ? 0 : i.assistant) + (helpCovers ? 0 : i.help);
  const navOpenMax = i.activity > 0 ? navMax(i.activity + besideDock) : navRailMax;
  const navOpen = Math.min(i.nav, navOpenMax);
  return {
    navOpen,
    navOpenMax,
    navRail,
    navRailMax,
    activityFits: i.activity === 0 || i.window - navOpen - i.activity - besideDock >= CONTENT_MIN,
    activityMax: i.window - CONTENT_MIN - besideDock - navLeast,
    assistantWidth,
    assistantCovers,
    helpCovers,
    assistantMax: i.window - CONTENT_MIN - navLeast - activityRail,
    assistantMaxOpen:
      i.window -
      CONTENT_MIN -
      navLeast -
      Math.max(activityRail, i.activity) -
      (helpCovers ? 0 : i.help),
  };
}
