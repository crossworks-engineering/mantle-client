'use client';

import { useId } from 'react';
import { useRouter } from 'next/navigation';
import { BookOpen, Pencil } from 'lucide-react';
import { Badge } from '@mantle/web-ui/ui/badge';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { EmptyState } from '@/components/layout/empty-state';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import { PAGES_FOLDERS, kbHref, type KbEntry, type KbPlace } from '@/lib/kb';
import { workspaceLabel } from '@/lib/workspaces';
import { KbEditor, KbEditorActions } from './kb-editor';
import { KbFrame } from './kb-frame';
import { KbItemBody } from './kb-item';
import type { KbHref } from './kb-parts';
import { KbScreens } from './kb-screens';
import { PagesViewSwitch } from './pages-view-switch';
import { ownKb, useKbChange, useKbHome, useKbs } from './use-kb';

type Place = { workspace: string } & Required<KbPlace>;

/** The knowledge base of one workspace of this box, at the place its address
 *  names. */
export function KbClient({ place }: { place: Place }) {
  const kbs = useKbs();
  const info = useShellWorkspaces();
  // The names the switcher uses ("Only you" for a private one).
  const list = (kbs.data ?? []).map((k) => {
    const held = info?.workspaces.find((w) => w.id === k.id);
    return held ? { ...k, name: workspaceLabel(held) } : k;
  });
  return <Kb key={place.workspace} place={place} kbs={list} />;
}

function Kb({ place, kbs }: { place: Place; kbs: readonly KbEntry[] }) {
  const { workspace } = place;
  const router = useRouter();
  const formId = useId();
  const source = ownKb(workspace);
  const home = useKbHome(source);
  const change = useKbChange(workspace);
  const href: KbHref = (to) => kbHref(workspace, to);
  const settings = home.data?.settings;
  const editing = place.edit && !!settings;
  const toHome = () => router.push(href());
  const toEditor = () => router.push(href({ edit: true }));

  return (
    <KbFrame
      place={place}
      bar={
        <>
          <PagesViewSwitch view="kb" folders={PAGES_FOLDERS} kb={href()} />
          {kbs.length > 1 && (
            <Select value={workspace} onValueChange={(id) => router.push(kbHref(id))}>
              <SelectTrigger size="xs" className="w-auto min-w-0" aria-label="Workspace">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {kbs.map((k) => (
                  <SelectItem key={k.id} value={k.id}>
                    {k.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            {editing ? (
              <KbEditorActions form={formId} pending={change.isPending} onCancel={toHome} />
            ) : (
              settings &&
              settings.sections.length > 0 && (
                <>
                  {!settings.on && <Badge variant="outline">Off: only Moderators see it</Badge>}
                  <Button variant="outline" size="sm" onClick={toEditor}>
                    <Pencil aria-hidden />
                    Edit layout
                  </Button>
                </>
              )
            )}
          </div>
        </>
      }
    >
      {editing ? (
        <KbEditor
          home={home.data!}
          settings={settings}
          form={formId}
          change={change}
          onDone={toHome}
        />
      ) : (
        <KbScreens
          source={source}
          place={place}
          href={href}
          unread="It may have moved, or you may not have access to it. Try again in a moment."
          body={(item) => <KbItemBody item={item} href={href} />}
          empty={({ moderator, workspace: { name } }) => (
            <EmptyState
              icon={BookOpen}
              title="No knowledge base yet"
              description={
                moderator
                  ? `Show the pages, files and presents of ${name} in sections people can find their way in. They stay in their folders.`
                  : 'A Moderator of this workspace can make one.'
              }
              action={moderator && <Button onClick={toEditor}>Make the knowledge base</Button>}
            />
          )}
        />
      )}
    </KbFrame>
  );
}
