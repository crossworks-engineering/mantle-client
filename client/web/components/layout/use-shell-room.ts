'use client';

import { useSyncExternalStore } from 'react';
import { shellRoom, type ShellRoom } from '@/lib/shell-room';

/** The side columns as the person set them. */
export type ShellColumns = {
  navWidth: number;
  navCollapsed: boolean;
  /** Activity's open width; 0 when there is no Activity column (not an
   *  admin, or focus mode). Open or collapsed, its width is asked about. */
  activityWidth: number;
  /** The docked assistant column's width; 0 when it is not docked and open. */
  dockPx: number;
  helpOpen: boolean;
};

/** lib/shell-room.ts's answer for this window. */
export type ShellFit = ShellRoom;

function subscribe(onChange: () => void) {
  window.addEventListener('resize', onChange);
  return () => window.removeEventListener('resize', onChange);
}

/** As a string, so React renders again only when the fit changes, not on each
 *  resize tick. JSON writes Infinity as null; the reader turns it back. */
function fitKey(c: ShellColumns): string {
  // Rails and the help column are sized in rem: they grow with the text size.
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const rail = 3.5 * rem;
  const r = shellRoom({
    window: window.innerWidth,
    rail,
    // 64rem, as Tailwind's `lg` is, so this flips with the classes that read it.
    wide: window.matchMedia('(min-width: 64rem)').matches,
    nav: c.navCollapsed ? rail : c.navWidth,
    navCollapsed: c.navCollapsed,
    activity: c.activityWidth,
    assistant: c.dockPx,
    help: c.helpOpen ? 22 * rem : 0,
  });
  return JSON.stringify(r);
}

/** How the side columns fit this window (lib/shell-room.ts): read again on each resize. */
export function useShellRoom(c: ShellColumns): ShellFit {
  const key = useSyncExternalStore(
    subscribe,
    () => fitKey(c),
    () => '',
  );
  // Before the first read (no window on a build): every column in its place.
  return key
    ? (JSON.parse(key, (_, v) => (v === null ? Infinity : v)) as ShellFit)
    : {
        navOpen: c.navWidth,
        navOpenMax: Infinity,
        navRail: c.navWidth,
        navRailMax: Infinity,
        activityFits: true,
        activityMax: Infinity,
        assistantWidth: c.dockPx,
        assistantCovers: false,
        helpCovers: false,
        assistantMax: Infinity,
        assistantMaxOpen: Infinity,
      };
}
