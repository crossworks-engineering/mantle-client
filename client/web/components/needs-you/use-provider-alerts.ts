'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { useToast } from '@mantle/web-ui/ui/toast';
import { useRealtime } from '@/components/realtime/use-realtime';
import {
  PROVIDER_ALERTS_KEY,
  PROVIDER_ALERTS_REALTIME_TYPE,
  RECOVER_PATH,
  providerAlertsOf,
  stillFailingText,
  type ProviderAlert,
} from '@/lib/provider-alerts';

/** A safety net under the live event (it has no replay). */
const RECHECK_MS = 5 * 60_000;
/** After "Try again": the brain probes within seconds, so the answer is
 *  read again this long after. */
const RETRY_CHECK_MS = 15_000;

/** The open outages, or none for a member or a client (the brain refuses
 *  them). */
async function readProviderAlerts(): Promise<ProviderAlert[]> {
  try {
    return providerAlertsOf(await apiFetch<unknown>(RECOVER_PATH));
  } catch (err) {
    if (err instanceof ApiError && [401, 403].includes(err.status)) return [];
    throw err;
  }
}

/**
 * The open provider outages (GET /api/embedding/recover, admins only).
 * Every caller shares one React Query entry. Empty while loading, and for a
 * member or a client (the brain refuses them).
 */
export function useProviderAlerts(): ProviderAlert[] {
  return useProviderAlertsState().alerts;
}

/** The same, with whether an answer has come (`loaded`): empty before it
 *  is not "no outage" yet. */
export function useProviderAlertsState(): { alerts: ProviderAlert[]; loaded: boolean } {
  const queryClient = useQueryClient();
  useRealtime([PROVIDER_ALERTS_REALTIME_TYPE], () => {
    void queryClient.invalidateQueries({ queryKey: PROVIDER_ALERTS_KEY });
  });
  const q = useQuery({
    queryKey: PROVIDER_ALERTS_KEY,
    queryFn: readProviderAlerts,
    refetchInterval: RECHECK_MS,
    refetchOnWindowFocus: true,
  });
  return { alerts: q.data ?? [], loaded: q.isSuccess };
}

/**
 * "Try again" (the outage card) and "Resume" (the Activity column's queue
 * strip): ask the brain to probe every open outage now (POST
 * /api/embedding/recover). When the provider works, the brain closes the
 * alert, resumes the extract queue, re-drives the failed jobs and sweeps
 * the unread items by itself. `asked` is the toast for a request the brain
 * took. The answer is read again 15 s later: an outage that is still open
 * is said, with its fix, so a press that changed nothing is not silent.
 */
export function useProviderRetry(asked: string): { asking: boolean; retry: () => Promise<void> } {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [asking, setAsking] = useState(false);

  async function retry() {
    setAsking(true);
    try {
      await apiSend(RECOVER_PATH, 'POST', {});
      toast.info(asked);
      setTimeout(() => {
        void queryClient
          .fetchQuery({
            queryKey: PROVIDER_ALERTS_KEY,
            queryFn: readProviderAlerts,
            staleTime: 0,
          })
          .then((alerts) => {
            const still = stillFailingText(alerts);
            if (still) toast.error(still);
          })
          // The next read of the outages shows the state; nothing to say here.
          .catch(() => undefined);
      }, RETRY_CHECK_MS);
    } catch (err) {
      toast.error(
        `Could not ask the memory core: ${err instanceof Error ? err.message : String(err)}`,
      );
    } finally {
      setAsking(false);
    }
  }

  return { asking, retry };
}
