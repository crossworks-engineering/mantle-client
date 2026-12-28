'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import type { Shell } from '@mantle/client-types';
import { editionFeaturesOf } from '@/lib/edition-features';

const NONE: ReadonlySet<string> = new Set();

/**
 * The edition switches the brain says are on (lib/edition-features.ts), from
 * the shell the app frame already fetched (GET /api/shell). Never fetches it
 * again from here. None until the shell is read, so nothing of an edition
 * shows before the brain says it is on.
 */
export function useEditionFeatures(): ReadonlySet<string> {
  const { data } = useQuery({
    queryKey: ['shell'],
    queryFn: () => apiFetch<Shell>('/api/shell'),
    enabled: false,
    select: (d: Shell) => editionFeaturesOf(d),
  });
  return data ?? NONE;
}
