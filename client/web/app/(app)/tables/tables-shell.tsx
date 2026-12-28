'use client';

import { useItemAddress } from '@/components/layout/use-item-address';
import { useZenMode } from '@/components/layout/zen-mode';
import { itemAccess } from '@/lib/item-access';
import { useRememberLastOpened } from '@/components/last-opened/last-opened';
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Loader2, PanelLeftClose, PanelLeftOpen, Plus, Table2, Trash2, Upload } from 'lucide-react';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useRealtime } from '@/components/realtime/use-realtime';
import { useRefreshPace } from '@/components/realtime/use-refresh-pace';
import { SetPageTitle } from '@/components/layout/page-title';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
import { parseFlag, serialiseFlag, usePersistedState } from '@/lib/use-persisted-state';
import { useToast } from '@mantle/web-ui/ui/toast';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@mantle/web-ui/ui/alert-dialog';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { NewButton } from '@/components/item-list/item-list-header';
import { useIsAdminUser } from '@/components/workspaces/use-shell-workspaces';
import { DropdownMenuItem } from '@mantle/web-ui/ui/dropdown-menu';
import { ItemTree } from '@/components/item-tree/item-tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { tablesAdapter } from '@/components/item-tree/kinds/simple';
import { treeKey } from '@/components/item-tree/tree-api';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import dynamic from 'next/dynamic';
import { PaneLoading } from '@/components/layout/pane-loading';
import { TableImportDialog } from './table-import-dialog';
import type { TableDetail, TableRow } from '@mantle/content-core/table-model';

// The grid carries the formula engine (mathjs, about 600 KB): it loads when
// a table opens, not with the folder list.
const TableDetailClient = dynamic(
  () => import('./[id]/table-detail-client').then((m) => m.TableDetailClient),
  { ssr: false, loading: PaneLoading },
);

