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

/** As a string, so React renders again only when the fit changes, not on each resize tick. */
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
    dock: c.dockPx + (c.helpOpen ? 22 * rem : 0),
  });
  return [r.navOpen, r.navRail, r.activityFits ? 1 : 0, r.activityMax, r.dockCovers ? 1 : 0].join(
    '|',
  );
}

/** How the side columns fit this window (lib/shell-room.ts): read again on each resize. */
export function useShellRoom(c: ShellColumns): ShellFit {
  const key = useSyncExternalStore(
    subscribe,
    () => fitKey(c),
    () => `${c.navWidth}|${c.navWidth}|1|Infinity|0`,
  );
  const [navOpen, navRail, activityFits, activityMax, dockCovers] = key.split('|');
  return {
    navOpen: Number(navOpen),
    navRail: Number(navRail),
    activityFits: activityFits === '1',
    activityMax: Number(activityMax),
    dockCovers: dockCovers === '1',
  };
}
