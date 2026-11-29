'use client';

/**
 * Whether this brain shows a Call button: GET /api/messenger/capabilities,
 * cached a minute (plan section 9). The brain answers `calls: false` when
 * the Calls service is off; a failure reads as calls off too: no button
 * anywhere until the brain says so.
 */
import { useQuery } from '@tanstack/react-query';
import { CAPABILITIES_FRESH_MS, callsApi, callsKeys } from '@/lib/calls/api';
import type { MessengerCapabilities } from '@/lib/messenger/dto';

/** Calls on, as the answer says; off on a failure, or no answer yet. */
export function callsOn(q: { data?: MessengerCapabilities; error?: unknown }): boolean {
  return q.data?.calls === true;
}

export function useCallsCapabilities(): { calls: boolean } {
  const q = useQuery({
    queryKey: callsKeys.capabilities,
    queryFn: callsApi.capabilities,
    staleTime: CAPABILITIES_FRESH_MS,
    refetchInterval: CAPABILITIES_FRESH_MS,
    retry: 2,
  });
  return { calls: callsOn({ data: q.data, error: q.error }) };
}
