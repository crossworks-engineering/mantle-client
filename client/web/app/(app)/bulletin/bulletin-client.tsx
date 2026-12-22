'use client';

import { useMemo, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Megaphone, Plus, Settings2 } from 'lucide-react';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { Badge } from '@mantle/web-ui/ui/badge';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { BulletinBoardView } from '@/components/bulletin/bulletin-board';
import { BulletinSettingsSheet } from '@/components/bulletin/bulletin-settings';
import { AddCardDialog, CardMenu } from '@/components/bulletin/card-dialogs';
import { useBulletin, useBulletinChange, useBulletins } from '@/components/bulletin/use-bulletin';
import { EmptyState } from '@/components/layout/empty-state';
import { useListWorkspace } from '@/components/workspaces/use-list-workspace';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import { boardToOpen, bulletinHref, type BulletinEntry } from '@/lib/bulletin';
import { useEditionFeaturesLoaded } from '@/lib/use-edition-features';
import { workspaceLabel } from '@/lib/workspaces';

const Loading = () => (
  <div className="flex h-full items-center justify-center">
    <Spinner />
  </div>
);

export function BulletinClient() {
  const on = useEditionFeaturesLoaded();
  if (on === null) return <Loading />;
  if (on.has('atlas')) return <Boards />;
  return (
    <EmptyState
      icon={Megaphone}
      title="The Bulletin is not part of this box"
      description="It belongs to an edition of MantleOS this box does not run."
    />
  );
}

function Boards() {
  const boards = useBulletins();
  const asked = useSearchParams().get('workspace');
  const current = useListWorkspace();
  const info = useShellWorkspaces();
  if (boards.isPending) return <Loading />;
  if (!boards.data) return <Unread onRetry={() => void boards.refetch()} />;
  // The names the switcher uses ("Only you" for a private one).
  const list = boards.data.workspaces.map((b) => {
    const held = info?.workspaces.find((w) => w.id === b.id);
    return held ? { ...b, name: workspaceLabel(held) } : b;
  });
  const open = boardToOpen(list, asked, current);
  if (!open) {
    return (
      <EmptyState
        icon={Megaphone}
        title="No Bulletin yet"
        description="A Bulletin is the front page of a workspace: its news, training and updates. A Moderator of your workspace can make one."
      />
    );
  }
  return <Board key={open.id} entry={open} boards={list} />;
}

const Unread = ({ onRetry }: { onRetry: () => void }) => (
  <EmptyState
    icon={Megaphone}
    title="Could not read the Bulletin"
    description="Try again in a moment."
    action={<Button onClick={onRetry}>Try again</Button>}
  />
);

function Board({ entry, boards }: { entry: BulletinEntry; boards: BulletinEntry[] }) {
  const query = useBulletin(entry.id);
  const change = useBulletinChange(entry.id);
  const toAsset = useAssetUrl();
  const [dialog, setDialog] = useState<'add' | 'settings' | null>(null);
  const board = query.data;
  const shown = useMemo(() => new Set(board?.cards.map((c) => c.id)), [board]);
  if (query.isPending) return <Loading />;
  if (!board) return <Unread onRetry={() => void query.refetch()} />;
  const { settings } = board;
  const workspace = { id: entry.id, name: entry.name };
  const add = (
    <Button onClick={() => setDialog('add')}>
      <Plus aria-hidden />
      Add card
    </Button>
  );

  return (
    <>
      <BulletinBoardView
        kicker={<BoardPicker boards={boards} open={entry.id} />}
        title={board.title || workspace.name}
        intro={board.intro}
        cards={board.cards}
        open={(card) => ({ href: bulletinHref(card) })}
        picture={(id, part) => toAsset(`/api/files/files/${id}?${part}=1`)}
        menu={board.moderator ? (card) => <CardMenu card={card} change={change} /> : undefined}
        actions={
          settings && (
            <div className="flex items-center gap-2">
              {!settings.on && <Badge variant="outline">Off: only Moderators see it</Badge>}
              {board.cards.length > 0 && add}
              <Button
                variant="outline"
                size="icon"
                aria-label="Bulletin settings"
                title="Bulletin settings"
                onClick={() => setDialog('settings')}
              >
                <Settings2 aria-hidden />
              </Button>
            </div>
          )
        }
        empty={
          <EmptyState
            icon={Megaphone}
            title="Nothing on this Bulletin yet"
            description={`The front page of ${workspace.name}: put up the pages, notes, files and presents its users should see first.`}
            action={settings && add}
          />
        }
      />
      {dialog === 'add' && (
        <AddCardDialog
          workspace={workspace}
          shown={shown}
          change={change}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog === 'settings' && settings && (
        <BulletinSettingsSheet
          board={board}
          settings={settings}
          change={change}
          onClose={() => setDialog(null)}
        />
      )}
    </>
  );
}

/** "Bulletin", and which workspace's when the login may open several. */
function BoardPicker({ boards, open }: { boards: BulletinEntry[]; open: string }) {
  const router = useRouter();
  if (boards.length < 2) return 'Bulletin';
  return (
    <span className="flex items-center gap-2">
      Bulletin
      <Select value={open} onValueChange={(id) => router.replace(`/bulletin?workspace=${id}`)}>
        <SelectTrigger size="xs" className="w-auto normal-case" aria-label="Workspace">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {boards.map((b) => (
            <SelectItem key={b.id} value={b.id}>
              {b.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </span>
  );
}
