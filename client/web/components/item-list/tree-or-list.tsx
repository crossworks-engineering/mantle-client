'use client';

import type { ReactNode } from 'react';
import { useSearchParams } from 'next/navigation';
import { FolderTree, List } from 'lucide-react';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import { useListNav } from '@/lib/use-list-nav';

/** `?list=1` shows a screen's paged list; without it the screen shows its
 *  item tree of folders. */
export function listViewOf(params: Pick<URLSearchParams, 'get'>): boolean {
  return params.get('list') === '1';
}

/**
 * The Folders / List switch of a screen that has both an item tree and a
 * paged list with its own search and filters (events, formulas, contacts,
 * Recall). The choice rides in the URL, so a link or a reload keeps it; the
 * search text (`?q=`) is shared by both. A switch starts the list on page 1.
 */
export function useTreeOrList(): { asList: boolean; toggle: ReactNode } {
  const searchParams = useSearchParams();
  const { go } = useListNav();
  const asList = listViewOf(searchParams);
  const toggle = (
    <ToggleGroup
      type="single"
      value={asList ? 'list' : 'tree'}
      onValueChange={(v) => {
        if (!v || (v === 'list') === asList) return;
        go({ list: v === 'list' ? 1 : null, page: null });
      }}
      aria-label="View"
    >
      <ToggleGroupItem value="tree" aria-label="Folder view">
        <FolderTree />
      </ToggleGroupItem>
      <ToggleGroupItem value="list" aria-label="List view">
        <List />
      </ToggleGroupItem>
    </ToggleGroup>
  );
  return { asList, toggle };
}
