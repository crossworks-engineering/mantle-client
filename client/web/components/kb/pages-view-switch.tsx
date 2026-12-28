'use client';

import { useRouter } from 'next/navigation';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import { useListWorkspace } from '@/components/workspaces/use-list-workspace';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import { PAGES_FOLDERS, kbForButton, kbHref } from '@/lib/kb';
import { useKbs } from './use-kb';

/** Folders or Knowledge base: the same switch, in the same place, on both
 *  views of Pages. */
export function PagesViewSwitch({
  view,
  workspace,
}: {
  view: 'folders' | 'kb';
  /** Whose knowledge base it opens. */
  workspace: string;
}) {
  const router = useRouter();
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={view}
      onValueChange={(v) =>
        v && v !== view && router.push(v === 'kb' ? kbHref(workspace) : PAGES_FOLDERS)
      }
      aria-label="View"
    >
      <ToggleGroupItem value="folders">Folders</ToggleGroupItem>
      <ToggleGroupItem value="kb">Knowledge base</ToggleGroupItem>
    </ToggleGroup>
  );
}

/** The switch over the folders of Pages, for a Moderator also to a knowledge
 *  base that is not made yet. Nothing for a login with none to open. */
export function KbFromFolders() {
  const { data: kbs = [] } = useKbs();
  const current = useListWorkspace();
  const info = useShellWorkspaces();
  const kb = kbForButton(
    kbs,
    current,
    (id) => info?.workspaces.find((w) => w.id === id)?.private === true,
  );
  if (!kb) return null;
  return (
    <div className="flex h-11 shrink-0 items-center border-b border-border px-3">
      <PagesViewSwitch view="folders" workspace={kb.id} />
    </div>
  );
}
