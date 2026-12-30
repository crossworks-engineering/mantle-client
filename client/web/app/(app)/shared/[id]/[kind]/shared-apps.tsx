import { useCallback, useMemo, type ComponentProps } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, LayoutGrid } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { AppsGalleryView } from '@/components/app-nav/apps-gallery';
import { appsAdapter } from '@/components/item-tree/kinds/apps';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { useZenMode } from '@/components/layout/zen-mode';
import { sharedQuery } from '@/components/shared/shared-queries';
import { sharedAppPicture, sharedAppRows, type SharedAppRow } from '@/lib/app-adopt';
import { appsViewKey, parseAppsView, type AppsView, type WithCover } from '@/lib/apps-gallery';
import { usePersistedState } from '@/lib/use-persisted-state';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import type { SharedView } from './shared-client';
import { AppItem } from './shared-item';
import { SharedNone, SharedReadState } from './shared-parts';
import { SharedTree } from './shared-tree';

/** The most rows the box lists at once (its app_list). */
const LIST_LIMIT = 200;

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
    (id: string, app?: WithCover) => sharedAppPicture(at, id, 'cover', app?.coverAt),
    [at],
  );
  // Beside the folders, or while the header has its own way back, no other.
  const back =
    look === 'gallery' && !zen ? (
      <Button variant="ghost" size="sm" className="-ml-2" onClick={() => go({})}>
        <ArrowLeft />
        All apps
      </Button>
    ) : null;
  const open = place.item ? (
    <AppItem key={place.item} {...view} id={place.item} lead={back} />
  ) : null;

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
  if (open) return open;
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
