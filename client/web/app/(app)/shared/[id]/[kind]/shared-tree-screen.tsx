import type { ComponentProps, ReactNode } from 'react';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import type { TreeKindAdapter } from '@/components/item-tree/kinds/types';
import { useZenMode } from '@/components/layout/zen-mode';
import type { SharedKind } from '@/lib/shared-boxes';
import type { SharedView } from './shared-client';
import { SharedNone } from './shared-parts';
import { SharedSearchResults, isSearchKind } from './shared-search';
import { SharedTree } from './shared-tree';

/** A shared kind as this box's own screen of it is laid out: the tree, and
 *  beside it the open item; else, while there is a search, what the box finds
 *  inside its items; else what to do next. `layout` has the pane sizes of
 *  that own screen, and its id, so the two keep one width. */
export function SharedTreeScreen({
  view,
  kind,
  adapter,
  next,
  layout,
  actions,
  bar,
  children,
}: {
  view: SharedView;
  kind: SharedKind;
  adapter: TreeKindAdapter;
  next: string;
  layout: Omit<ComponentProps<typeof MasterDetail>, 'list' | 'detail'>;
  actions?: ReactNode;
  /** Above the tree. */
  bar?: ReactNode;
  /** The open item. */
  children: (id: string) => ReactNode;
}) {
  const { zen } = useZenMode();
  const { item, q } = view.place;
  return (
    <MasterDetail
      {...layout}
      listCollapsed={zen}
      itemOpen={!!item}
      onBack={() => view.go({})}
      list={
        <div className="flex h-full min-h-0 flex-col">
          {bar}
          <div className="min-h-0 flex-1">
            <SharedTree view={view} kind={kind} adapter={adapter} actions={actions} />
          </div>
        </div>
      }
      detail={
        item ? (
          children(item)
        ) : q && isSearchKind(kind) ? (
          <SharedSearchResults {...view} kind={kind} />
        ) : (
          <SharedNone>{next}</SharedNone>
        )
      }
    />
  );
}
