'use client';

import { useMemo } from 'react';
import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { Boxes } from 'lucide-react';
import { ApiError, apiFetch } from '@mantle/web-ui/api-fetch';
import type { NavGroup } from '@mantle/web-ui/layout/nav-items';
import { useSharedName } from '@/lib/use-edition-features';
import {
  sharedMenu,
  sharedReadUrl,
  sharedWorkspacesOf,
  type SharedBoxesResponse,
  type SharedBoxState,
  type SharedReadResponse,
  type SharedRef,
  type SharedTool,
} from '@/lib/shared-boxes';

const FIVE_MINUTES = 5 * 60_000;

/** One read of a shared workspace, live from its box. */
export function sharedRead<T>(
  ref: SharedRef,
  tool: SharedTool,
  args: Record<string, unknown> = {},
): Promise<T> {
  return apiFetch<SharedReadResponse<T>>(sharedReadUrl(ref, tool, args)).then((r) => r.result);
}

/** That read as a query. A box that does not answer costs its time out, so
 *  the person asks again, not the query. */
export function sharedQuery<T>(
  ref: SharedRef,
  tool: SharedTool,
  args: Record<string, unknown> = {},
) {
  return queryOptions({
    queryKey: ['shared', ref.box, ref.ws, tool, args],
    queryFn: () => sharedRead<T>(ref, tool, args),
    retry: false,
  });
}

/**
 * The boxes this login's workspaces hold, each with the workspaces it shares:
 * the Shared menu and its screens read the one answer. `workspaces` is null
 * for a box that did not answer; a box still being asked is not in the list
 * (`pending`).
 */
export function useSharedBoxes(): {
  states: SharedBoxState[];
  pending: boolean;
  error: boolean;
} {
  const boxes = useQuery({
    queryKey: ['shared'],
    queryFn: () =>
      apiFetch<SharedBoxesResponse>('/api/shared').catch((err: unknown) => {
        // A brain from before shared workspaces.
        if (err instanceof ApiError && err.status === 404) return { boxes: [] };
        throw err;
      }),
    staleTime: FIVE_MINUTES,
    retry: false,
  });
  const list = boxes.data?.boxes;
  return useQueries({
    queries: (list ?? []).map((b) => ({
      ...sharedQuery<unknown>({ box: b.id, ws: null }, 'workspaces_list'),
      staleTime: FIVE_MINUTES,
    })),
    combine: (answers) => ({
      states: answers.flatMap((a, i) =>
        a.isPending ? [] : [{ box: list![i]!, workspaces: sharedWorkspacesOf(a.data) }],
      ),
      pending: boxes.isPending || answers.some((a) => a.isPending),
      error: boxes.isError,
    }),
  });
}

/** The Shared group of the menu, under the edition's own name for it when it
 *  has one (`title`); null while no box shares a workspace. */
export function useSharedNav(): (NavGroup & { title?: string }) | null {
  const { states } = useSharedBoxes();
  const title = useSharedName() ?? undefined;
  return useMemo(() => {
    const rows = sharedMenu(states);
    return rows.length > 0
      ? { label: 'Shared', title, items: rows.map((r) => ({ ...r, icon: Boxes })) }
      : null;
  }, [states, title]);
}
