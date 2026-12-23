'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { Switch } from '@mantle/web-ui/ui/switch';
import { useToast } from '@mantle/web-ui/ui/toast';
import {
  SWITCHBOARD_KEY,
  SWITCHBOARD_PATH,
  SWITCHBOARD_SWITCH,
  ownSwitchboardLine,
  type BoxSwitchboard,
} from '@/lib/switchboard';
import { useEditionFeatures } from '@/lib/use-edition-features';

/**
 * This box's place on the company's Switchboard (brain docs/switchboard.md):
 * chats with people on the other boxes, and the switch that keeps this box
 * out. Shown only on a box whose edition switch is on.
 */
export function SwitchboardCard() {
  const offered = useEditionFeatures().has(SWITCHBOARD_SWITCH);
  const queryClient = useQueryClient();
  const toast = useToast();
  const { data } = useQuery({
    queryKey: SWITCHBOARD_KEY,
    queryFn: () => apiFetch<BoxSwitchboard>(SWITCHBOARD_PATH),
    enabled: offered,
    refetchInterval: 15_000,
  });
  const turn = useMutation({
    mutationFn: (closed: boolean) => apiSend<BoxSwitchboard>(SWITCHBOARD_PATH, 'PATCH', { closed }),
    onSuccess: (view) => queryClient.setQueryData(SWITCHBOARD_KEY, view),
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Could not change the switch'),
  });
  if (!data) return null;
  return (
    <SectionCard
      title="Chats with other boxes"
      description="People here and on the company’s other boxes find each other in Chats."
      actions={
        <Switch
          checked={!data.closed}
          disabled={turn.isPending}
          onCheckedChange={(on) => turn.mutate(!on)}
          aria-label="Chats with other boxes"
        />
      }
    >
      <p className="text-sm text-muted-foreground" role="status">
        {ownSwitchboardLine(data)}
      </p>
    </SectionCard>
  );
}
