import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ItemSearch } from '@/components/item-list/item-list-header';
import { sharedQuery } from '@/components/shared/shared-queries';
import { KIND_ICONS } from '@/lib/kind-look';
import type { SharedTab } from '@/lib/shared-boxes';
import type { SharedView } from './shared-client';
import { SharedCards, SharedNone, SharedReadState, type SharedRow } from './shared-parts';

/** The type its box's `search` calls each tab. The Apps tab holds every app,
 *  so it filters its own list. */
type SearchTab = Exclude<SharedTab, 'apps'>;
const TYPE_OF: Record<SearchTab, string> = { files: 'file', pages: 'page', notes: 'note' };

/** The search box: it asks the other box once the typing rests. */
export function SharedSearchBox({
  value,
  onSearch,
  placeholder,
}: {
  value: string;
  onSearch: (q: string) => void;
  placeholder: string;
}) {
  const [text, setText] = useState(value);
  const search = useRef(onSearch);
  search.current = onSearch;
  useEffect(() => {
    if (text.trim() === value) return;
    const t = setTimeout(() => search.current(text.trim()), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- typing alone starts a search, not the address it sets
  }, [text]);
  return <ItemSearch value={text} onChange={setText} placeholder={placeholder} />;
}

/** What the other box's own search finds in this workspace, by meaning. */
export function SharedSearchResults(view: SharedView & { tab: SearchTab }) {
  const { at, box, place, tab, go } = view;
  const query = useQuery(
    sharedQuery<SharedRow[]>(at, 'search', { q: place.q, type: TYPE_OF[tab], limit: 50 }),
  );
  if (!query.data) return <SharedReadState query={query} boxName={box.name} />;
  if (query.data.length === 0) return <SharedNone>Nothing found for “{place.q}”.</SharedNone>;
  const Icon = KIND_ICONS[tab];
  return (
    <SharedCards
      rows={query.data}
      glyph={() => <Icon className="size-4" aria-hidden />}
      onOpen={(item) => go({ q: place.q, item })}
    />
  );
}