export function TablesShell() {
  // Maximise from the item header collapses the list too.
  const { zen } = useZenMode();
  const queryClient = useQueryClient();
  const toast = useToast();
  // Import into an existing table is a route only an Admin user may call
  // (W6b), so the New table dialog offers it to them alone. Import on this
  // list makes a new table, and any member may.
  const isAdminUser = useIsAdminUser();

  // The item tree of tables and folders (docs/folder-tree.md).
  const [treeQuery, setTreeQuery] = useTreeSearch();

  // The full selected table (grid + draft), a separate fetch since tree rows
  // are summaries. The table in the address (`/tables/<id>`); an old
  // `?selected=` link moves there.
  const address = useItemAddress('tables', 'selected');
  const selectedId = address.id;
  const selectedTableQuery = useQuery({
    queryKey: ['tables', selectedId],
    queryFn: () =>
      apiFetch<{ table: TableDetail }>(`/api/tables/${selectedId}`).then((r) => r.table),
    enabled: !!selectedId,
    placeholderData: (prev) => prev,
    // The editor seeds its draft etag (draftRev) from this data once, but
    // autosaves advance the server rev without touching this cache entry — a
    // cached table is stale the moment it has been edited. With the global
    // 30s staleTime, reselecting a just-edited table would seed the stale rev
    // with NO refetch and the first autosave would 409 ("changed elsewhere")
    // + reload the draft over live edits. Always revalidate, and gate the
    // editor mount on the fresh response (isFetchedAfterMount) below.
    //
    // refetchOnMount:'always' only covers observer SUBSCRIBE; switching
    // selectedId is a key change on a mounted observer, where TanStack fetches
    // only if stale (shouldFetchOptionally) — with the global 30s staleTime a
    // re-selected table issued NO fetch and isFetchedAfterMount never flipped,
    // wedging the spinner forever. staleTime:0 makes every selection revalidate.
    staleTime: 0,
    refetchOnMount: 'always',
  });
  const selectedTable: TableDetail | null =
    selectedTableQuery.data?.id === selectedId ? selectedTableQuery.data : null;
  // Tables opens on this table next time (lib/last-opened.ts): one the user
  // picked and that loaded.
  useRememberLastOpened('tables', selectedTable ? selectedTable.id : null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [creating, setCreating] = useState(false);
  // "New table inside" a tree folder: where it goes.
  const [createIn, setCreateIn] = useState<TreeFolder | null>(null);
  const { fileNew, confirm: fileConfirm } = useFileNewItem('tables', 'table');
  const [importOpen, setImportOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Pick<TableRow, 'id' | 'title'> | null>(null);

  // The list's collapse, restored after hydration. The effect below already
  // kept this out of the first render; what it did NOT do is guard the access —
  // reading or writing localStorage THROWS in a browser set to block site data,
  // and neither call site was in a try. Same hook as every other persisted
  // preference now, which owns both halves.
  const [collapsed, setCollapse] = usePersistedState(
    'tables.listCollapsed',
    false,
    parseFlag,
    serialiseFlag,
  );

  // Which table is mid-open. Selecting is a server round-trip (the full grid is
  // loaded SSR), so without a cue the click feels dead for a beat. Set on click,
  // cleared once the new selection lands.
  const [pendingId, setPendingId] = useState<string | null>(null);
  useEffect(() => {
    setPendingId(null);
  }, [selectedId]);
  const selectTable = (id: string) => {
    if (id === selectedId) return;
    setPendingId(id);
    address.open(id);
  };

  // The WIDTH is `MasterDetail`'s now, under `master-detail:tables`.

  const changed = useRefreshPace(() => {
    void queryClient.invalidateQueries({ queryKey: ['tables'] });
  });
  useRealtime(['table'], changed);

  const openCreate = (folder: TreeFolder | null = null) => {
    setNewTitle('');
    setCreateIn(folder);
    setCreateOpen(true);
  };

  function refreshLists() {
    void queryClient.invalidateQueries({ queryKey: treeKey('tables') });
    return queryClient.invalidateQueries({ queryKey: ['tables'] });
  }

  // A table just made, by New table or Import: refresh the lists and open it.
  async function openNewTable(id: string) {
    await refreshLists();
    address.open(id);
  }

  async function createTable() {
    const title = newTitle.trim();
    if (!title) return;
    setCreating(true);
    try {
      const { table } = await apiSend<{ table: TableDetail }>('/api/tables', 'POST', { title });
      setCreateOpen(false);
      if (createIn) await fileNew(table.id, createIn);
      await openNewTable(table.id);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      toast.error('Could not create table');
      return;
    } finally {
      setCreating(false);
    }
  }

  const confirmDelete = useCallback(async () => {
    if (!deleteTarget) return;
    try {
      await apiSend(`/api/tables/${deleteTarget.id}`, 'DELETE');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      toast.error('Could not delete table');
      return;
    }
    toast.success('Table deleted');
    const wasSelected = deleteTarget.id === selectedId;
    setDeleteTarget(null);
    void queryClient.invalidateQueries({ queryKey: treeKey('tables') });
    await queryClient.invalidateQueries({ queryKey: ['tables'] });
    if (wasSelected) address.close();
  }, [deleteTarget, selectedId, address, queryClient, toast]);

  // New, Import, and the collapse toggle (the rail brings the list back),
  // above the tree.
  const listActions = (
    <>
      <NewButton onClick={() => openCreate()} />
      {/* Icon only: with the word the row overflows a 320px list and clips
          the collapse toggle. So the dock's line (spreadsheetHint) names it
          by what shows: the upload button next to New. */}
      <Button
        variant="outline"
        size="icon"
        onClick={() => setImportOpen(true)}
        aria-label="Import a table"
        title="Import a spreadsheet as a new table"
      >
        <Upload />
      </Button>
      <Button
        size="icon"
        variant="ghost"
        className="size-9 shrink-0 text-muted-foreground"
        onClick={() => setCollapse(true)}
        aria-label="Collapse list"
        title="Collapse"
      >
        <PanelLeftClose />
      </Button>
    </>
  );

  return (
    <div className="flex h-full min-h-0">
      {/* The collapsed rail sits OUTSIDE the panel group. It is the only way
          back from a collapsed list, and a control rendered inside a zero-width
          panel cannot be clicked. */}
      {collapsed && (
        <div className="flex h-full w-11 shrink-0 flex-col items-center gap-1 border-r border-border py-2">
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            onClick={() => setCollapse(false)}
            aria-label="Show table list"
            title="Show tables"
          >
            <PanelLeftOpen />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            onClick={() => openCreate()}
            aria-label="New table"
            title="New table"
          >
            <Plus />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className="size-8"
            onClick={() => setImportOpen(true)}
            aria-label="Import a table"
            title="Import a spreadsheet as a new table"
          >
            <Upload />
          </Button>
        </div>
      )}

      <MasterDetail
        id="tables"
        className="min-w-0 flex-1"
        // The screen's old hand-rolled clamps, so the column lands and stops
        // where it always did. Only the minimum moved: at 220px the row of
        // actions leaves the search box about 8px.
        defaultListSize="320px"
        minListSize="260px"
        maxListSize="520px"
        // The detail is a DATA GRID, not a measure of reading text: the 672px
        // default would cap a spreadsheet and park an empty spacer beside it.
        detailFills
        // The existing collapse toggle. The list COLLAPSES rather than
        // unmounting, so the search box, scroll position and page survive the
        // round trip — see the prop's note in master-detail.tsx.
        listCollapsed={collapsed || zen}
        itemOpen={!!address.id}
        onBack={address.close}
        list={
          <aside className="flex h-full flex-col">
            <ItemTree
              kind="tables"
              adapter={tablesAdapter}
              selectedItemId={pendingId ?? selectedId}
              query={treeQuery}
              onQueryChange={setTreeQuery}
              searchPlaceholder="Find tables and folders by name…"
              newItemInFolder={{
                label: 'table',
                icon: Table2,
                onCreate: (f) => openCreate(f),
              }}
              actions={listActions}
              onOpenItem={(item) => selectTable(item.id)}
              itemActions={(item) =>
                itemAccess(item).manage ? (
                  <DropdownMenuItem
                    className="text-destructive-ink focus:text-destructive-ink"
                    onSelect={() => setDeleteTarget({ id: item.id, title: item.title })}
                  >
                    <Trash2 />
                    Delete…
                  </DropdownMenuItem>
                ) : null
              }
              // A share or a move changes the level the open item is read
              // at: its header badge and client thread follow.
              onChanged={() => void queryClient.invalidateQueries({ queryKey: ['tables'] })}
            />
          </aside>
        }
        // The editor brings its own sticky toolbar above a scrolling grid, so
        // it keeps its own scroller. `h-full overflow-hidden` means the pane's
        // scroller can never overflow, so only one bar is ever painted.
        detail={
          <div className="relative h-full overflow-hidden">
            {selectedTable && selectedTableQuery.isFetchedAfterMount ? (
              <TableDetailClient key={selectedTable.id} initial={selectedTable} />
            ) : selectedId && selectedTableQuery.isError ? (
              <>
                <SetPageTitle title="Tables" />
                <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center text-sm">
                  <p className="text-muted-foreground">
                    {selectedTableQuery.error instanceof Error
                      ? selectedTableQuery.error.message
                      : 'Failed to load table.'}
                  </p>
                  <Button variant="outline" size="sm" onClick={() => selectedTableQuery.refetch()}>
                    Retry
                  </Button>
                </div>
              </>
            ) : selectedId ? (
              <>
                <SetPageTitle title="Tables" />
                <div className="flex h-full items-center justify-center">
                  <Spinner />
                </div>
              </>
            ) : (
              <>
                <SetPageTitle title="Tables" />
                <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
                  Select a table.
                </div>
              </>
            )}
            {pendingId && (
              <div className="absolute inset-0 z-20 flex items-center justify-center bg-background/60 backdrop-blur-[1px]">
                <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" aria-hidden /> Loading table…
                </span>
              </div>
            )}
          </div>
        }
      />

      {/* Create dialog */}
      {fileConfirm}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{createIn ? `New table in “${createIn.name}”` : 'New table'}</DialogTitle>
            <DialogDescription>
              {isAdminUser
                ? 'Give it a name. You can add columns and import a spreadsheet in the editor.'
                : 'Give it a name. You can add columns in the editor.'}
            </DialogDescription>
          </DialogHeader>
          <Input
            autoFocus
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="e.g. Stock list"
            onKeyDown={(e) => {
              if (e.key === 'Enter') void createTable();
            }}
          />
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <SubmitButton
              onClick={() => void createTable()}
              pending={creating}
              disabled={!newTitle.trim()}
            >
              Create table
            </SubmitButton>
          </div>
        </DialogContent>
      </Dialog>

      <TableImportDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        onImported={(table) => void openNewTable(table.id)}
        onMayLand={() => void refreshLists()}
      />

      {/* Delete confirm */}
      <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              This permanently removes the table and its index entries. This can’t be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void confirmDelete()}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
