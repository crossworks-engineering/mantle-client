import dynamic from 'next/dynamic';
import { MeasurePane } from '@mantle/web-ui/ui/measure-pane';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { solidPane, usePageSolid } from '@/app/(app)/pages/page-layout';
import { eventsAdapter } from '@/components/item-tree/kinds/dated';
import {
  drawAdapter,
  formulasAdapter,
  notesAdapter,
  pagesAdapter,
  presentAdapter,
  recallAdapter,
  secretsAdapter,
  tablesAdapter,
} from '@/components/item-tree/kinds/simple';
import type { SharedView } from './shared-client';
import { DrawItem } from './shared-draw';
import { EventItem } from './shared-event';
import { SharedFoldersBar } from './shared-kb';
import { NoteItem, PageItem } from './shared-item';
import { PresentItem } from './shared-present';
import { SecretItem } from './shared-secret';
import { SharedTreeScreen } from './shared-tree-screen';

const loading = () => (
  <div className="flex justify-center p-10">
    <Spinner />
  </div>
);
/** Loaded when one opens, as on their own screens: the grid and the typeset
 *  equations are large. */
const TableItem = dynamic(() => import('./shared-table').then((m) => m.TableItem), {
  ssr: false,
  loading,
});
const FormulaItem = dynamic(() => import('./shared-formula').then((m) => m.FormulaItem), {
  ssr: false,
  loading,
});

const RecallItem = dynamic(() => import('./shared-recall').then((m) => m.RecallItem), {
  ssr: false,
  loading,
});

/** The shared pages, laid out as the Pages screen (pages-client.tsx). */
export function SharedPages(view: SharedView) {
  const [solid] = usePageSolid();
  return (
    <SharedTreeScreen
      view={view}
      kind="pages"
      adapter={pagesAdapter}
      bar={view.workspace.kb && <SharedFoldersBar at={view.at} />}
      next="Select a page to preview."
      layout={{
        id: 'pages-reader',
        defaultListSize: '300px',
        minListSize: '220px',
        maxListSize: '560px',
        minDetailSize: '480px',
        detailFills: true,
      }}
    >
      {(id) => (
        <div className={`h-full min-h-0 ${solidPane(solid)}`} data-testid="page-pane">
          <MeasurePane id="pages-preview" defaultSize="1100px" minSize="480px">
            <div className="h-full min-h-0 overflow-y-auto scrollbar-thin">
              <PageItem key={id} {...view} id={id} />
            </div>
          </MeasurePane>
        </div>
      )}
    </SharedTreeScreen>
  );
}

/** The shared notes, laid out as the Notes screen (notes-client.tsx). */
export function SharedNotes(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="notes"
      adapter={notesAdapter}
      next="Select a note."
      layout={{
        id: 'notes',
        defaultListSize: '380px',
        minListSize: '300px',
        maxListSize: '760px',
        defaultDetailSize: '900px',
        minDetailSize: '480px',
        maxDetailSize: '100%',
      }}
    >
      {(id) => (
        <div className="md:h-full md:overflow-hidden">
          <NoteItem key={id} {...view} id={id} />
        </div>
      )}
    </SharedTreeScreen>
  );
}

/** The shared canvases, laid out as the Present screen (present-client.tsx). */
export function SharedPresents(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="present"
      adapter={presentAdapter}
      next="Select a canvas."
      layout={{ id: 'present', defaultListSize: '360px', detailFills: true }}
    >
      {(id) => <PresentItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}

/** The shared drawings, laid out as the Draw screen (draws-client.tsx). */
export function SharedDraws(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="draw"
      adapter={drawAdapter}
      next="Select a drawing."
      layout={{ id: 'draw', defaultListSize: '360px', detailFills: true }}
    >
      {(id) => <DrawItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}

/** The shared tables, laid out as the Tables screen (tables-shell.tsx). */
export function SharedTables(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="tables"
      adapter={tablesAdapter}
      next="Select a table."
      layout={{
        id: 'tables',
        defaultListSize: '320px',
        minListSize: '260px',
        maxListSize: '520px',
        detailFills: true,
      }}
    >
      {(id) => <TableItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}

/** The shared formulas, laid out as the Formulas screen
 *  (formulas-client.tsx). */
export function SharedFormulas(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="formulas"
      adapter={formulasAdapter}
      next="Select a formula."
      layout={{ id: 'formulas', defaultListSize: '360px' }}
    >
      {(id) => <FormulaItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}

/** The shared events, laid out as the Events screen (events-client.tsx). */
export function SharedEvents(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="events"
      adapter={eventsAdapter}
      next="Select an event."
      layout={{ id: 'events' }}
    >
      {(id) => <EventItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}

/** The shared Recall maps, laid out as the Recall screen
 *  (recall-v2-client.tsx). */
export function SharedRecall(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="recall"
      adapter={recallAdapter}
      next="Select a map."
      layout={{ id: 'recall-v2', detailFills: true }}
    >
      {(id) => <RecallItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}

/** The shared secrets, laid out as the Secrets screen (secrets-client.tsx).
 *  Its box lists them only once an Admin user there lets this box reveal
 *  them. */
export function SharedSecrets(view: SharedView) {
  return (
    <SharedTreeScreen
      view={view}
      kind="secrets"
      adapter={secretsAdapter}
      next="Select a secret."
      layout={{ id: 'secrets' }}
    >
      {(id) => <SecretItem key={id} {...view} id={id} />}
    </SharedTreeScreen>
  );
}
