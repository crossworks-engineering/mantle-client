import { useQuery } from '@tanstack/react-query';
import { ItemHeader } from '@/components/layout/item-header';
import { sharedQuery } from '@/components/shared/shared-queries';
import { KIND_ICONS } from '@/lib/kind-look';
import type { SharedKind } from '@/lib/shared-boxes';
import type { SharedView } from './shared-client';
import { SharedCards, SharedNone, SharedReadState, type SharedRow } from './shared-parts';

/** The type its box's `search` calls each kind. Apps have no search inside:
 *  their screen filters its own list. Nor have Recall maps: an agent finds
 *  one by its line, a person by its name. */
export type SearchKind = Exclude<SharedKind, 'apps' | 'recall' | 'secrets'>;
const TYPE_OF: Record<SearchKind, string> = {
  files: 'file',
  pages: 'page',
  notes: 'note',
  draw: 'draw',
  present: 'present',
  tables: 'table',
  formulas: 'formula',
  tasks: 'task',
  events: 'event',
};
const NOUN: Record<SearchKind, string> = {
  files: 'files',
  pages: 'pages',
  notes: 'notes',
  draw: 'drawings',
  present: 'canvases',
  tables: 'tables',
  formulas: 'formulas',
  tasks: 'tasks',
  events: 'events',
};

export const isSearchKind = (kind: SharedKind): kind is SearchKind => kind in TYPE_OF;

/** What the other box's own search finds inside this workspace's items, by
 *  meaning. The tree beside it matches names. */
export function SharedSearchResults({
  at,
  box,
  place: { q },
  go,
  kind,
}: SharedView & { kind: SearchKind }) {
  const query = useQuery(
    sharedQuery<SharedRow[]>(at, 'search', { q, type: TYPE_OF[kind], limit: 50 }),
  );
  const Icon = KIND_ICONS[kind];
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ItemHeader
        title={`Found inside the ${NOUN[kind]}: “${q}”`}
        info={{ description: 'Ranked by meaning across names, summaries and content.' }}
        focus={false}
      />
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {!query.data ? (
          <SharedReadState query={query} boxName={box.name} />
        ) : query.data.length === 0 ? (
          <SharedNone>Nothing found for “{q}”.</SharedNone>
        ) : (
          <SharedCards
            rows={query.data}
            glyph={() => <Icon className="size-4" aria-hidden />}
            onOpen={(item) => go({ item })}
          />
        )}
      </div>
    </div>
  );
}
