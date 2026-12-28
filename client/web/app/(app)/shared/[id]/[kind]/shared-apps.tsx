import { useCallback, useMemo, useState, type ComponentProps, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, CopyPlus, LayoutGrid } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { TagPill } from '@mantle/web-ui/tag-pill';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { AdoptAppDialog } from '@/components/app-nav/adopt-app-dialog';
import { AppCover, AppsGalleryView } from '@/components/app-nav/apps-gallery';
import { appsAdapter } from '@/components/item-tree/kinds/apps';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { useZenMode } from '@/components/layout/zen-mode';
import { sharedQuery } from '@/components/shared/shared-queries';
import { sharedAppRows, type SharedAppPreview, type SharedAppRow } from '@/lib/app-adopt';
import { appsViewKey, parseAppsView, type AppsView, type WithCover } from '@/lib/apps-gallery';
import { sharedFilePath, type SharedBox, type SharedRef } from '@/lib/shared-boxes';
import { usePersistedState } from '@/lib/use-persisted-state';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import type { SharedView } from './shared-client';
import { AppItem } from './shared-item';
import { SharedNone, SharedReadState } from './shared-parts';
import { SharedTree } from './shared-tree';

/** The most rows the box lists at once (its app_list). */
const LIST_LIMIT = 200;

/** An app's picture on its box. The time is in the path, so a new picture
 *  shows at once. */
function pictureOf(at: SharedRef, id: string, part: 'cover' | 'preview', set?: string | null) {
  return set ? `${sharedFilePath(at, id, part)}&at=${encodeURIComponent(set)}` : null;
}

/** The tree's row says no R or R/W pill: that is this box's own apps'. */
const treeAdapter = { ...appsAdapter, status: () => null };

/** The workspace's apps, laid out as the Apps screen (apps-client.tsx):
 *  Gallery or Folders, the choice the login made there. */
export function SharedApps(view: SharedView) {
  const { at, box, place, go } = view;
  const { zen } = useZenMode();
  const loginId = useShellWorkspaces()?.loginId ?? null;
  const [look, setLook] = usePersistedState<AppsView>(
    appsViewKey(loginId),
    'gallery',
    parseAppsView,
  );
  const query = useQuery({
    ...sharedQuery<SharedAppRow[]>(at, 'app_list', { limit: LIST_LIMIT }),
    enabled: look === 'gallery',
  });
  const apps = useMemo(() => sharedAppRows(query.data ?? []), [query.data]);
  const cover = useCallback(
    (id: string, app?: WithCover) => pictureOf(at, id, 'cover', app?.coverAt),
    [at],
  );
  const open = place.item ? <AppItem key={place.item} {...view} id={place.item} /> : null;

  if (look === 'folders') {
    return (
      <MasterDetail
        id="apps"
        defaultListSize="340px"
        detailFills
        listCollapsed={zen}
        itemOpen={!!open}
        onBack={() => go({})}
        list={
          <SharedTree
            view={view}
            kind="apps"
            adapter={treeAdapter}
            actions={
              <Button
                variant="outline"
                size="icon-sm"
                aria-label="Gallery view"
                title="Gallery view"
                onClick={() => setLook('gallery')}
              >
                <LayoutGrid />
              </Button>
            }
          />
        }
        detail={open ?? <SharedNone>Select an app.</SharedNone>}
      />
    );
  }
  if (open) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {zen ? null : (
          <div className="border-b px-2 py-1">
            <Button variant="ghost" size="sm" onClick={() => go({})}>
              <ArrowLeft />
              All apps
            </Button>
          </div>
        )}
        <div className="min-h-0 flex-1">{open}</div>
      </div>
    );
  }
  return (
    <SharedGallery
      rows={apps.rows}
      list={apps.list}
      coverPath={cover}
      state={query.data ? null : <SharedReadState query={query} boxName={box.name} />}
      empty={<SharedNone>No apps in this workspace.</SharedNone>}
      foot={
        (query.data?.length ?? 0) >= LIST_LIMIT ? (
          <SharedNone>
            These are the newest {LIST_LIMIT} apps. The Folders view has every app.
          </SharedNone>
        ) : null
      }
      onOpen={(item) => go({ item })}
      view={look}
      onView={setLook}
    />
  );
}

/** The Gallery with its search in the address, as the tree's. */
function SharedGallery(
  props: Omit<ComponentProps<typeof AppsGalleryView>, 'query' | 'onQueryChange'>,
) {
  const [q, setQ] = useTreeSearch();
  return <AppsGalleryView {...props} query={q} onQueryChange={setQ} />;
}

/** One shared app before it is adopted: how it looks, what it is and what a
 *  copy needs here. */
export function SharedAppPage({
  at,
  box,
  app,
}: {
  at: SharedRef;
  box: SharedBox;
  app: SharedAppPreview;
}) {
  const [adopting, setAdopting] = useState(false);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
      <article className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-8 sm:px-8">
        <AppCover
          icon={app.icon}
          color={app.color}
          cover={
            pictureOf(at, app.id, 'preview', app.previewAt) ??
            pictureOf(at, app.id, 'cover', app.coverAt)
          }
          className="rounded-2xl border"
        />
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 flex-1 basis-72 flex-col gap-2">
            <h2 className="text-2xl font-bold tracking-tight">{app.title}</h2>
            <p className="text-muted-foreground">{app.description ?? 'No description yet.'}</p>
            {app.tags.length > 0 && (
              <span className="flex flex-wrap gap-1">
                {app.tags.map((t) => (
                  <TagPill key={t} tag={t} />
                ))}
              </span>
            )}
          </div>
          <Button onClick={() => setAdopting(true)} disabled={!app.published}>
            <CopyPlus />
            Adopt a copy
          </Button>
        </div>
        {!app.published && (
          <p className="text-sm text-muted-foreground">
            This app is not published on {box.name} yet, so there is nothing to copy.
          </p>
        )}
        <dl className="flex flex-col divide-y rounded-xl border text-sm">
          <Fact name="Your copy">
            It is your own app, and you can change it. It starts as a draft, and you publish it.{' '}
            {box.name} does not see it, and a change there reaches it only when you ask for it.
          </Fact>
          <Fact name="Data">
            {app.hasData
              ? `It keeps data of its own. Your copy starts empty: the data stays on ${box.name}.`
              : 'It keeps no data of its own.'}
          </Fact>
          <Fact name="Tools">
            <SharedAppTools tools={app.tools} />
          </Fact>
        </dl>
      </article>
      <AdoptAppDialog
        app={{ peerId: at.box, appId: app.id, ws: at.ws ?? undefined }}
        title={app.title}
        open={adopting}
        onOpenChange={setAdopting}
      />
    </div>
  );
}

function SharedAppTools({ tools }: { tools: SharedAppPreview['tools'] }) {
  if (tools.here.length + tools.missing.length === 0) return <>It asks for no tools.</>;
  return (
    <>
      {tools.here.length > 0 && (
        <p>
          It asks for {tools.here.join(', ')}. A copy starts with none: an Admin user grants them
          after a look at the code.
        </p>
      )}
      {tools.missing.length > 0 && (
        <p>It also asks for tools that this box does not have: {tools.missing.join(', ')}.</p>
      )}
    </>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
      <dt className="font-medium">{name}</dt>
      <dd className="min-w-0 space-y-1 break-words text-muted-foreground">{children}</dd>
    </div>
  );
}
