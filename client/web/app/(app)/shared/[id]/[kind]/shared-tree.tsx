import type { ReactNode } from 'react';
import { ItemTree } from '@/components/item-tree/item-tree';
import { sharedSource } from '@/components/item-tree/tree-api';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import type { TreeKindAdapter } from '@/components/item-tree/kinds/types';
import type { SharedKind } from '@/lib/shared-boxes';
import type { SharedView } from './shared-client';

/** The list column of a shared screen: this box's own item tree, with its
 *  views, sorts, tags and search, read from the other box. */
export function SharedTree({
  view: { at, place, go },
  kind,
  adapter,
  actions,
  files,
}: {
  view: SharedView;
  kind: SharedKind;
  adapter: TreeKindAdapter;
  actions?: ReactNode;
  /** The Files tree: a folder opens beside it. */
  files?: { selected: string | null; reveal: string | null };
}) {
  const [q, setQ] = useTreeSearch();
  return (
    <aside className="flex h-full min-h-0 flex-col">
      <ItemTree
        kind={kind}
        source={sharedSource(at)}
        mode="read"
        adapter={adapter}
        actions={actions}
        selectedItemId={place.item}
        query={q}
        onQueryChange={setQ}
        searchPlaceholder={`Find ${adapter.noun.many} and folders by name…`}
        onOpenItem={(item, where) => go({ item: item.id, folder: files ? where.folderId : null })}
        {...(files
          ? {
              rootLabel: `All ${adapter.noun.many}`,
              selectedFolderPath: files.selected,
              revealPath: files.reveal,
              onOpenFolder: (f) => go({ folder: f?.id ?? null }),
            }
          : {})}
      />
    </aside>
  );
}
