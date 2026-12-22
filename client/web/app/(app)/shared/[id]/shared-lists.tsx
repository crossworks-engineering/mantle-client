import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { FileText, StickyNote } from 'lucide-react';
import { sharedQuery } from '@/components/shared/shared-queries';
import type { SharedView } from './shared-client';
import { SharedCards, SharedNone, SharedReadState, type SharedRow } from './shared-parts';

/** The most rows the box lists at once (its page_list and note_list). */
const LIST_LIMIT = 500;

/** The workspace's pages or notes, newest first, as cards. */
function SharedList({
  view,
  tool,
  kind,
  glyph,
}: {
  view: SharedView;
  tool: 'page_list' | 'note_list';
  kind: 'pages' | 'notes';
  glyph: (row: SharedRow) => ReactNode;
}) {
  const query = useQuery(sharedQuery<SharedRow[]>(view.at, tool));
  if (!query.data) return <SharedReadState query={query} boxName={view.box.name} />;
  if (query.data.length === 0) return <SharedNone>No {kind} in this workspace.</SharedNone>;
  return (
    <>
      <SharedCards rows={query.data} glyph={glyph} onOpen={(item) => view.go({ item })} />
      {query.data.length >= LIST_LIMIT && (
        <SharedNone>
          These are the newest {LIST_LIMIT} {kind}. Search finds the others.
        </SharedNone>
      )}
    </>
  );
}

/** A page's own emoji, or the page icon (also for a named icon). */
const pageGlyph = ({ icon }: SharedRow) =>
  icon && !icon.includes(':') ? icon : <FileText className="size-4" aria-hidden />;

export const SharedPages = (view: SharedView) => (
  <SharedList view={view} tool="page_list" kind="pages" glyph={pageGlyph} />
);

export const SharedNotes = (view: SharedView) => (
  <SharedList
    view={view}
    tool="note_list"
    kind="notes"
    glyph={() => <StickyNote className="size-4" aria-hidden />}
  />
);
