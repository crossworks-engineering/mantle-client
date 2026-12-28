'use client';

import { useMemo } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Boxes } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { EmptyState } from '@/components/layout/empty-state';
import { SetPageTitle } from '@/components/layout/page-title';
import { useSharedBoxes } from '@/components/shared/shared-queries';
import { useRouteParams } from '@/lib/route-params';
import {
  sharedRefOf,
  type SharedBox,
  type SharedRef,
  type SharedWorkspace,
} from '@/lib/shared-boxes';

type Found = {
  at: SharedRef | null;
  box?: SharedBox;
  workspace?: SharedWorkspace;
  /** A box is still being asked. */
  pending: boolean;
  /** The box did not answer. */
  silent: boolean;
};

/** The shared workspace the address names. */
export function useSharedWorkspace(): Found {
  const { id } = useRouteParams<{ id?: string }>('/shared/[id]');
  // One object per address: queries and stable callbacks hang on it.
  const at = useMemo(() => sharedRefOf(id), [id]);
  const { states, pending, error } = useSharedBoxes();
  const state = states.find((s) => s.box.id === at?.box);
  return {
    at,
    box: state?.box,
    workspace: state?.workspaces?.find((w) => w.id === at?.ws),
    pending,
    silent: error || state?.workspaces === null,
  };
}

/** In place of a shared workspace that is not there to show. */
export function SharedMissing({ box, workspace, pending, silent }: Found) {
  const client = useQueryClient();
  return (
    <>
      <SetPageTitle title="Shared" />
      {silent ? (
        <EmptyState
          icon={Boxes}
          title={box ? `${box.name} does not answer` : 'Could not read the shared boxes'}
          description="A shared workspace is read live from its own box, and nothing of it is stored here. Try again in a moment."
          action={
            <Button onClick={() => void client.invalidateQueries({ queryKey: ['shared'] })}>
              Try again
            </Button>
          }
        />
      ) : pending ? (
        <div className="flex h-full items-center justify-center">
          <Spinner />
        </div>
      ) : workspace ? (
        <EmptyState
          icon={Boxes}
          title={`${workspace.name} has nothing to show yet`}
          description="Its files, notes, pages and apps show here when it has some."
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
