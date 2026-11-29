'use client';

import { itemHref } from '@/components/layout/use-item-address';
import { useZenMode } from '@/components/layout/zen-mode';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter, useSearchParams } from 'next/navigation';
import { Map as MapIcon, Plus } from 'lucide-react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { Button } from '@mantle/web-ui/ui/button';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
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
import { ItemTree } from '@/components/item-tree/item-tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { recallAdapter } from '@/components/item-tree/kinds/simple';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import { useListNav } from '@/lib/use-list-nav';
import { fetchAllMaps, mapToPin, recallKeys, type RecallMapsPage } from '@/lib/recall-v2';
import type { RecallMapSummaryDTO } from '@mantle/web-ui/types/recall-v2';
import { CreateMapDialog } from './map-dialogs';
import { MapWorkbench, type EditGuard } from './map-workbench';
import { useLeaveGuard } from '@/lib/use-leave-guard';

export type RecallV2View = 'cards' | 'graph' | 'revisions';

/**
 * Recall v2: the native map editor. A map is one `recall` item and its cards
 * are rows the brain checks as they are written, so there is no compile step
 * and nothing here ever shows a stale map.
 *
 * URL state: `selected` (map id), `view` (cards, graph, revisions) and
 * `card` (the open card's slug).
 */
