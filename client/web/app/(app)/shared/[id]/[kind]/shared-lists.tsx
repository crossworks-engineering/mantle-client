import type { ReactNode } from 'react';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { MeasurePane } from '@mantle/web-ui/ui/measure-pane';
import { solidPane, usePageSolid } from '@/app/(app)/pages/page-layout';
import { notesAdapter, pagesAdapter, presentAdapter } from '@/components/item-tree/kinds/simple';
import { useZenMode } from '@/components/layout/zen-mode';
import type { SharedView } from './shared-client';
import { SharedFoldersBar } from './shared-kb';
import { NoteItem, PageItem } from './shared-item';
import { PresentItem } from './shared-present';
import { SharedNone } from './shared-parts';
import { SharedSearchResults } from './shared-search';
import { SharedTree } from './shared-tree';

/** The pane beside the tree: the open item; else, while there is a search,
 *  what the box finds inside its items; else what to do next. */
function Beside({
  view,
  kind,
  children,
}: {
  view: SharedView;
  kind: keyof typeof NEXT;
  children: ReactNode;
}) {
  if (view.place.item) return children;
  if (view.place.q) return <SharedSearchResults {...view} kind={kind} />;
  return <SharedNone>{NEXT[kind]}</SharedNone>;
}
const NEXT = {
  pages: 'Select a page to preview.',
  notes: 'Select a note.',
  present: 'Select a canvas.',
};

/** The shared pages, laid out as the Pages screen (pages-client.tsx), with
 *  its panes' own sizes. */
export function SharedPages(view: SharedView) {
  const { zen } = useZenMode();
  const [solid] = usePageSolid();
  const id = view.place.item;
  return (
    <MasterDetail
      id="pages-reader"
      defaultListSize="300px"
      minListSize="220px"
      maxListSize="560px"
      minDetailSize="480px"
      detailFills
      listCollapsed={zen}
      itemOpen={!!id}
      onBack={() => view.go({})}
      list={
        <div className="flex h-full min-h-0 flex-col">
          {view.workspace.kb && <SharedFoldersBar at={view.at} />}
          <div className="min-h-0 flex-1">
            <SharedTree view={view} kind="pages" adapter={pagesAdapter} />
          </div>
        </div>
      }
      detail={
        <div className={`h-full min-h-0 ${id ? solidPane(solid) : ''}`} data-testid="page-pane">
          <Beside view={view} kind="pages">
            <MeasurePane id="pages-preview" defaultSize="1100px" minSize="480px">
              <div className="h-full min-h-0 overflow-y-auto scrollbar-thin">
                <PageItem key={id} {...view} id={id!} />
              </div>
            </MeasurePane>
          </Beside>
        </div>
      }
    />
  );
}

/** The shared notes, laid out as the Notes screen (notes-client.tsx). */
export function SharedNotes(view: SharedView) {
  const { zen } = useZenMode();
  const id = view.place.item;
  return (
    <MasterDetail
      id="notes"
      defaultListSize="380px"
      minListSize="300px"
      maxListSize="760px"
      defaultDetailSize="900px"
      minDetailSize="480px"
      maxDetailSize="100%"
      listCollapsed={zen}
      itemOpen={!!id}
      onBack={() => view.go({})}
      list={<SharedTree view={view} kind="notes" adapter={notesAdapter} />}
      detail={
        <div className="md:h-full md:overflow-hidden">
          <Beside view={view} kind="notes">
            <NoteItem key={id} {...view} id={id!} />
          </Beside>
        </div>
      }
    />
  );
}

/** The shared canvases, laid out as the Present screen (present-client.tsx). */
export function SharedPresents(view: SharedView) {
  const { zen } = useZenMode();
  const id = view.place.item;
  return (
    <MasterDetail
      id="present"
      defaultListSize="360px"
      detailFills
      listCollapsed={zen}
      itemOpen={!!id}
      onBack={() => view.go({})}
      list={<SharedTree view={view} kind="present" adapter={presentAdapter} />}
      detail={
        <Beside view={view} kind="present">
          <PresentItem key={id} {...view} id={id!} />
        </Beside>
      }
    />
  );
}
