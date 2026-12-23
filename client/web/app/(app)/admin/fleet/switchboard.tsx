'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessagesSquare } from 'lucide-react';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { Switch } from '@mantle/web-ui/ui/switch';
import { useToast } from '@mantle/web-ui/ui/toast';
import {
  FLEET_SWITCHBOARD_KEY,
  FLEET_SWITCHBOARD_PATH,
  SWITCHBOARD_SWITCH,
  peopleText,
  switchboardBoxLine,
  type FleetSwitchboard,
} from '@/lib/switchboard';
import { useEditionFeatures } from '@/lib/use-edition-features';
import { DetailPane, Part, Pill } from './cc-kit';

/** The Overview card that opens the pane (`?open=switchboard`). */
export const SWITCHBOARD_CARD = 'switchboard';

/** The company's Switchboard; not read on a box without it. */
export function useFleetSwitchboard() {
  const offered = useEditionFeatures().has(SWITCHBOARD_SWITCH);
  const query = useQuery({
    queryKey: FLEET_SWITCHBOARD_KEY,
    queryFn: () => apiFetch<FleetSwitchboard>(FLEET_SWITCHBOARD_PATH),
    enabled: offered,
    refetchInterval: 15_000,
  });
  return { offered, query };
}

/** The Overview's Switchboard pane: the company switch, and how each box
 *  stands. Names and numbers only: no message and no person. */
export function SwitchboardPane() {
  const { query } = useFleetSwitchboard();
  const queryClient = useQueryClient();
  const toast = useToast();
  const turn = useMutation({
    mutationFn: (on: boolean) => apiSend<FleetSwitchboard>(FLEET_SWITCHBOARD_PATH, 'PUT', { on }),
    onSuccess: (view) => queryClient.setQueryData(FLEET_SWITCHBOARD_KEY, view),
    onError: (err) =>
      toast.error(err instanceof Error ? err.message : 'Could not change the switch'),
  });
  const view = query.data;
  return (
    <DetailPane
      icon={<MessagesSquare />}
      title="Switchboard"
      pill={view && <Pill tone={view.on ? 'ok' : 'muted'}>{view.on ? 'On' : 'Off'}</Pill>}
    >
      {!view ? (
        query.isError ? (
          <p className="text-sm text-destructive-ink">Could not read the Switchboard.</p>
        ) : (
          <div className="flex items-center gap-3 text-sm text-muted-foreground">
            <Spinner size={20} /> Loading…
          </div>
        )
      ) : (
        <>
          <Part
            title="Chats between boxes"
            description="People on any linked box find each other by name in Chats, and write to each other directly."
            action={
              <Switch
                checked={view.on}
                disabled={turn.isPending}
                onCheckedChange={(on) => turn.mutate(on)}
                aria-label="Chats between boxes"
              />
            }
          >
            <p className="text-sm text-muted-foreground">
              Messages pass through this box and stay in the chats of the two people. An Admin of a
              box can keep it off in its Settings, Services.
            </p>
          </Part>
          {view.boxes.length > 0 && (
            <Part title="Boxes">
              <ul className="divide-y divide-border" aria-label="Boxes on the Switchboard">
                {view.boxes.map((b) => {
                  const line = switchboardBoxLine(b);
                  return (
                    <li key={b.id} className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">{b.name}</span>
                        <span className="block text-xs text-muted-foreground">
                          {[
                            line.why,
                            b.state === 'in' ? peopleText(b.people) : null,
                            b.waiting > 0 ? `${b.waiting} waiting` : null,
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                        </span>
                      </span>
                      <Pill tone={line.tone}>{line.text}</Pill>
                    </li>
                  );
                })}
              </ul>
            </Part>
          )}
        </>
      )}
    </DetailPane>
  );
}
