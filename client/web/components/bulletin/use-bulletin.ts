'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import type { BulletinBoard, BulletinChange, BulletinEntry } from '@/lib/bulletin';

const LIST = ['bulletin'] as const;
const boardKey = (ws: string) => ['bulletin', ws] as const;

/** The workspaces whose Bulletin this login may open. */
export function useBulletins() {
  return useQuery({
    queryKey: LIST,
    queryFn: () => apiFetch<{ workspaces: BulletinEntry[] }>('/api/bulletin'),
  });
}

export function useBulletin(ws: string) {
  return useQuery({
    queryKey: boardKey(ws),
    queryFn: () => apiFetch<BulletinBoard>(`/api/bulletin?workspace=${encodeURIComponent(ws)}`),
  });
}

/** Change a board, as one of its Moderators. */
export function useBulletinChange(ws: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (change: Omit<BulletinChange, 'workspace'>) =>
      apiSend<BulletinBoard>('/api/bulletin', 'PUT', {
        workspace: ws,
        ...change,
      } satisfies BulletinChange),
    onSuccess: (board) => {
      client.setQueryData(boardKey(ws), board);
      void client.invalidateQueries({ queryKey: LIST, exact: true });
    },
  });
}
