import { useMemo, useState } from 'react';
import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { Loader2, Table2 } from 'lucide-react';
import {
  ensureTableDoc,
  type AggregateKind,
  type Column,
  type Row,
} from '@mantle/content-core/table-model';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { Button } from '@mantle/web-ui/ui/button';
import { ItemHeader } from '@/components/layout/item-header';
import { SurfaceErrorBoundary } from '@mantle/web-ui/ui/error-boundary';
import { sharedRead } from '@/components/shared/shared-queries';
import { TabBar } from '@/components/table-grid/tab-bar';
import { TableGrid } from '@/components/table-grid/table-grid';
import type { ItemProps } from './shared-item';
import { SharedReadState } from './shared-parts';

/** The box's `table_get` with `grid`: one tab as it is stored, a page of its
 *  rows. */
type Grid = {
  title: string;
  icon: string | null;
  tags: string[];
  summary: string | null;
  updated_at: string;
  tabs: { id: string; name: string; rows: number }[];
  tab_id: string | null;
  columns: Column[];
  aggregates: Record<string, AggregateKind>;
  rows: Row[];
  total_rows: number;
};

/** The most rows a page of it holds. */
const PAGE = 1000;
const noChange = () => {};

/** One shared table, read only, in the grid of the Tables screen
 *  (table-detail-client.tsx): its tabs, its formats and its formulas. */
export function TableItem({ at, box, id }: ItemProps) {
  const [tab, setTab] = useState<string>();
  const query = useInfiniteQuery({
    queryKey: ['shared', at.box, at.ws, 'table', id, tab ?? null],
    queryFn: ({ pageParam }) =>
      sharedRead<Grid>(at, 'table_get', {
        id,
        grid: true,
        ...(tab ? { tab } : {}),
        offset: pageParam,
        limit: PAGE,
      }),
    initialPageParam: 0,
    getNextPageParam: (last, _pages, from) => {
      const next = from + last.rows.length;
      return last.rows.length > 0 && next < last.total_rows ? next : undefined;
    },
    // The tab before stays on screen while the next one loads.
    placeholderData: keepPreviousData,
    retry: false,
  });
  const pages = query.data?.pages;
  const doc = useMemo(() => {
    if (!pages) return null;
    const { columns, aggregates } = pages[0]!;
    const rows = pages.flatMap((p) => p.rows);
    // The grid counts the rows it has, so a sum of some of them would be
    // wrong: it shows once all are here.
    const all = rows.length >= pages[0]!.total_rows;
    return ensureTableDoc({ columns, rows, ...(all ? { aggregates } : {}) });
  }, [pages]);
  if (!pages || !doc) return <SharedReadState query={query} boxName={box.name} />;
  const table = pages[0]!;
  const active = table.tab_id ?? undefined;
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ItemHeader
        section="Tables"
        visual={table.icon ?? <Table2 className="size-4" aria-hidden />}
        title={table.title}
        info={{
          description: table.summary,
          tags: table.tags,
          rows: [
            { label: 'Rows', value: table.total_rows.toLocaleString() },
            { label: 'Updated', value: formatDateTime(table.updated_at) },
          ],
        }}
        infoLabel="About this table"
      />
      {table.tabs.length > 0 && (
        <TabBar
          tabs={table.tabs}
          activeTab={active}
          switching={query.isPlaceholderData}
          readOnly
          onSwitch={setTab}
        />
      )}
      {doc.rows.length < table.total_rows && (
        <div className="flex items-center justify-between gap-3 border-b border-border bg-accent px-3 py-1.5 text-xs text-accent-foreground">
          <span>
            Large table: showing {doc.rows.length.toLocaleString()} of{' '}
            {table.total_rows.toLocaleString()} rows.
          </span>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void query.fetchNextPage()}
            disabled={query.isFetchingNextPage}
          >
            {query.isFetchingNextPage && <Loader2 className="animate-spin" aria-hidden />}
            Load more rows
          </Button>
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-hidden">
        <SurfaceErrorBoundary label="this table" resetKeys={[id, active]}>
          <TableGrid key={active} doc={doc} onChange={noChange} readOnly />
        </SurfaceErrorBoundary>
      </div>
    </div>
  );
}
