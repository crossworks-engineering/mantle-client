'use client';

import { itemHref, useItemAddress } from '@/components/layout/use-item-address';
import { useShellRole } from '@/components/layout/shell-role';
import { HeaderPill } from '@/components/layout/item-header';
import { shareMarksOf } from '@/components/share/access-stack';
import { AccessSlot } from '@/components/share/access-slot';
import { itemAccess } from '@/lib/item-access';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AppWindow, ArrowLeft, LayoutGrid, Trash2, Pencil } from 'lucide-react';
import { apiSend } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Field, FieldError, FieldGroup, FieldLabel } from '@mantle/web-ui/ui/field';
import { Spinner } from '@mantle/web-ui/ui/spinner';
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
import { useToast } from '@mantle/web-ui/ui/toast';
import { syncSelectionParam } from '@/lib/url-sync';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { AppSandbox } from '@mantle/share-ui/app-sandbox';
import { ownerAppSandboxProps } from '@/lib/owner-app-sandbox';
import { useAppToolConfirm } from '@/components/app-nav/use-app-tool-confirm';
import { AppLoader } from '@/components/app-nav/app-loader';
import { SurfaceErrorBoundary } from '@mantle/web-ui/ui/error-boundary';
import { useZenMode } from '@/components/layout/zen-mode';
import type { AppDetail } from '@mantle/client-types';
import { RecentlyDeletedApps } from '@/components/app-nav/recently-deleted-apps';
import { APP_NAV_KEY, useAppNav } from '@/components/app-nav/use-app-nav';
import { AppTreePills } from '@/components/app-nav/app-tree-pills';
import { DropdownMenuItem } from '@mantle/web-ui/ui/dropdown-menu';
import { NewButton } from '@/components/item-list/item-list-header';
import { ItemTree } from '@/components/item-tree/item-tree';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { appsAdapter } from '@/components/item-tree/kinds/apps';
import { treeKey } from '@/components/item-tree/tree-api';
import { DELETED_APPS_KEY } from '@/lib/space-apps';
import {
  APP_SHARE_HINT,
  APP_WAS_IN_TRASH,
  canChangeAppCode,
  appDeleteCopy,
  appDetailQuery,
  appsLegacyHref,
  appsUrlId,
  wasInTrash,
} from '@/lib/apps-screen';
import {
  useIsAdminUser,
  useIsBrainOwner,
  useShellWorkspaces,
} from '@/components/workspaces/use-shell-workspaces';
import { AppsGallery } from '@/components/app-nav/apps-gallery';
import { appsViewKey, parseAppsView, type AppsView } from '@/lib/apps-gallery';
import { usePersistedState } from '@/lib/use-persisted-state';
import { AppItemHeader } from '@/components/app-nav/app-item-header';
import { AppInfoSheet } from '@/components/app-nav/app-info-sheet';
import { PublishAdopted } from '@/components/app-nav/app-origin';
import type { WithAdopted } from '@/lib/app-adopt';
import { play } from '@/lib/sounds/play';
import dynamic from 'next/dynamic';
import { PaneLoading } from '@/components/layout/pane-loading';

// An app's detail carries the code editor and its highlighter: it loads
// when an app opens, not with the app list.
const AppDetailClient = dynamic(
  () => import('./[id]/app-detail-client').then((m) => m.AppDetailClient),
  { ssr: false, loading: PaneLoading },
);

/** What the delete dialog needs. */
type DeleteTarget = { id: string; title: string };

/**
 * /apps for an admin: the folder view every workspace has (Pages, Notes,
 * Tables, Draw, Files). The item tree in the list column, with its folder
 * menus, "New app inside" and the search in `?q=`; the picked app in `?id=`
 * and in the detail pane, running, under the item header (its tile, title,
 * level and pills, then Level, Focus, Open and Delete). Everything that
 * changes an app (Builder, Code, History, Activity, the switches) is its own
 * screen, /apps/<id>, as an editor is for a page or a drawing.
 *
 * The trash sits at the foot of the list.
 *
 * Gallery (brain task f06dfc45): the same apps as cards by folder, full
 * width, in place of the tree. Everyone starts there; the last view a person
 * picks is kept for that login (Jason, 2026-12-22). An app opened from the
 * Gallery fills the screen, under a row back to the cards.
 */
