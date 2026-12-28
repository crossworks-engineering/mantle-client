import type { ReactNode } from 'react';
import type { UseQueryResult } from '@tanstack/react-query';
import { ApiError } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { ListCard, ListCardMeta, ListCardTitle } from '@mantle/web-ui/ui/list-card';
import { formatDate } from '@mantle/web-ui/lib/format-datetime';

/** A read of the box while it runs, or when it failed. */
export function SharedReadState({
  query,
  boxName,
}: {
  query: Pick<UseQueryResult<unknown>, 'isError' | 'error' | 'refetch'>;
  boxName: string;
}) {
  if (!query.isError) {
    return (
      <div className="flex justify-center p-10">
        <Spinner />
      </div>
    );
  }
  const why = query.error instanceof ApiError ? query.error.message : null;
  // How a box from before this screen's read refuses it.
  const old = why?.includes('is not a parameter of this tool');
  return (
    <div className="space-y-3 p-10 text-center text-sm text-muted-foreground">
      <p>
        {old
          ? `${boxName} runs a version that cannot show this here yet. Ask its Admin to update it.`
          : `Could not read this from ${boxName}.${why ? ` ${why}` : ''}`}
      </p>
      <Button variant="outline" size="sm" onClick={() => void query.refetch()}>
        Try again
      </Button>
    </div>
  );
}

/** One line where a list would be. */
export function SharedNone({ children }: { children: ReactNode }) {
  return <p className="px-6 py-10 text-center text-sm text-muted-foreground">{children}</p>;
}

export type SharedRow = {
  id: string;
  title: string;
  summary?: string | null;
  icon?: string | null;
  updatedAt?: string;
};

/** A list of items as cards: a title, its summary, when it changed. */
export function SharedCards({
  rows,
  glyph,
  onOpen,
}: {
  rows: readonly SharedRow[];
  glyph: (row: SharedRow) => ReactNode;
  onOpen: (id: string) => void;
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(18rem,1fr))] gap-2 p-4">
      {rows.map((r) => (
        <li key={r.id} className="flex">
          <ListCard onClick={() => onOpen(r.id)} className="flex h-full items-start gap-2.5">
            <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-muted-foreground">
              {glyph(r)}
            </span>
            <span className="min-w-0 flex-1">
              <ListCardTitle>{r.title || 'Untitled'}</ListCardTitle>
              {r.summary && (
                <span className="mt-0.5 line-clamp-2 text-xs text-muted-foreground">
                  {r.summary}
                </span>
              )}
              {r.updatedAt && <ListCardMeta>{formatDate(r.updatedAt)}</ListCardMeta>}
            </span>
          </ListCard>
        </li>
      ))}
    </ul>
  );
}
