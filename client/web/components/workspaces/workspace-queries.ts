'use client';

import { useEffect, useState } from 'react';
import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import {
  USER_SEARCH_DEBOUNCE_MS,
  WORKSPACES_KEY,
  nextUserSearchOffset,
  userSearchReady,
  workspaceKey,
  type ArchivePreview,
  type UserSearchHit,
  type Workspace,
  type WorkspaceConnectorOption,
  type WorkspaceDetail,
} from '@/lib/workspaces';
import type {
  WorkspaceConnectorOptionsResponse,
  WorkspacePatchBody,
} from '@/lib/contract/workspaces';

const base = '/api/workspaces';
const one = (id: string) => `${base}/${encodeURIComponent(id)}`;

/** GET /api/workspaces: the workspaces the login is in (Admin users: all). */
export function useWorkspaces() {
  return useQuery({
    queryKey: WORKSPACES_KEY,
    queryFn: () => apiFetch<{ workspaces: Workspace[] }>(base).then((r) => r.workspaces),
  });
}

/** GET /api/workspaces/:id: users, resources and whether the assistant has
 *  history. */
export function useWorkspaceDetail(id: string | null) {
  return useQuery({
    queryKey: workspaceKey(id ?? ''),
    queryFn: () => apiFetch<WorkspaceDetail>(one(id!)),
    enabled: !!id,
  });
}

/** `value`, once it has stopped changing for `ms`. */
function useDebounced<T>(value: T, ms: number): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/**
 * GET /api/workspaces/user-search?q=&offset= (from `min` characters: three
 * for a Moderator; an Admin user may send none). The term is debounced, and
 * nothing is asked until `enabled` (the add-user picker is open), so opening
 * the screen sends no empty search. An Admin user's answer comes in pages of
 * 50, fetched on `loadMore`; a Moderator's is one answer.
 */
export function useUserSearch(q: string, enabled: boolean, min: number, paged: boolean) {
  const term = useDebounced(q.trim(), USER_SEARCH_DEBOUNCE_MS);
  const query = useInfiniteQuery({
    queryKey: ['workspaces', 'user-search', term, paged],
    queryFn: ({ pageParam }) =>
      apiFetch<UserSearchHit[]>(
        `${base}/user-search?q=${encodeURIComponent(term)}${pageParam > 0 ? `&offset=${pageParam}` : ''}`,
      ),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => nextUserSearchOffset(pages, paged),
    enabled: enabled && userSearchReady(term, min),
    staleTime: 30_000,
  });
  return {
    hits: query.data?.pages.flat(),
    isError: query.isError,
    error: query.error,
    hasMore: query.hasNextPage,
    loadingMore: query.isFetchingNextPage,
    loadMore: () => void query.fetchNextPage(),
  };
}

export function fetchArchivePreview(id: string): Promise<ArchivePreview> {
  return apiFetch<ArchivePreview>(`${one(id)}/archive-preview`);
}

/** The add connector list's key: under the workspace's, so every workspace
 *  call (useWorkspaceActions' refresh) asks it again. */
export const connectorOptionsKey = (id: string) => [...workspaceKey(id), 'connector-options'];

/** GET /api/workspaces/:id/connector-options: every connector the
 *  workspace may hold, MCP and HTTP API alike, by the brain's own rule (the
 *  attach's). */
export async function fetchConnectorOptions(id: string): Promise<WorkspaceConnectorOption[]> {
  const r = await apiFetch<WorkspaceConnectorOptionsResponse>(`${one(id)}/connector-options`);
  return r.connectors;
}

export function useConnectorOptions(id: string, enabled: boolean) {
  return useQuery({
    queryKey: connectorOptionsKey(id),
    queryFn: () => fetchConnectorOptions(id),
    enabled,
  });
}

/** The linked boxes of this brain, for the add list (the peers screen's own
 *  query). */
export function useLinkedBoxes(enabled: boolean) {
  return useQuery({
    queryKey: ['peers'],
    queryFn: () => apiFetch<{ peers: { id: string; displayName: string }[] }>('/api/peers'),
    enabled,
    select: (r) => r.peers.map((p) => ({ slug: p.id, name: p.displayName })),
  });
}

/** Every workspace call. Each one refreshes the list, the workspace, the
 *  shell (the switcher names the workspaces) and the Shared menu. */
export function useWorkspaceActions() {
  const qc = useQueryClient();
  const refresh = (id?: string) => {
    // Not awaited: it asks the linked boxes, and one may be slow to answer.
    void qc.invalidateQueries({ queryKey: ['shared'] });
    return Promise.all([
      qc.invalidateQueries({ queryKey: WORKSPACES_KEY, exact: true }),
      id ? qc.invalidateQueries({ queryKey: workspaceKey(id) }) : null,
      qc.invalidateQueries({ queryKey: ['shell'] }),
      // A workspace's landing page (task d78e7bde) may have changed.
      qc.invalidateQueries({ queryKey: ['member-home'] }),
    ]);
  };
  const after =
    <T>(id: string | undefined) =>
    async (p: Promise<T>): Promise<T> => {
      const out = await p;
      await refresh(id);
      return out;
    };
  return {
    create: (body: { name: string; description?: string }) =>
      after<Workspace>(undefined)(apiSend<Workspace>(base, 'POST', body)),
    update: (id: string, body: WorkspacePatchBody) =>
      after<unknown>(id)(apiSend(one(id), 'PATCH', body)),
    archive: (id: string) => after<unknown>(id)(apiSend(`${one(id)}/archive`, 'POST')),
    // `moderator` only when asked for: left out, the brain's default applies
    // (a Moderator in Admin, plan S1; Admin users in Team; else not).
    addUser: (id: string, loginId: string, moderator?: boolean) =>
      after<unknown>(id)(
        apiSend(`${one(id)}/users`, 'POST', {
          loginId,
          ...(moderator === undefined ? {} : { moderator }),
        }),
      ),
    setModerator: (id: string, loginId: string, moderator: boolean) =>
      after<unknown>(id)(
        apiSend(`${one(id)}/users/${encodeURIComponent(loginId)}`, 'PATCH', { moderator }),
      ),
    removeUser: (id: string, loginId: string) =>
      after<unknown>(id)(apiSend(`${one(id)}/users/${encodeURIComponent(loginId)}`, 'DELETE')),
    addResource: (id: string, kind: string, refId: string, write = false) =>
      after<unknown>(id)(apiSend(`${one(id)}/resources`, 'POST', { kind, id: refId, write })),
    setResourceWrite: (id: string, kind: string, refId: string, write: boolean) =>
      after<unknown>(id)(
        apiSend(
          `${one(id)}/resources/${encodeURIComponent(kind)}/${encodeURIComponent(refId)}`,
          'PATCH',
          { write },
        ),
      ),
    removeResource: (id: string, kind: string, refId: string) =>
      after<unknown>(id)(
        apiSend(
          `${one(id)}/resources/${encodeURIComponent(kind)}/${encodeURIComponent(refId)}`,
          'DELETE',
        ),
      ),
  };
}