export function AppsClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { zen } = useZenMode();
  // The tree row an app was opened from: its share marks, for Access.
  const [openedRow, setOpenedRow] = useState<unknown>(null);
  const toolConfirm = useAppToolConfirm();
  // Every login has this screen (W6b). The app editor, the app nav, the
  // trash list and the owner runner are an Admin user's; anyone else runs
  // an app on the member routes and changes it over its own MCP connection.
  const admin = useIsAdminUser();
  // The 30-day trash text is the brain owner's only (GET /api/shell isOwner).
  const deleteCopy = appDeleteCopy(useIsBrainOwner());

  // The owner's screen gives the open app its own address (`/apps/<id>`,
  // `?edit=1` to edit); a member's keeps `?id=` beside the tree, as
  // `/apps/<id>` is a member's runner.
  const member = useShellRole() === 'member';
  const address = useItemAddress('apps', member ? undefined : 'id');
  const urlId = member ? appsUrlId(searchParams) : (address.id ?? appsUrlId(searchParams));

  // The item tree of apps and folders (docs/folder-tree.md).
  const [treeQuery, setTreeQuery] = useTreeSearch();

  // Gallery or Folders, kept per login in this browser.
  const loginId = useShellWorkspaces()?.loginId ?? null;
  const [view, setView] = usePersistedState<AppsView>(
    appsViewKey(loginId),
    'gallery',
    parseAppsView,
  );

  // An old link (the paged list's `sort` and `page`, a `?selected=`) is
  // rewritten in place, so the address bar says what the screen shows.
  useEffect(() => {
    const to = appsLegacyHref(searchParams, true);
    if (to) router.replace(to, { scroll: false });
  }, [searchParams, router]);

  // The picked app (`?id=`), shown in the pane beside the tree. It lives in
  // client state; `select` mirrors it to the URL with replaceState (no
  // navigation): the param is an entry point, not truth.
  const [selectedId, setSelectedId] = useState<string | null>(urlId);
  useEffect(() => {
    if (urlId) setSelectedId(urlId);
  }, [urlId]);
  // Duplicate (the More menu): the brain copies the app with its code,
  // builds and data; the copy opens beside the folders.
  async function duplicate(id: string) {
    try {
      const { app: copy } = await apiSend<{ app: { id: string } }>(
        `/api/apps/${id}/duplicate`,
        'POST',
        {},
      );
      toast.success('App duplicated');
      void queryClient.invalidateQueries({ queryKey: ['apps'] });
      void queryClient.invalidateQueries({ queryKey: treeKey('apps') });
      select(copy.id);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not duplicate the app');
    }
  }

  function select(id: string | null) {
    setSelectedId(id);
    if (member) syncSelectionParam('id', id);
    else if (!id) address.close();
    else if (id !== address.id || address.editing) address.open(id);
  }

  // The picked app as its own screen reads it: the same query and the same
  // cached shape (appDetailQuery), so opening it from here is instant.
  const activeQuery = useQuery({ ...appDetailQuery(selectedId ?? ''), enabled: !!selectedId });
  const active = activeQuery.data?.app.id === selectedId ? activeQuery.data.app : null;

  // New, and "New app inside" a tree folder (where the new app goes).
  const [createOpen, setCreateOpen] = useState(false);
  const [createIn, setCreateIn] = useState<TreeFolder | null>(null);
  const { fileNew, confirm: fileConfirm } = useFileNewItem('apps', 'app');
  const openCreate = (folder: TreeFolder | null = null) => {
    setCreateIn(folder);
    setCreateOpen(true);
  };

  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [deleting, setDeleting] = useState(false);
  async function deleteApp() {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    try {
      await apiSend(`/api/apps/${deleteTarget.id}`, 'DELETE');
      toast.success(deleteCopy.toast);
      if (deleteTarget.id === selectedId) select(null);
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: ['apps'] });
      void queryClient.invalidateQueries({ queryKey: APP_NAV_KEY });
      void queryClient.invalidateQueries({ queryKey: treeKey('apps') });
      void queryClient.invalidateQueries({ queryKey: DELETED_APPS_KEY });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete the app.');
    } finally {
      setDeleting(false);
    }
  }

  const newButton = (
    <>
      <Button
        variant="outline"
        size="icon-sm"
        aria-label="Gallery view"
        title="Gallery view"
        onClick={() => setView('gallery')}
      >
        <LayoutGrid />
      </Button>
      <NewButton onClick={() => openCreate()} title="New app" />
    </>
  );

  // The open app's pane, the same in both views.
  const detail =
    !member && address.editing && address.id ? (
      // The editor, beside the folders; it owns its header.
      <div className="h-full min-h-0">
        <AppDetailClient key={address.id} id={address.id} />
      </div>
    ) : active ? (
      <AppPreview
        key={active.id}
        app={active}
        shares={shareMarksOf(active, openedRow)}
        admin={admin}
        confirmTool={toolConfirm.confirmTool}
        onDelete={() => setDeleteTarget({ id: active.id, title: active.title })}
        onDuplicate={() => void duplicate(active.id)}
      />
    ) : selectedId && activeQuery.isPending ? (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    ) : (
      <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
        <div className="flex flex-col items-center gap-2">
          <AppWindow className="size-8 opacity-50" aria-hidden />
          {selectedId ? 'This app could not be loaded.' : 'Select an app.'}
        </div>
      </div>
    );
  // A card opens its app at the click: the address follows, and may take
  // seconds on a slow machine. Once it has changed, it alone says what is open.
  const [opening, setOpening] = useState(false);
  useEffect(() => setOpening(false), [address.id]);
  const appOpen = member ? !!selectedId : !!address.id || opening;

  const gallery =
    view === 'gallery' ? (
      appOpen ? (
        <div className="flex h-full min-h-0 flex-col">
          {/* Focus mode hides the row, as it hides the folders. */}
          {zen ? null : (
            <div className="border-b px-2 py-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOpening(false);
                  select(null);
                }}
              >
                <ArrowLeft />
                All apps
              </Button>
            </div>
          )}
          <div className="min-h-0 flex-1">{detail}</div>
        </div>
      ) : (
        <AppsGallery
          query={treeQuery}
          onQueryChange={setTreeQuery}
          view={view}
          onView={setView}
          onOpen={(id) => {
            setOpenedRow(null);
            setOpening(true);
            select(id);
          }}
          onCreate={() => openCreate()}
        />
      )
    ) : null;

  return (
    <>
      {gallery ?? (
        <MasterDetail
          id="apps"
          defaultListSize="340px"
          // The detail is an app viewport, not a measure of reading text, so it
          // takes the slack. Capping it at the 672px default would shrink the
          // only thing the pane is for.
          detailFills
          // Focus mode. The list COLLAPSES rather than unmounting, so the search
          // box, scroll position and page survive the round trip (see the prop's
          // note in master-detail.tsx).
          listCollapsed={zen}
          itemOpen={!!address.id}
          onBack={address.close}
          list={
            <div className="flex h-full min-h-0 flex-col">
              <div className="flex min-h-0 flex-1 flex-col">
                <aside className="flex h-full min-h-0 flex-col">
                  <ItemTree
                    kind="apps"
                    adapter={appsAdapter}
                    selectedItemId={selectedId}
                    query={treeQuery}
                    onQueryChange={setTreeQuery}
                    searchPlaceholder="Find apps and folders by name…"
                    actions={newButton}
                    newItemInFolder={{ label: 'app', icon: AppWindow, onCreate: openCreate }}
                    onOpenItem={(item) => {
                      setOpenedRow(item);
                      select(item.id);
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
                    // A share or a move changes the level the open app is read
                    // at: its header badge follows.
                    onChanged={() => void queryClient.invalidateQueries({ queryKey: ['apps'] })}
                  />
                </aside>
              </div>
              {admin ? <RecentlyDeletedApps /> : null}
            </div>
          }
          detail={detail}
        />
      )}

      {fileConfirm}
      {toolConfirm.dialog}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        {createOpen && (
          <CreateAppDialog
            folderName={createIn?.name ?? null}
            onCreated={async (id) => {
              setCreateOpen(false);
              if (createIn) await fileNew(id, createIn);
              void queryClient.invalidateQueries({ queryKey: ['apps'] });
              void queryClient.invalidateQueries({ queryKey: treeKey('apps') });
              // The editor is an Admin user's; anyone else sees it here.
              if (admin) router.push(itemHref('apps', id, true));
              else select(id);
            }}
          />
        )}
      </Dialog>

      <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>{deleteCopy.confirm}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleting}
              onClick={() => void deleteApp()}
            >
              {deleting ? 'Deleting…' : 'Delete app'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/**
 * The picked app in the detail pane: the item header every workspace has
 * (the app's tile, title, draft and level, then its actions), and below it
 * the app itself, running, the way it runs when shared. Changing the app is
 * its own screen (Open).
 */
function AppPreview({
  app,
  shares,
  admin,
  confirmTool,
  onDelete,
  onDuplicate,
}: {
  app: AppDetail;
  /** The share marks for Access (`shareMarksOf`). */
  shares: unknown;
  /** An Admin user: the owner runner, the app nav and the editor link. */
  admin: boolean;
  confirmTool: ReturnType<typeof useAppToolConfirm>['confirmTool'];
  onDelete: () => void;
  /** Copy the app (its code, builds and data) and open the copy. */
  onDuplicate: () => void;
}) {
  // The face the app-nav read holds: a look changed in the editor shows here
  // before this app's own query is read again.
  const { data: nav } = useAppNav({ enabled: admin });
  const face = nav?.apps.find((a) => a.id === app.id);
  const icon = face ? face.icon : app.icon;
  const color = face ? face.color : app.color;
  const hasBuild = app.hasBuild;
  // The login's caps on the app (W6b fix round): no Grant Access or Delete
  // without mayManage, no Open (the editor) without mayEdit.
  const access = itemAccess(app);
  // The Info panel (About, History, Activity) is an Admin's, as the editor
  // is; a member keeps the Info popover, and has About for an app they may
  // change and one adopted from another box. A restore there reloads the app.
  const adopted = (app as AppDetail & WithAdopted).adoptedFrom ?? null;
  const infoPanel = admin || access.edit || adopted !== null;
  const [infoOpen, setInfoOpen] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const info = {
    description: app.description ?? app.summary ?? undefined,
    rows: [
      ...(admin ? [{ label: 'Data', value: <AppTreePills id={app.id} /> }] : []),
      ...(app.isHub ? [{ label: 'Home app', value: 'Members see it as their home.' }] : []),
      ...(wasInTrash(app) ? [{ label: 'Note', value: APP_WAS_IN_TRASH }] : []),
    ],
  };

  return (
    // `h-full`, not `flex-1`: MasterDetail's detail wrapper is a block, so a
    // flex-1 here sizes to its content and the sandbox's `h-full` collapses to
    // the iframe's intrinsic 150px.
    <div className="flex h-full min-h-0 flex-col">
      {/* The item header (contract 2026-10-21): one row; the description,
          the data pills, the home-app tag and a trash note behind Info. Access
          is the level control once there is a published build to share; the
          pencil opens the app (build, code, history). */}
      <AppItemHeader
        section="Apps"
        icon={icon}
        color={color}
        title={app.title}
        badges={app.hasDraft ? <HeaderPill>unpublished draft</HeaderPill> : null}
        access={
          <AccessSlot
            type="app"
            nodeId={app.id}
            canShare={hasBuild && access.share}
            shares={shares}
            hint={APP_SHARE_HINT}
          />
        }
        onDelete={access.manage ? onDelete : undefined}
        deleteDisabled={!access.manage}
        deleteLabel="Delete app"
        move={access.move ? { kind: 'apps', item: { id: app.id, title: app.title } } : null}
        onDuplicate={admin ? onDuplicate : undefined}
        edit={
          admin && access.edit
            ? { href: itemHref('apps', app.id, true), label: 'Open app' }
            : { disabled: true, label: 'Open app' }
        }
        info={info}
        onInfo={infoPanel ? () => setInfoOpen(true) : undefined}
        infoLabel="About this app"
      />
      {infoPanel ? (
        <AppInfoSheet
          app={app}
          editor={admin}
          info={info}
          open={infoOpen}
          onOpenChange={setInfoOpen}
          onRestored={() => setRunKey((k) => k + 1)}
        />
      ) : null}
      {/* Below `md` the panes stack and the detail has no height of its own,
          so the app is given most of the screen there. */}
      <div data-testid="app-preview-run" className="h-[75dvh] min-h-0 md:h-auto md:flex-1">
        {hasBuild ? (
          // The sandbox host runs the broker, the file tree and the access log
          // beside the iframe; a throw in any of them must not take the list.
          <SurfaceErrorBoundary label="this app" resetKeys={[app.id]}>
            <AppSandbox
              key={runKey}
              appId={app.id}
              {...ownerAppSandboxProps(app.id)}
              confirmTool={admin ? confirmTool : undefined}
              loader={<AppLoader title={app.title} icon={icon} color={color} />}
              frame="viewport"
            />
          </SurfaceErrorBoundary>
        ) : (
          // The sandbox's own "isn't available" line is worded for share
          // visitors; the owner gets the way to fix it.
          <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center text-sm text-muted-foreground">
            <AppWindow className="size-8 opacity-50" aria-hidden />
            {adopted && app.hasDraft && canChangeAppCode(app) ? (
              <>
                This copy from {adopted.box} is a draft. It runs for no one until you publish it.
                <span className="flex gap-2">
                  <PublishAdopted app={app} />
                  {admin ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={itemHref('apps', app.id, true)}>
                        <Pencil />
                        Look at it first
                      </Link>
                    </Button>
                  ) : null}
                </span>
              </>
            ) : admin ? (
              <>
                This app has no published build yet. Open it to build and publish it, or ask the
                assistant to build it.
                <Button asChild size="sm" variant="outline">
                  <Link href={itemHref('apps', app.id, true)}>
                    <Pencil />
                    Open
                  </Link>
                </Button>
              </>
            ) : (
              'This app has no published build yet. Build it over your MCP connection.'
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function CreateAppDialog({
  folderName,
  onCreated,
}: {
  /** "New app inside" a folder: its name, for the title. */
  folderName: string | null;
  onCreated: (id: string) => void | Promise<void>;
}) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    // An empty name says so on the field, rather than leaving the button
    // looking broken.
    if (!name.trim()) {
      setError('A name is required');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const { app } = await apiSend<{ app: { id: string } }>('/api/apps', 'POST', {
        name: name.trim(),
        description: description.trim() || undefined,
      });
      play('success');
      await onCreated(app.id);
    } catch {
      play('danger');
      toast.error('Could not create the app.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>{folderName ? `New app in “${folderName}”` : 'New app'}</DialogTitle>
        <DialogDescription>Give it a name. Its own screen opens next.</DialogDescription>
      </DialogHeader>
      <form onSubmit={submit} noValidate>
        <FieldGroup>
          <Field data-invalid={Boolean(error) || undefined}>
            <FieldLabel htmlFor="app-name">Name</FieldLabel>
            <Input
              id="app-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (error && e.target.value.trim()) setError(null);
              }}
              placeholder="Weather"
              autoFocus
              aria-invalid={Boolean(error) || undefined}
              aria-describedby={error ? 'app-name-error' : undefined}
            />
            <FieldError id="app-name-error">{error}</FieldError>
          </Field>
          <Field>
            <FieldLabel htmlFor="app-desc">Description</FieldLabel>
            <Input
              id="app-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Today’s weather for a city"
            />
          </Field>
          <div className="flex justify-end">
            <SubmitButton pending={saving}>Create app</SubmitButton>
          </div>
        </FieldGroup>
      </form>
    </DialogContent>
  );
}
