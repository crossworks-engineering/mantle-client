'use client';

import { useRememberLastOpened } from '@/components/last-opened/last-opened';
import dynamic from 'next/dynamic';
import { PaneLoading } from '@/components/layout/pane-loading';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { revealInFolds } from '@mantle/share-ui/heading-fold-dom';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRouteParams } from '@/lib/route-params';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/react';
import { Trash2 } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { cn } from '@mantle/web-ui/lib/utils';
import { DropdownMenuItem } from '@mantle/web-ui/ui/dropdown-menu';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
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
import { Input } from '@mantle/web-ui/ui/input';
import { Label } from '@mantle/web-ui/ui/label';
import { Skeleton } from '@mantle/web-ui/ui/skeleton';
import { useToast } from '@mantle/web-ui/ui/toast';
import { NewButton } from '@/components/item-list/item-list-header';
import { useIsAdminUser } from '@/components/workspaces/use-shell-workspaces';
import { itemAccess, readOnlyNote } from '@/lib/item-access';
import { TagInput } from '@/components/tag-input';
import { ItemTree } from '@/components/item-tree/item-tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { pagesAdapter } from '@/components/item-tree/kinds/simple';
import { treeKey } from '@/components/item-tree/tree-api';
import { useLiveTreeFolder } from '@/components/item-tree/use-tree-cache';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import { visibilityRefusal } from '@/components/item-tree/sharing';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import { CanvasEmbedHost } from '@/components/page-editor/canvas-embed';
import { shareMarksOf } from '@/components/share/access-stack';
import { AccessSlot } from '@/components/share/access-slot';
import { PageOutline } from '@mantle/web-ui/page-outline';
import { buildPageToc } from '@mantle/content-core/page-toc';
import { HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { useZenMode } from '@/components/layout/zen-mode';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { MeasurePane } from '@mantle/web-ui/ui/measure-pane';
import { useExportTool } from '@/components/export/export-menu';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { scrollBehavior } from '@mantle/web-ui/lib/motion';
import type { PageRow } from '@mantle/client-types';
import { KbFromFolders } from '@/components/kb/pages-view-switch';
import { PAGES_FOLDERS } from '@/lib/kb';
import { play } from '@/lib/sounds/play';
import { OUTLINE_ASIDE, PAGE_BODY, solidPane, usePageSolid, useSolidTool } from './page-layout';

// The editor and the reader carry the page engine (TipTap, ProseMirror, the
// math and code renderers): about a megabyte. They load when a page opens,
// not with the folder list.
const PageDetailClient = dynamic(
  () => import('./[id]/page-detail-client').then((m) => m.PageDetailClient),
  { ssr: false, loading: PaneLoading },
);
const PageView = dynamic(
  () => import('@/components/page-editor/page-view').then((m) => m.PageView),
  { ssr: false, loading: PaneLoading },
);

export function PagesClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  // Every open page has its own address, read or edited, so it can be copied
  // and shared as it is: `/pages/<id>` reads the page, `/pages/<id>?edit=1`
  // edits it, both in the detail pane with the tree still beside them
  // (phase 5).
  const routeParam = useRouteParams<{ id?: string }>('/pages/[id]').id;
  const routeId = typeof routeParam === 'string' ? routeParam : null;
  const editId = routeId && searchParams.get('edit') === '1' ? routeId : null;
  // Pages opens on the page read last (lib/last-opened.ts); the editor
  // remembers the one edited.
  useRememberLastOpened('pages', routeId && !editId ? routeId : null);
  const queryClient = useQueryClient();
  const toast = useToast();

  // The item tree of pages and folders (folder phase 7, docs/folder-tree.md:
  // pages live in folders and never nest).
  const [treeQuery, setTreeQuery] = useTreeSearch();
  // The folder open in the tree: where New files the page (null = the top
  // level, the tree's root row). Followed through the tree's cache: renamed
  // or moved, it is the folder as it is now; deleted (here or in another
  // tab), New goes back to the top level.
  const [pickedFolder, setTreeFolder] = useState<TreeFolder | null>(null);
  const treeFolder = useLiveTreeFolder('pages', 'owner', pickedFolder);
  const { fileNew, confirm: fileConfirm } = useFileNewItem('pages', 'page');
  // New came from a folder's "New page inside": the page goes there, so the
  // dialog names it.
  const [inside, setInside] = useState(false);
  useEffect(() => {
    if (pickedFolder && !treeFolder) setTreeFolder(null);
  }, [pickedFolder, treeFolder]);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<{ title: string; tags: string[] }>({ title: '', tags: [] });
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Pick<PageRow, 'id' | 'title'> | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  // The page in the address is the selected one, read or edited.
  useEffect(() => {
    if (routeId) setSelectedId(routeId);
  }, [routeId]);
  // The tree row a page was opened from: its share marks (workspaces, open
  // link), which the detail route does not answer, for the header's Access.
  const [openedRow, setOpenedRow] = useState<unknown>(null);

  // Focus mode drops the list column so a page can be READ full-width, not
  // only written that way. The toggle lives in the preview header below.
  const { zen } = useZenMode();
  // The solid page background (default on), switched in the page header.
  const [solid] = usePageSolid();

  // What the detail shows: the page picked. Its row loads by id (the detail
  // route answers the row's fields plus the document; the same cache entry
  // the editor reads).
  const selectedPageQuery = useQuery({
    queryKey: ['pages', selectedId],
    queryFn: () => apiFetch<{ page: PageRow }>(`/api/pages/${selectedId}`).then((r) => r.page),
    enabled: !!selectedId,
  });
  const selected: PageRow | null =
    selectedId && selectedPageQuery.data?.id === selectedId ? selectedPageQuery.data : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('Title is required');
      return;
    }
    setSaving(true);
    try {
      let created: PageRow;
      const create = (folderId: string | null) =>
        apiSend<{ page: PageRow }>('/api/pages', 'POST', {
          title: form.title.trim(),
          tags: form.tags,
          folderId,
        });
      // A new page lands in the folder that is open.
      const folder = treeFolder;
      try {
        ({ page: created } = await create(folder?.id ?? null));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return;
        if (!folder || !visibilityRefusal(e)) {
          play('danger');
          toast.error(e instanceof Error ? e.message : 'request failed');
          return;
        }
        // A shared folder: the page would be read at its share at once, so
        // the brain asks first. Made at the top level, then filed with the
        // tree's move, which shows that question.
        try {
          ({ page: created } = await create(null));
        } catch (e2) {
          if (e2 instanceof ApiError && e2.status === 401) return;
          play('danger');
          toast.error(e2 instanceof Error ? e2.message : 'request failed');
          return;
        }
        setOpen(false);
        await fileNew(created.id, folder);
      }
      setForm({ title: '', tags: [] });
      setOpen(false);
      play('success');
      toast.success('Page created');
      // Refresh the list cache so the new page is present on navigate-back.
      void queryClient.invalidateQueries({ queryKey: ['pages'] });
      void queryClient.invalidateQueries({ queryKey: treeKey('pages') });
      // New pages open straight into the editor.
      router.push(`/pages/${created.id}?edit=1`);
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiSend(`/api/pages/${deleteTarget.id}`, 'DELETE');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      toast.error(e instanceof Error ? e.message : 'Could not delete page');
      return;
    }
    toast.success('Page deleted');
    if (selectedId === deleteTarget.id) setSelectedId(null);
    if (routeId === deleteTarget.id) router.push(PAGES_FOLDERS);
    void queryClient.invalidateQueries({ queryKey: ['pages'] });
    void queryClient.invalidateQueries({ queryKey: treeKey('pages') });
  };

  return (
    <>
      <MasterDetail
        // `-reader`, not the old `pages`: the panel set changed under this key
        // ([LIST, DETAIL, SPACER] → [LIST, DETAIL]) when the spacer treatment
        // gave way to the centered measure, and a saved three-panel layout
        // must not be replayed onto two panels.
        id="pages-reader"
        // The screen's old clamps, so the column lands and stops where it did.
        defaultListSize="300px"
        minListSize="220px"
        maxListSize="560px"
        // The reader's own least width (its MeasurePane): narrower, one pane.
        minDetailSize="480px"
        // `detailFills`, WITH a `MeasurePane` inside the detail. The pane takes
        // every spare pixel; the page centers within it at a width the reader
        // drags, margins splitting the slack equally. The earlier spacer
        // treatment solved only the width — the page always tucked left
        // against the divider, and in focus mode against the screen edge.
        detailFills
        // Focus mode. The list COLLAPSES rather than unmounting, so the search
        // box, scroll position and page survive the round trip — see the prop's
        // note in master-detail.tsx.
        listCollapsed={zen}
        itemOpen={!!routeId}
        onBack={() => {
          // Back to the list keeps its search and view; only the edit mode goes.
          const rest = new URLSearchParams(searchParams.toString());
          rest.delete('edit');
          rest.set('view', 'folders');
          router.push(`/pages?${rest}`);
        }}
        list={
          <aside className="flex h-full flex-col">
            <KbFromFolders />
            <ItemTree
              kind="pages"
              adapter={pagesAdapter}
              selectedItemId={selected?.id ?? null}
              query={treeQuery}
              onQueryChange={setTreeQuery}
              searchPlaceholder="Find pages and folders by name…"
              // The root row: New back at the top level.
              rootLabel="All pages"
              actions={
                <NewButton
                  onClick={() => {
                    setInside(false);
                    setOpen(true);
                  }}
                  title={
                    treeFolder ? `New page in ${treeFolder.name}` : 'New page at the top level'
                  }
                />
              }
              onOpenFolder={(f) => setTreeFolder(f)}
              // New, with that folder open: the page lands in it.
              newItemInFolder={{
                label: 'page',
                onCreate: (f) => {
                  setTreeFolder(f);
                  setInside(true);
                  setOpen(true);
                },
              }}
              onOpenItem={(item) => {
                setOpenedRow(item);
                setSelectedId(item.id);
                // The page's own address (copy it to share it). A page
                // picked while editing leaves the editor, which saves its
                // draft on the way out.
                if (item.id !== routeId || editId) router.push(`/pages/${item.id}`);
              }}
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
              // A share or a move changes the level the open page is read
              // at: its header badge, client thread and folder follow.
              onChanged={() => void queryClient.invalidateQueries({ queryKey: ['pages'] })}
            />
          </aside>
        }
        // The measure owns the scroller: it has to sit INSIDE the centered
        // column, or the handle (pinned to the column's viewport height)
        // would scroll away with the page. 1100px, not the 672px default: the
        // preview also holds the `xl:` outline rail (a 224px aside).
        detail={
          <div
            className={cn('h-full min-h-0', solidPane(solid))}
            data-testid="page-pane"
            data-page-solid={solid}
          >
            {editId ? (
              // The editor owns its header and its own measure.
              <div className="h-full min-h-0">
                <PageDetailClient key={editId} pageId={editId} />
              </div>
            ) : selected ? (
              <MeasurePane id="pages-preview" defaultSize="1100px" minSize="480px">
                {/* A canvas the page embeds opens live over this pane. */}
                <CanvasEmbedHost key={selected.id} className="h-full min-h-0">
                  <div className="h-full min-h-0 overflow-y-auto scrollbar-thin">
                    <PagePreview
                      key={selected.id}
                      row={selected}
                      shares={shareMarksOf(selected, openedRow)}
                      onDelete={() => setDeleteTarget(selected)}
                    />
                  </div>
                </CanvasEmbedHost>
              </MeasurePane>
            ) : (
              <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
                Select a page to preview.
              </div>
            )}
          </div>
        }
      />

      {fileConfirm}
      {/* New page dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {inside && treeFolder ? `New page in “${treeFolder.name}”` : 'New page'}
            </DialogTitle>
            <DialogDescription>
              Give it a title — you’ll write the body in the editor.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                autoFocus
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="tags">Tags</Label>
              <TagInput
                id="tags"
                value={form.tags}
                onChange={(t) => setForm({ ...form, tags: t })}
                placeholder="Type and press comma or Enter…"
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <SubmitButton pending={saving}>Create page</SubmitButton>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>This can’t be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Right-pane read-only preview. Fetches the full document for the selected
 *  page (the list omits the body to stay lean) and renders it read-only.
 *  Prefers the uncommitted DRAFT over the published doc so a page you've edited
 *  but not committed — especially a brand-new page whose published doc is still
 *  empty — shows its content here instead of looking blank. This is render-only
 *  (no indexing); the committed doc stays the canonical version everywhere else
 *  (public share, MCP). A badge flags that the preview is showing a draft. */
function PagePreview({
  row,
  shares,
  onDelete,
}: {
  row: PageRow;
  /** The share marks for Access (`shareMarksOf`). */
  shares: unknown;
  onDelete: () => void;
}) {
  const [doc, setDoc] = useState<JSONContent | null>(null);
  const [isDraft, setIsDraft] = useState(false);
  // The folder the page sits in (folder phase 7): what a Folder index block
  // set to `here` lists. Undefined until loaded.
  const [folderId, setFolderId] = useState<string | null | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const bodyRef = useRef<HTMLDivElement>(null);
  // Export is a route only an Admin user may call (W6b).
  const isAdminUser = useIsAdminUser();
  // The login's caps on the page (W6b fix round): no Edit without
  // mayEdit (never on a snapshot copy), no Grant Access or Delete without
  // mayManage.
  const access = itemAccess(row);
  const note = readOnlyNote(access);
  const download = useExportTool(row.id);
  const exportTool = isAdminUser ? download : null;
  const solidTool = useSolidTool();

  // The outline reads the SAME doc the preview renders — the draft when there
  // is one, so the headings match what is on screen rather than what was last
  // committed.
  const toc = useMemo(() => (doc ? buildPageToc(doc) : []), [doc]);

  // PageView renders through TipTap, which writes block ids as `data-block-id`
  // (block-id.ts avoids the native `id` on purpose). PageOutline's default jump
  // uses getElementById, which only works on the server-rendered share/print
  // surface — so this surface supplies its own.
  const jumpToBlock = useCallback((id: string) => {
    const el = bodyRef.current?.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
    revealInFolds(el); // a heading in a folded section opens first
    el?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    apiFetch<{
      page: { doc: JSONContent; draft: JSONContent | null; folderId: string | null };
    }>(`/api/pages/${row.id}`)
      .then(({ page }) => {
        if (!cancelled) {
          setDoc(page.draft ?? page.doc);
          setIsDraft(!!page.draft);
          setFolderId(page.folderId);
          setLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [row.id]);

  return (
    <div>
      {/* The item header (contract 2026-10-21): one row; tags, dates and the
          read-only note behind Info. */}
      <ItemHeader
        sticky
        section="Pages"
        visual={<span aria-hidden>{row.icon ?? '📄'}</span>}
        title={row.title}
        badges={
          isDraft ? (
            <HeaderPill title="Showing the draft: edits not published yet">unpublished</HeaderPill>
          ) : null
        }
        edit={
          access.edit ? { href: `/pages/${row.id}?edit=1`, label: 'Edit page' } : { disabled: true }
        }
        // Share without opening the editor. No `beforeEnable` here, unlike
        // the editor's: a list screen holds no draft to commit, so the link
        // serves the last COMMITTED page, which is what /s renders in any
        // case. The "uncommitted" pill beside the title is what says so.
        access={<AccessSlot type="page" nodeId={row.id} canShare={access.share} shares={shares} />}
        tools={exportTool ? [solidTool, exportTool] : [solidTool]}
        onDelete={access.manage ? onDelete : undefined}
        deleteDisabled={!access.manage}
        deleteLabel="Delete page"
        move={access.move ? { kind: 'pages', item: { id: row.id, title: row.title } } : null}
        info={{
          tags: row.tags,
          rows: [
            ...(note ? [{ label: 'Access', value: note }] : []),
            { label: 'Updated', value: formatDateTime(row.updatedAt) },
            { label: 'Created', value: formatDateTime(row.createdAt) },
          ],
        }}
        infoLabel="About this page"
      />

      <div className="space-y-4 p-6">
        {loading ? (
          <div className="space-y-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-4 w-5/6" />
          </div>
        ) : doc ? (
          // Outline rail (left, wide screens) + content that fills the rest.
          // The rail shrinks to its button when collapsed, so the text moves
          // left with it.
          <div className="flex w-full gap-6" ref={bodyRef}>
            {toc.length > 0 && (
              <aside className={OUTLINE_ASIDE}>
                <div className="sticky top-6 max-h-[calc(100vh-9rem)] overflow-y-auto scrollbar-thin">
                  <PageOutline entries={toc} onJump={jumpToBlock} />
                </div>
              </aside>
            )}
            <div className={PAGE_BODY} data-testid="page-body">
              <PageView content={doc} folderId={folderId} />
            </div>
          </div>
        ) : (
          <p className="text-sm italic text-muted-foreground">Couldn’t load this page.</p>
        )}
      </div>
    </div>
  );
}
