'use client';

import { useQuery } from '@tanstack/react-query';
import { messengerApi, messengerKeys } from '@/lib/messenger/api';
import { railCount } from '@/lib/messenger/notify';

/** The count refreshes this often under the live stream. */
const UNREAD_REFRESH_MS = 60_000;

/**
 * The rail's count: GET /api/messenger/unread, one query entry for the rail
 * and the Chats button.
 * A module of its own, so the dock reads it without importing the messenger
 * shell (which imports the dock).
 */
export function useMessengerUnread(): { total: number } {
  const q = useQuery({
    queryKey: messengerKeys.unread,
    queryFn: messengerApi.unread,
    refetchInterval: UNREAD_REFRESH_MS,
    retry: 2,
  });
  return { total: railCount(q.data) };
}