export function RecallV2Client({
  selected,
  view,
  card,
}: {
  selected: string | null;
  view: RecallV2View;
  card: string | null;
}) {
  // Every map, not one page of the catalog: option targets can lead to any
  // published map, and the screen opens the first of all of them.
  const mapsQuery = useQuery({
    queryKey: recallKeys.allMaps,
    queryFn: () =>
      fetchAllMaps((p) => apiFetch<RecallMapsPage>(`/api/recall/maps${p > 1 ? `?page=${p}` : ''}`)),
  });

  if (mapsQuery.isPending && !mapsQuery.data) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner className="size-6" />
      </div>
    );
  }
  if (mapsQuery.isError && !mapsQuery.data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        <p>Could not load the Recall maps.</p>
        <Button variant="outline" size="sm" onClick={() => mapsQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  return <RecallV2View allMaps={mapsQuery.data} selected={selected} view={view} card={card} />;
}

function RecallV2View({
  allMaps,
  selected,
  view,
  card,
}: {
  allMaps: RecallMapSummaryDTO[];
  selected: string | null;
  view: RecallV2View;
  card: string | null;
}) {
  // Maximise from the item header collapses the list.
  const { zen } = useZenMode();
  const { go: goList } = useListNav();
  // The open map is the address (`/recall/<id>`, item header contract phase
  // 5): a change of `selected` moves the path; every other param stays a
  // query param.
  const go = useCallback(
    (patch: Record<string, string | number | null | undefined>) => {
      if (!('selected' in patch)) return goList(patch);
      const { selected: to, ...rest } = patch;
      goList(rest, to ? itemHref('recall', String(to)) : '/recall');
    },
    [goList],
  );
  const qc = useQueryClient();
  const [creating, setCreating] = useState(false);
  // "New map inside" a tree folder: where the new map goes.
  const [createIn, setCreateIn] = useState<TreeFolder | null>(null);
  const { fileNew, confirm: fileConfirm } = useFileNewItem('recall', 'map');
  const startCreate = (folder: TreeFolder | null = null) => {
    setCreateIn(folder);
    setCreating(true);
  };
  // The unsaved-edit guard. The card editor reports whether it holds unsaved
  // edits; anything here that would unmount it (another map, a new map, a
  // link off the screen, closing the tab) asks first.
  const [dirty, setDirty] = useState(false);
  const [held, setHeld] = useState<(() => void) | null>(null);
  // Read through a ref, so a navigation the reader let go (Discard) that
  // asks again on its way (the tree's open after a workspace switch, run
  // through guardedNavigate) is not asked twice.
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  const guarded = useCallback((nav: () => void) => {
    if (dirtyRef.current) setHeld(() => nav);
    else nav();
  }, []);
  useLeaveGuard(dirty, guarded);
  const guard: EditGuard = useMemo(
    () => ({ dirty, onDirtyChange: setDirty, guarded }),
    [dirty, guarded],
  );

  // The item tree of Recall: folders, then maps.
  const [treeQuery, setTreeQuery] = useTreeSearch();

  // The URL's map when it names one (the workbench loads it by id); else the
  // first of every map.
  const selectedId = selected ?? allMaps[0]?.id ?? null;

  // Pin the map opened by default into the URL (replace, not push), so a
  // catalog refetch that lists another map first cannot swap the workbench,
  // and an unsaved card with it. Every map is loaded by now.
  const router = useRouter();
  const searchParams = useSearchParams();
  const pin = mapToPin(selected, selectedId, true);
  useEffect(() => {
    if (!pin) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete('selected');
    const rest = params.toString();
    router.replace(`${itemHref('recall', pin)}${rest ? `?${rest}` : ''}`, { scroll: false });
  }, [pin, router, searchParams]);

  /** Open another map, asking first when the open card has unsaved edits. */
  const openMap = (id: string) => {
    if (id === selectedId) return;
    guarded(() => go({ selected: id, card: null }));
  };

  const createDialog = creating && (
    <CreateMapDialog
      open
      onOpenChange={setCreating}
      folderName={createIn?.name ?? null}
      onCreated={async (mapId) => {
        if (createIn) await fileNew(mapId, createIn);
        guarded(() => go({ selected: mapId, view: null, card: null }));
      }}
    />
  );

  if (allMaps.length === 0) {
    return (
      <>
        <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center text-sm text-muted-foreground">
          <MapIcon className="size-8 opacity-50" aria-hidden />
          <p className="font-medium text-foreground">No Recall maps yet</p>
          <p className="max-w-md">
            A map is a set of cards agents walk one at a time. Each card says when to open it and
            where to go next. Start one here; its entry card is written for you.
          </p>
          <div className="mt-2">
            <Button size="sm" onClick={() => startCreate()}>
              <Plus /> New map
            </Button>
          </div>
        </div>
        {createDialog}
      </>
    );
  }

  // The workbench loads the map by id.
  const detail = selectedId ? (
    <MapWorkbench
      key={selectedId}
      mapId={selectedId}
      catalog={allMaps}
      view={view}
      cardSlug={card}
      guard={guard}
    />
  ) : null;

  const newMapButton = (
    <Button size="sm" onClick={() => startCreate()}>
      <Plus /> New map
    </Button>
  );
  const tree = (
    <aside className="flex h-full flex-col bg-muted/20">
      <div className="min-h-40 flex-1">
        {fileConfirm}
        <ItemTree
          kind="recall"
          adapter={recallAdapter}
          selectedItemId={selectedId}
          query={treeQuery}
          onQueryChange={setTreeQuery}
          searchPlaceholder="Search maps and folders…"
          actions={newMapButton}
          newItemInFolder={{ label: 'map', icon: MapIcon, onCreate: (f) => startCreate(f) }}
          onOpenItem={(item) => openMap(item.id)}
          // A move changes a map's folder, which the catalog and the map's
          // header show; the tree refreshes itself.
          onChanged={() => void qc.invalidateQueries({ queryKey: recallKeys.maps })}
        />
      </div>
    </aside>
  );

  return (
    <>
      <div className="relative h-full min-h-0">
        <MasterDetail id="recall-v2" listCollapsed={zen} list={tree} detail={detail} detailFills />
      </div>
      {createDialog}
      <AlertDialog
        open={held !== null}
        onOpenChange={(o) => {
          if (!o) setHeld(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              The open card has edits that are not saved. Leaving it throws them away.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                const nav = held;
                setHeld(null);
                setDirty(false);
                dirtyRef.current = false;
                nav?.();
              }}
            >
              Discard changes
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
