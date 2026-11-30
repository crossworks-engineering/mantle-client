'use client';

import { useSyncExternalStore } from 'react';
import { shellRoom } from '@/lib/shell-room';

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

export type ShellFit = {
  /** The nav's drawn width, px (the person's width, or less when the window is narrow). */
  nav: number;
  /** Activity open fits beside the content; when not, it is a rail and a drawer. */
  activityFits: boolean;
  /** The docked assistant and help cover the content area instead. */
  dockCovers: boolean;
};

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
  return `${r.nav}|${r.activityFits ? 1 : 0}|${r.dockCovers ? 1 : 0}`;
}

/** How the side columns fit this window (lib/shell-room.ts): read again on each resize. */
export function useShellRoom(c: ShellColumns): ShellFit {
  const key = useSyncExternalStore(
    subscribe,
    () => fitKey(c),
    () => `${c.navWidth}|1|0`,
  );
  const [nav, activityFits, dockCovers] = key.split('|');
  return {
    nav: Number(nav),
    activityFits: activityFits === '1',
    dockCovers: dockCovers === '1',
  };
}
