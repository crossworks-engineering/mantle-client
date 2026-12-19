'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { ProfilePreferences } from '@mantle/client-types';
import { play } from '@/lib/sounds/play';

/**
 * The memory core's own settings that are kept with the profile
 * preferences (GET and PUT /api/profile, an Admin user's): the header
 * names (Appearance) and the prompt text (Agents, Style). A card reads the
 * same `['profile']` query as the Profile screen and saves only its own
 * keys, so it never writes a field of another screen.
 */
export function useBrainPreferences() {
  return useQuery({
    queryKey: ['profile'],
    queryFn: () => apiFetch<{ preferences: ProfilePreferences }>('/api/profile'),
  });
}

export function useBrainPreferencesSave(onError: (message: string) => void) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: (body: Record<string, unknown>) => apiSend('/api/profile', 'PUT', body),
    onSuccess: () => {
      play('success');
      toast.success('Saved');
      void queryClient.invalidateQueries({ queryKey: ['profile'] });
      // The header reads the names from the shell payload.
      void queryClient.invalidateQueries({ queryKey: ['shell'] });
    },
    onError: (err) => {
      play('danger');
      onError(err instanceof Error ? err.message : String(err));
    },
  });
}
