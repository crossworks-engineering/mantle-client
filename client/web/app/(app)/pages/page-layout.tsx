'use client';

import { useSyncExternalStore } from 'react';
import { PaintBucket } from 'lucide-react';
import { readPref, writePref } from '@mantle/web-ui/ui-prefs';
import type { HeaderTool } from '@/components/layout/item-header';

/**
 * The Pages screen's solid background (owner, 2026-12-11): the page sits on
 * the card colour of the forms (`bg-card`), with no backdrop showing through,
 * so it reads without distraction. ON by default; a header button turns it
 * off, and the choice is kept with the UI's other preferences. The reader and
 * the editor share it, and the pane behind them follows at once.
 */

const PREF = 'mantle_pages_solid';
const ONE_YEAR_SECONDS = 31536000;

const listeners = new Set<() => void>();

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

/** Solid unless turned off. */
export function readPageSolid(): boolean {
  return readPref(PREF) !== '0';
}

export function setPageSolid(on: boolean): void {
  writePref(PREF, on ? '1' : '0', ONE_YEAR_SECONDS);
  for (const l of listeners) l();
}

/** Whether pages sit on the solid card colour, and its switch. */
export function usePageSolid(): [boolean, () => void] {
  const solid = useSyncExternalStore(subscribe, readPageSolid, () => true);
  return [solid, () => setPageSolid(!solid)];
}

/** The header's switch: pressed while the page is solid. */
export function useSolidTool(): HeaderTool {
  const [solid, toggle] = usePageSolid();
  return {
    key: 'solid',
    label: solid ? 'Solid background: on' : 'Solid background: off',
    icon: <PaintBucket />,
    pressed: solid,
    onSelect: toggle,
  };
}

/** Classes for a Pages pane: the card colour while solid. */
export function solidPane(solid: boolean): string {
  return solid ? 'bg-card' : '';
}

/**
 * The "On this page" rail: always at the left of the page body. Open, it is
 * 224px; collapsed (`PageOutline` then draws only its button, no `nav`), it
 * shrinks to that button, so the text moves left into the room.
 */
export const OUTLINE_ASIDE = 'hidden shrink-0 has-[nav]:w-56 xl:block';

/**
 * The page's text: at most a reading width (52rem), CENTRED in the space
 * between the outline (or its button) and the width handle (owner,
 * 2026-12-11). The auto margins take the space the text does not, so when
 * the outline collapses, the folders collapse or the handle moves, the text
 * centres again in what is left.
 */
export const PAGE_BODY = 'mx-auto min-w-0 max-w-[52rem] flex-1';
