'use client';

import { useSyncExternalStore } from 'react';
import { shellRoom } from '@/lib/shell-room';

/** The side columns as the person set them. */
export type ShellColumns = {
  navWidth: number;
  navCollapsed: boolean;
  /** Activity: none (not an admin, or focus mode), its collapsed rail, or its width. */
  activity: 'none' | 'collapsed' | number;
  /** The docked assistant column's width; 0 when it is not docked and open. */
  dockPx: number;
  helpOpen: boolean;
};

export type ShellFit = {
  /** The nav's drawn width, px (the person's width, or less when the window is narrow). */
  nav: number;
  activityFloats: boolean;
  dockFloats: boolean;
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
    activity: c.activity === 'none' ? 0 : c.activity === 'collapsed' ? rail : c.activity,
    dock: c.dockPx + (c.helpOpen ? 22 * rem : 0),
  });
  return `${r.nav}|${r.activityFloats ? 1 : 0}|${r.dockFloats ? 1 : 0}`;
}

/** How the side columns fit this window (lib/shell-room.ts): read again on each resize. */
export function useShellRoom(c: ShellColumns): ShellFit {
  const key = useSyncExternalStore(
    subscribe,
    () => fitKey(c),
    () => `${c.navWidth}|0|0`,
  );
  const [nav, activityFloats, dockFloats] = key.split('|');
  return {
    nav: Number(nav),
    activityFloats: activityFloats === '1',
    dockFloats: dockFloats === '1',
  };
}
