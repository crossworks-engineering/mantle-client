'use client';

import { useItemAddress } from '@/components/layout/use-item-address';
import { useZenMode } from '@/components/layout/zen-mode';
import { useEffect, useState, useTransition } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Plus } from 'lucide-react';
import { useRealtime } from '@/components/realtime/use-realtime';
import { FormShell } from '@mantle/web-ui/ui/form-shell';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { useToast } from '@mantle/web-ui/ui/toast';
import { EventForm, emptyEventForm, type EventPayload } from './event-form';
import { EventDetail, type EventRow } from './event-detail';
import { useSurfaceAssist } from '@/components/assistant/use-surface-assist';
import { ItemTree } from '@/components/item-tree/item-tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { eventsAdapter } from '@/components/item-tree/kinds/dated';
import { treeKey } from '@/components/item-tree/tree-api';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import { play } from '@/lib/sounds/play';

/** `in`: "New event inside" a tree folder, where it goes once saved. */
type Selection = { mode: 'create'; in?: TreeFolder } | { mode: 'view'; id: string } | null;

export function EventsClient() {
  // Maximise from the item header collapses the list.
  const { zen } = useZenMode();
  const queryClient = useQueryClient();
  const toast = useToast();

  // The item tree of events and folders (docs/folder-tree.md). It lists
  // every event by start.
  const [treeQuery, setTreeQuery] = useTreeSearch();

  // null = nothing open: the tree opens nothing by itself.
  const [sel, setSel] = useState<Selection>(null);
  // The event in the address (`/events/<id>`, `?edit=1` to edit): copy it to
  // share it. Picking an event opens its address.
  const address = useItemAddress('events');
  useEffect(() => {
    if (address.id) setSel({ mode: 'view', id: address.id });
  }, [address.id]);
  const view = (id: string) => {
    setSel({ mode: 'view', id });
    if (id !== address.id || address.editing) address.open(id);
  };
  const { fileNew, confirm: fileConfirm } = useFileNewItem('events', 'event');

  // The tree's rows are not events, so the open one is fetched on its own
  // (the same call and key as the /events/[id] deep link).
  const openEventId = sel?.mode === 'view' ? sel.id : null;
  const openEventQuery = useQuery({
    queryKey: ['events', openEventId],
    queryFn: () => apiFetch<{ event: EventRow }>(`/api/events/${openEventId}`).then((r) => r.event),
    enabled: !!openEventId,
  });

  // Local working copy of the open event, so mutations update optimistically;
  // seeded from the query and reconciled whenever the server data changes
  // (incl. a mutation's invalidate).
  const [events, setEvents] = useState<EventRow[]>([]);
  useEffect(() => {
    setEvents(openEventQuery.data ? [openEventQuery.data] : []);
  }, [openEventQuery.data]);

  const [pending, startTransition] = useTransition();

  // Live db-watch: Saskia adds an event / a reminder edit / another tab → refetch.
  useRealtime(['event'], () => {
    void queryClient.invalidateQueries({ queryKey: ['events'] });
  });

  const selected = sel?.mode === 'view' ? (events.find((e) => e.id === sel.id) ?? null) : null;

  // Pin the open event. Same shape as the /events/[id] deep link, which pins
  // the same ref — whichever route you arrived by, "this event" is the same
  // thing, and only one of the two is ever mounted.
  useSurfaceAssist({
    node: selected
      ? { id: selected.id, kind: 'event', label: selected.title || 'Untitled event' }
      : null,
  });

  const createEvent = async (payload: EventPayload) => {
    const fileIn = sel?.mode === 'create' ? sel.in : undefined;
    let event: EventRow;
    try {
      ({ event } = await apiSend<{ event: EventRow }>('/api/events', 'POST', payload));
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return; // already bounced to /login
      play('danger');
      toast.error(e instanceof Error ? e.message : 'Could not save event');
      return;
    }
    setEvents((p) => [event, ...p]);
    // Seed the by-id fetch so the tree's detail opens without a round trip.
    queryClient.setQueryData(['events', event.id], event);
    view(event.id);
    if (fileIn) void fileNew(event.id, fileIn);
    play('success');
    toast.success(`Saved “${event.title}”`);
    startTransition(async () => {
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    });
    void queryClient.invalidateQueries({ queryKey: treeKey('events') });
  };

  const onUpdated = (e: EventRow) => {
    setEvents((p) => p.map((x) => (x.id === e.id ? e : x)));
    startTransition(async () => {
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    });
    void queryClient.invalidateQueries({ queryKey: treeKey('events') });
  };

  const onDeleted = (id: string) => {
    setEvents((p) => p.filter((e) => e.id !== id));
    if (address.id === id) address.close();
    setSel(null);
    startTransition(async () => {
      await queryClient.invalidateQueries({ queryKey: ['events'] });
    });
    void queryClient.invalidateQueries({ queryKey: treeKey('events') });
  };

  // ONE detail pane for all three states, exactly as /tasks does it, so the
  // create form and the read view sit on the same surface at the same width.
  const detailPane =
    sel?.mode === 'create' ? (
      <div className="p-6">
        {/* §6c: boxed, left-aligned card. It used to be `mx-auto max-w-2xl`,
            which centred a form in a pane that is now draggable — the composer
            drifted away from the list it belongs to as the pane grew. */}
        <FormShell>
          <div className="flex items-center gap-2">
            <CalendarClock className="size-5 text-primary-ink" aria-hidden />
            <h2 className="text-lg font-semibold">
              {sel.in ? `New event in “${sel.in.name}”` : 'New event'}
            </h2>
          </div>
          <EventForm
            initial={emptyEventForm()}
            submitLabel="Save event"
            submitting={pending}
            onSubmit={createEvent}
            onCancel={() => setSel(null)}
          />
        </FormShell>
      </div>
    ) : selected ? (
      <EventDetail
        key={selected.id}
        event={selected}
        onUpdated={onUpdated}
        onDeleted={() => onDeleted(selected.id)}
        editing={address.id === selected.id && address.editing}
        onEditingChange={(on) => address.open(selected.id, on)}
      />
    ) : openEventId && openEventQuery.isPending ? (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    ) : (
      <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
        Select an event, or add a new one.
      </div>
    );

  return (
    <MasterDetail
      id="events"
      listCollapsed={zen}
      list={
        <aside className="flex h-full flex-col bg-muted/20">
          {fileConfirm}
          <ItemTree
            kind="events"
            adapter={eventsAdapter}
            selectedItemId={sel?.mode === 'view' ? sel.id : null}
            query={treeQuery}
            onQueryChange={setTreeQuery}
            searchPlaceholder="Search events and folders…"
            newItemInFolder={{
              label: 'event',
              onCreate: (f) => setSel({ mode: 'create', in: f }),
            }}
            actions={
              <Button type="button" size="sm" onClick={() => setSel({ mode: 'create' })}>
                <Plus /> New
              </Button>
            }
            onOpenItem={(item) => view(item.id)}
          />
        </aside>
      }
      detail={detailPane}
    />
  );
}
