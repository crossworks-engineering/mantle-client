'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { hasArea } from '@/lib/workspaces';
import { SSO_SETUP_KEY, SSO_SETUP_PATH, type SsoSetupStatus } from '@/lib/sso-setup';

/** The one read of the status, for the sidebar and the screen. With the
 *  mode off the brain answers `{ mode: 'off' }`. */
export function readSsoSetup(): Promise<SsoSetupStatus> {
  return apiFetch<SsoSetupStatus>(SSO_SETUP_PATH);
}

/** One set of options for the one key: the sidebar, the palette and the screen. */
export const ssoSetupQuery = {
  queryKey: SSO_SETUP_KEY,
  queryFn: readSsoSetup,
  staleTime: 60_000,
  retry: 1,
  // An open tab learns a mode change when the person comes back to it.
  refetchOnWindowFocus: true,
};

/** Whether the sidebar offers Company sign-in: a login with the users area, on
 *  a box whose mode is on. Hidden while it loads or fails. With the mode off
 *  the brain reads nothing to answer this. */
export function useSsoSetupShown(areas: readonly string[] | null | undefined): boolean {
  // Asked only once the shell has said what this login holds.
  const enabled = areas != null && hasArea(areas, 'users');
  const { data } = useQuery({ ...ssoSetupQuery, enabled });
  return enabled && data !== undefined && data.mode !== 'off';
}
