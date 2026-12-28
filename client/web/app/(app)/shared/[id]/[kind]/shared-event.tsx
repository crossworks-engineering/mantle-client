import { useQuery } from '@tanstack/react-query';
import { CalendarClock } from 'lucide-react';
import type { EventRow } from '@mantle/client-types';
import { EventBody, calendarTool } from '@/app/(app)/events/event-detail';
import { ItemHeader } from '@/components/layout/item-header';
import { sharedQuery } from '@/components/shared/shared-queries';
import type { ItemProps } from './shared-item';
import { SharedReadState } from './shared-parts';

/** One shared event, read only, as the Events screen shows its own. */
export function EventItem({ at, box, id }: ItemProps) {
  const query = useQuery(sharedQuery<EventRow>(at, 'event_get', { id }));
  const event = query.data;
  if (!event) return <SharedReadState query={query} boxName={box.name} />;
  return (
    <div>
      <ItemHeader
        sticky
        section="Events"
        visual={<CalendarClock className="size-4 text-primary-ink" aria-hidden />}
        title={event.title}
        tools={calendarTool(event)}
        info={{ tags: event.tags }}
        infoLabel="About this event"
      />
      <EventBody event={event} />
    </div>
  );
}
