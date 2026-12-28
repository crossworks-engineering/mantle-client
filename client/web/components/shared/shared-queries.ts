'use client';

import { queryOptions, useQueries, useQuery } from '@tanstack/react-query';
import { CircleAlert } from 'lucide-react';
import { ApiError, apiFetch } from '@mantle/web-ui/api-fetch';
import { NAV_GROUPS } from '@mantle/web-ui/layout/nav-items';
import {
  sharedMenu,
  sharedReadUrl,
  sharedWorkspacesOf,
  withBulletins,
  withKbs,
  type SharedBox,
  type SharedBoxesResponse,
  type SharedBoxState,
  type SharedReadResponse,
  type SharedRef,
  type SharedTool,
} from '@/lib/shared-boxes';

const FIVE_MINUTES = 5 * 60_000;
const HALF_A_MINUTE = 30_000;

/** One read of a shared workspace, live from its box. */
export function sharedRead<T>(
  ref: SharedRef,
  tool: SharedTool,
  args: Record<string, unknown> = {},
): Promise<T> {
  return apiFetch<SharedReadResponse<T>>(sharedReadUrl(ref, tool, args)).then((r) => {
    // Every read a screen makes answers an object or a list. The brain cuts an
    // answer that is too long, and what is left of it is text.
    if (typeof r.result === 'string') throw new ApiError('It is too large to show here.', 413);
    return r.result;
  });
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

/** What each workspace of a box holds. A box from before `contents` refuses
 *  it, so both are asked at once: one that is down costs one time out. */
async function readWorkspaces(ref: SharedRef): Promise<unknown> {
  const [full, plain] = await Promise.allSettled([
    sharedRead(ref, 'workspaces_list', { contents: true }),
    sharedRead(ref, 'workspaces_list'),
  ]);
  if (full.status === 'fulfilled') return full.value;
  if (plain.status === 'fulfilled') return plain.value;
  throw plain.reason;
}

/**
 * The boxes this login's workspaces hold, each with the workspaces it shares
 * and what they hold: the menu and the shared screens read the one answer.
 * `workspaces` is null for a box that did not answer; a box still being asked
 * is not in the list (`pending`).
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
  const list = boxes.data?.boxes ?? NO_BOXES;
  const workspaces = useQueries({
    queries: list.map((b) => ({
      queryKey: ['shared', b.id, null, 'workspaces'],
      queryFn: () => readWorkspaces({ box: b.id, ws: null }),
      staleTime: FIVE_MINUTES,
      retry: false,
    })),
  });
  // A box from before the Bulletin was on every box may refuse the read: then
  // its workspaces show none.
  const bulletins = useQueries({
    queries: list.map((b) => ({
      ...sharedQuery<unknown>({ box: b.id, ws: null }, 'bulletin_read'),
      staleTime: FIVE_MINUTES,
    })),
  });
  // A box from before the knowledge base refuses the read: it has none. A box
  // that was only busy gives the same null, so that is not kept for long.
  const kbs = useQueries({
    queries: list.map((b) => ({
      queryKey: ['shared', b.id, null, 'kbs'],
      queryFn: () => sharedRead<unknown>({ box: b.id, ws: null }, 'kb_read').catch(() => null),
      staleTime: (q: { state: { data?: unknown } }) =>
        q.state.data === null ? HALF_A_MINUTE : FIVE_MINUTES,
    })),
  });
  return {
    states: list.flatMap((box, i) => {
      const asked = workspaces[i]!;
      if (asked.isPending) return [];
      const found = sharedWorkspacesOf(asked.data);
      const shown = found && withBulletins(found, bulletins[i]!.data);
      const kb = kbs[i]!;
      return [{ box, workspaces: shown && !kb.isPending ? withKbs(shown, kb.data) : shown }];
    }),
    pending: boxes.isPending || [...workspaces, ...bulletins, ...kbs].some((a) => a.isPending),
    error: boxes.isError,
  };
}
const NO_BOXES: SharedBox[] = [];

/** The icons this box's own rows have, by address. */
const ICONS = new Map(NAV_GROUPS.flatMap((g) => g.items).map((i) => [i.href, i.icon]));

/** The shared workspaces as groups of the menu. */
export function useSharedNav() {
  const { states } = useSharedBoxes();
  return sharedMenu(states).map((g) => ({
    ...g,
    items: g.items.map(({ screen, ...row }) => ({
      ...row,
      icon: ICONS.get(`/${screen}`) ?? CircleAlert,
      place: g.title,
    })),
  }));
}
