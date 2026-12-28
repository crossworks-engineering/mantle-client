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

export function useKbHome(workspace: string) {
  return useQuery({
    queryKey: homeKey(workspace),
    queryFn: () => read<KbHome>({ workspace }),
  });
}

export function useKbSection(workspace: string, section: string | null) {
  return useQuery({
    queryKey: [...homeKey(workspace), 'section', section],
    queryFn: () => read<KbSection>({ workspace, section: section! }),
    enabled: !!section,
  });
}

export function useKbSearch(workspace: string, q: string) {
  return useQuery({
    queryKey: [...homeKey(workspace), 'search', q],
    queryFn: () => read<{ hits: KbItem[] }>({ workspace, q }).then((r) => r.hits),
    enabled: q !== '',
    placeholderData: keepPreviousData,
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
