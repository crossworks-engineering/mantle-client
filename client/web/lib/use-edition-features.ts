'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import type { Shell } from '@mantle/client-types';
import { editionFeaturesOf, sharedNameOf } from '@/lib/edition-features';

const NONE: ReadonlySet<string> = new Set();

/**
 * The edition switches the brain says are on (lib/edition-features.ts), from
 * the shell the app frame already fetched (GET /api/shell). Never fetches it
 * again from here. `null` until the frame has it: a screen waits rather than
 * say "off" while the shell loads.
 */
export function useEditionFeaturesLoaded(): ReadonlySet<string> | null {
  const { data, isError } = useQuery({
    queryKey: ['shell'],
    queryFn: () => apiFetch<Shell>('/api/shell'),
    enabled: false,
    select: (d: Shell) => editionFeaturesOf(d),
  });
  // A shell that failed to load says nothing is on, so a screen does not
  // wait for it for ever.
  return data ?? (isError ? NONE : null);
}

/** The switches that are on; none until the shell is read, so an edition
 *  menu item never shows before the brain says it is on. */
export function useEditionFeatures(): ReadonlySet<string> {
  return useEditionFeaturesLoaded() ?? NONE;
}

/** What the edition calls the menu's Shared group; null for "Shared". */
export function useSharedName(): string | null {
  const { data } = useQuery({
    queryKey: ['shell'],
    queryFn: () => apiFetch<Shell>('/api/shell'),
    enabled: false,
    select: (d: Shell) => sharedNameOf(d),
  });
  return data ?? null;
}
