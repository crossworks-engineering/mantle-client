'use client';

/**
 * The workspace's Bulletin on its own screen (mantle docs/bulletin.md): its
 * front page of cards, off until a Moderator of the workspace turns it on
 * here. Everyone else reads which it is. A box from before the Bulletin was
 * on every box answers nothing, and the section stays away.
 */
import { useId } from 'react';
import Link from 'next/link';
import { Button } from '@mantle/web-ui/ui/button';
import { Field, FieldDescription, FieldLabel } from '@mantle/web-ui/ui/field';
import { Switch } from '@mantle/web-ui/ui/switch';
import { useToast } from '@mantle/web-ui/ui/toast';
import { useBulletinChange, useBulletins } from '@/components/bulletin/use-bulletin';
import { workspaceErrorText, type Workspace } from '@/lib/workspaces';
import { WorkspaceSection } from './workspace-section';

export function BulletinSection({ workspace }: { workspace: Workspace }) {
  const id = useId();
  const toast = useToast();
  const boards = useBulletins();
  const change = useBulletinChange(workspace.id);
  if (!boards.data) return null;
  // The list names the boards that are on, and every one the login moderates.
  const board = boards.data.workspaces.find((b) => b.id === workspace.id);
  const on = change.isPending ? change.variables.on === true : !!board?.on;
  const open = board && (
    <Button asChild variant="outline" size="sm">
      <Link href={`/bulletin?workspace=${workspace.id}`}>Open the Bulletin</Link>
    </Button>
  );
  return (
    <WorkspaceSection
      title="Bulletin"
      labelledBy="workspace-bulletin"
      description="The front page of this workspace: the pages, notes, files and presents its users should see first."
    >
      {board?.moderator && !workspace.archived ? (
        <div className="flex flex-col items-start gap-3">
          <Field orientation="horizontal">
            <FieldLabel htmlFor={id}>Show the Bulletin</FieldLabel>
            <Switch
              id={id}
              checked={on}
              disabled={change.isPending}
              aria-describedby={`${id}-hint`}
              onCheckedChange={(next) =>
                change.mutate(
                  { on: next },
                  {
                    onSuccess: () =>
                      toast.success(next ? 'The Bulletin is on.' : 'The Bulletin is off.'),
                    onError: (err) =>
                      toast.error(workspaceErrorText(err, 'Could not change the Bulletin.')),
                  },
                )
              }
            />
          </Field>
          <FieldDescription id={`${id}-hint`}>
            On, every user of this workspace has Bulletin in the menu, and a linked box that reads
            this workspace shows it too. Off, only its Moderators see it.
          </FieldDescription>
          {open}
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm">{on ? 'On' : 'Off'}</p>
          {on && open}
        </div>
      )}
    </WorkspaceSection>
  );
}
