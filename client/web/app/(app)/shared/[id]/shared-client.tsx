'use client';

import { useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Boxes, ExternalLink } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { Tabs, TabsList, TabsTrigger } from '@mantle/web-ui/ui/tabs';
import { EmptyState } from '@/components/layout/empty-state';
import { SetPageTitle } from '@/components/layout/page-title';
import { useSharedBoxes } from '@/components/shared/shared-queries';
import { useRouteParams } from '@/lib/route-params';
import {
  BULLETIN_TAB,
  SHARED_TABS,
  itemOnBox,
  sharedHref,
  sharedRefOf,
  sharedTabOf,
  type SharedBox,
  type SharedRef,
  type SharedScreen,
  type SharedWorkspace,
} from '@/lib/shared-boxes';
import { SharedApps } from './shared-apps';
import { SharedBulletin, useSharedBulletin } from './shared-bulletin';
import { SharedFiles } from './shared-files';
import { SharedItem } from './shared-item';
import { SharedSearchBox, SharedSearchResults } from './shared-search';
import { SharedNotes, SharedPages } from './shared-lists';

/** Where the screen stands: all of it is in the address, so Back works and
 *  a link opens the same view. */
export type SharedPlace = {
  tab: SharedScreen;
  folder: string | null;
  q: string;
  item: string | null;
  /** The front page, when a card of it opened the item: where Back goes. */
  from: typeof BULLETIN_TAB | null;
};

/** What every part of the screen needs. */
export type SharedView = {
  at: SharedRef;
  box: SharedBox;
  place: SharedPlace;
  /** Go somewhere in this workspace; what is left out is cleared. */
  go: (to: Partial<SharedPlace>) => void;
};

const TAB_LABELS: Record<SharedScreen, string> = {
  bulletin: 'Bulletin',
  files: 'Files',
  pages: 'Pages',
  notes: 'Notes',
  apps: 'Apps',
};

export function SharedClient() {
  const { id } = useRouteParams<{ id?: string }>('/shared/[id]');
  // One object per address: queries and stable callbacks hang on it.
  const at = useMemo(() => sharedRefOf(id), [id]);
  const { states, pending, error } = useSharedBoxes();
  const client = useQueryClient();
  const state = states.find((s) => s.box.id === at?.box);
  const workspace = state?.workspaces?.find((w) => w.id === at?.ws);

  if (at && state && workspace) {
    return <SharedWorkspaceView at={at} box={state.box} workspace={workspace} />;
  }
  const silent = error || state?.workspaces === null;
  return (
    <>
      <SetPageTitle title="Shared" />
      {pending && !silent ? (
        <div className="flex h-full items-center justify-center">
          <Spinner />
        </div>
      ) : silent ? (
        <EmptyState
          icon={Boxes}
          title={state ? `${state.box.name} does not answer` : 'Could not read the shared boxes'}
          description="A shared workspace is read live from its own box, and nothing of it is stored here. Try again in a moment."
          action={
            <Button onClick={() => void client.invalidateQueries({ queryKey: ['shared'] })}>
              Try again
            </Button>
          }
        />
      ) : (
        <EmptyState
          icon={Boxes}
          title="This workspace is not shared with you"
          description="Its box may no longer share it, or your workspaces here may no longer hold that box. Ask a Moderator of your workspace."
        />
      )}
    </>
  );
}

function SharedWorkspaceView({
  at,
  box,
  workspace,
}: {
  at: SharedRef;
  box: SharedBox;
  workspace: SharedWorkspace;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const bulletin = useSharedBulletin(at);
  const hasBulletin = (bulletin.data?.cards.length ?? 0) > 0;
  const place: SharedPlace = useMemo(
    () => ({
      tab: sharedTabOf(params.get('tab'), hasBulletin),
      folder: params.get('folder'),
      q: params.get('q') ?? '',
      item: params.get('item'),
      from: params.get('from') === BULLETIN_TAB ? BULLETIN_TAB : null,
    }),
    [params, hasBulletin],
  );
  const go = (to: Partial<SharedPlace>, replace = false) => {
    const q = new URLSearchParams();
    for (const [key, value] of Object.entries({ tab: place.tab, ...to }))
      if (value) q.set(key, value);
    const href = `${sharedHref(at)}?${q.toString()}`;
    if (replace) router.replace(href);
    else router.push(href);
  };
  const view: SharedView = { at, box, place, go };
  // The first tab waits for the box's word on its front page.
  const asked = params.get('tab');
  const deciding = bulletin.isLoading && (asked === null || asked === BULLETIN_TAB);
  const tabs: SharedScreen[] = hasBulletin ? [BULLETIN_TAB, ...SHARED_TABS] : [...SHARED_TABS];
  const holders = box.workspaces.map((w) => w.name).join(', ');

  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-col',
        // The Bulletin's own colour, under the bars too.
        place.tab === BULLETIN_TAB && 'bg-card',
      )}
    >
      <SetPageTitle title={workspace.name} />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 bg-info/10 px-6 py-2 text-sm text-info-ink">
        <p className="min-w-0 flex-1 basis-72">
          <strong className="font-semibold">{workspace.name}</strong>, shared from {box.name}. Read
          only and live; nothing is stored here.
          {holders && ` Linked to: ${holders}.`}
        </p>
        <a
          href={itemOnBox(
            box,
            place.tab,
            (place.tab === BULLETIN_TAB ? at.ws : place.item) ?? undefined,
          )}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex shrink-0 items-center gap-1.5 font-medium hover:underline"
        >
          Open on {box.name}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
      </div>
      {place.item ? (
        <SharedItem key={place.item} {...view} id={place.item} />
      ) : deciding ? (
        <div className="flex justify-center p-10">
          <Spinner />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-6 py-3">
            <Tabs value={place.tab} onValueChange={(tab) => go({ tab: tab as SharedScreen })}>
              <TabsList>
                {tabs.map((tab) => (
                  <TabsTrigger key={tab} value={tab}>
                    {TAB_LABELS[tab]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
            {place.tab !== BULLETIN_TAB && (
              <SharedSearchBox
                key={place.tab}
                value={place.q}
                onSearch={(q) => go({ q }, true)}
                placeholder={`Search ${TAB_LABELS[place.tab].toLowerCase()} in ${workspace.name}…`}
              />
            )}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
            {place.tab === BULLETIN_TAB ? (
              bulletin.data && <SharedBulletin {...view} board={bulletin.data} />
            ) : place.tab === 'apps' ? (
              <SharedApps {...view} />
            ) : place.q ? (
              <SharedSearchResults {...view} tab={place.tab} />
            ) : place.tab === 'files' ? (
              <SharedFiles {...view} />
            ) : place.tab === 'pages' ? (
              <SharedPages {...view} />
            ) : (
              <SharedNotes {...view} />
            )}
          </div>
        </>
      )}
    </div>
  );
}
