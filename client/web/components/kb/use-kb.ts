'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import type { KbChange, KbEntry, KbHome, KbItem, KbSection } from '@/lib/kb';

const LIST = ['kb'] as const;
const homeKey = (ws: string) => ['kb', ws] as const;
const read = <T>(params: Record<string, string>) =>
  apiFetch<T>(`/api/kb?${new URLSearchParams(params).toString()}`);

/** The knowledge bases this login may open. An older brain has none, and a
 *  read that fails counts as none: Pages then shows its folders. */
export function useKbs() {
  return useQuery({
    queryKey: LIST,
    queryFn: () =>
      read<{ workspaces: KbEntry[] }>({})
        .then((r) => r.workspaces)
        .catch((): KbEntry[] => []),
    staleTime: 60_000,
  });
}

/** Where one knowledge base is read from: this box, or the box that shares
 *  it (shared-kb.tsx). */
export type KbSource = {
  key: readonly unknown[];
  home: () => Promise<KbHome>;
  section: (id: string) => Promise<KbSection>;
  search: (q: string) => Promise<KbItem[]>;
  /** A read that failed is not asked again by itself. */
  retry?: false;
};

export const ownKb = (workspace: string): KbSource => ({
  key: homeKey(workspace),
  home: () => read<KbHome>({ workspace }),
  section: (section) => read<KbSection>({ workspace, section }),
  search: (q) => read<{ hits: KbItem[] }>({ workspace, q }).then((r) => r.hits),
});

export function useKbHome({ key, home, retry }: KbSource) {
  return useQuery({ queryKey: key, queryFn: home, retry });
}

export function useKbSection({ key, section, retry }: KbSource, id: string | null) {
  return useQuery({
    queryKey: [...key, 'section', id],
    queryFn: () => section(id!),
    enabled: !!id,
    retry,
  });
}

export function useKbSearch({ key, search, retry }: KbSource, q: string) {
  return useQuery({
    queryKey: [...key, 'search', q],
    queryFn: () => search(q),
    enabled: q !== '',
    placeholderData: keepPreviousData,
    retry,
  });
}

/** Change a layout, as one of its Moderators. */
export function useKbChange(workspace: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (change: KbChange) => apiSend<KbHome>('/api/kb', 'PUT', { workspace, ...change }),
    // The list, the front page and every section of it.
    onSuccess: () => client.invalidateQueries({ queryKey: LIST }),
  });
}
