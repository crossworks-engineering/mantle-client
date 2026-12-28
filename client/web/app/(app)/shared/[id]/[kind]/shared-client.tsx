'use client';

import { useRouter, useSearchParams } from 'next/navigation';
import { ExternalLink, RefreshCw } from 'lucide-react';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { EmptyState } from '@/components/layout/empty-state';
import { SetPageTitle } from '@/components/layout/page-title';
import { treeSearchOf } from '@/components/item-tree/use-tree-search';
import { useRouteParams } from '@/lib/route-params';
import {
  BULLETIN,
  SHARED_SCREEN_NAMES,
  itemOnBox,
  sharedHref,
  sharedScreenOf,
  type SharedBox,
  type SharedRef,
  type SharedScreen,
  type SharedWorkspace,
} from '@/lib/shared-boxes';
import { SharedMissing, useSharedWorkspace } from '../shared-workspace';
import { SharedApps } from './shared-apps';
import { SharedBulletin } from './shared-bulletin';
import { SharedFiles } from './shared-files';
import { SharedKb, useSharedKbPlace } from './shared-kb';
import {
  SharedDraws,
  SharedEvents,
  SharedFormulas,
  SharedNotes,
  SharedPages,
  SharedPresents,
  SharedRecall,
  SharedSecrets,
  SharedTables,
} from './shared-lists';
import { SharedTasks } from './shared-tasks';

/** Where the screen stands: all of it is in the address, so Back works and
 *  a link opens the same view. */
export type SharedPlace = {
  folder: string | null;
  item: string | null;
  /** Files: the newest changes in every folder. */
  recent: boolean;
  /** Tasks: the board, not the tree. */
  board: boolean;
  /** Recall: the map as a graph, not its cards; and the open card. */
  graph: boolean;
  card: string | null;
  /** The tree's search, which its box writes here (use-tree-search.ts). */
  q: string;
};

/** What every part of a screen needs. */
export type SharedView = {
  at: SharedRef;
  box: SharedBox;
  workspace: SharedWorkspace;
  place: SharedPlace;
  /** Go somewhere on this screen; what is left out is cleared. */
  go: (to: Partial<SharedPlace>) => void;
};

const SCREENS = {
  bulletin: SharedBulletin,
  files: SharedFiles,
  notes: SharedNotes,
  pages: SharedPages,
  draw: SharedDraws,
  present: SharedPresents,
  tables: SharedTables,
  formulas: SharedFormulas,
  apps: SharedApps,
  tasks: SharedTasks,
  events: SharedEvents,
  recall: SharedRecall,
  secrets: SharedSecrets,
} satisfies Record<SharedScreen, (view: SharedView) => React.ReactNode>;

export function SharedClient() {
  const { kind } = useRouteParams<{ kind?: string }>('/shared/[id]/[kind]');
  const found = useSharedWorkspace();
  const { at, box, workspace } = found;
  const screen = sharedScreenOf(kind);
  if (!at || !box || !workspace || !screen) return <SharedMissing {...found} />;
  return (
    // By address: another workspace, or another kind, starts afresh.
    <SharedScreenView
      key={sharedHref(at, screen)}
      at={at}
      box={box}
      workspace={workspace}
      screen={screen}
    />
  );
}

function SharedScreenView({
  at,
  box,
  workspace,
  screen,
}: {
  at: SharedRef;
  box: SharedBox;
  workspace: SharedWorkspace;
  screen: SharedScreen;
}) {
  const router = useRouter();
  const params = useSearchParams();
  const place: SharedPlace = {
    folder: params.get('folder'),
    item: params.get('item'),
    recent: params.get('view') === 'recent',
    board: params.get('view') === 'board',
    graph: params.get('view') === 'graph',
    card: params.get('card'),
    q: treeSearchOf(params),
  };
  const kbPlace = useSharedKbPlace(workspace);
  const kb = screen === 'pages' ? kbPlace : null;
  const go = ({
    folder = null,
    item = null,
    recent = false,
    board = false,
    graph = false,
    card = null,
  }: Partial<SharedPlace>) =>
    router.push(
      // An item opened from a search keeps the search beside it.
      sharedHref(at, screen, {
        folder,
        item,
        card,
        view:
          (recent && 'recent') ||
          (board && 'board') ||
          (graph && 'graph') ||
          // The bare address of Pages is the knowledge base, where there is one.
          (screen === 'pages' && workspace.kb && !item && 'folders') ||
          null,
        q: item ? place.q : null,
      }),
    );
  const Screen = SCREENS[screen];

  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-col',
        // The Bulletin's own colour.
        screen === BULLETIN && 'bg-card',
      )}
    >
      <SetPageTitle title={`${SHARED_SCREEN_NAMES[screen]} · ${workspace.name}`} />
      <div className="min-h-0 flex-1">
        {screen === 'pages' && workspace.kb === undefined ? (
          // Its box has not said yet whether they open on a knowledge base.
          <div className="flex h-full items-center justify-center">
            <Spinner />
          </div>
        ) : kb ? (
          <SharedKb at={at} box={box} workspace={workspace} place={kb} />
        ) : screen !== BULLETIN && !workspace.items ? (
          <EmptyState
            icon={RefreshCw}
            title={`${box.name} needs an update`}
            description={`It runs a version that cannot show its folders here yet. Ask its Admin to update it. Until then, open the workspace on ${box.name}.`}
            action={
              <Button asChild>
                <a
                  href={itemOnBox(box, screen, place.item ?? undefined)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Open on {box.name}
                  <ExternalLink aria-hidden />
                </a>
              </Button>
            }
          />
        ) : (
          <Screen at={at} box={box} workspace={workspace} place={place} go={go} />
        )}
      </div>
    </div>
  );
}
