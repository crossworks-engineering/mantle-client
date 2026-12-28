'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { sharedHref, sharedScreenOf, sharedScreens } from '@/lib/shared-boxes';
import { SharedMissing, useSharedWorkspace } from './shared-workspace';

/** The bare address of a shared workspace: on to its first screen. An
 *  address from before each kind had its own (`?tab=`) keeps its item. */
export function SharedEntry() {
  const router = useRouter();
  const params = useSearchParams();
  const found = useSharedWorkspace();
  const { at, workspace, pending } = found;
  const asked = sharedScreenOf(params.get('tab'));
  // Without a tab the answer waits for the Bulletin, which comes first.
  const screen = asked ?? (workspace && !pending ? sharedScreens(workspace)[0] : undefined);
  const to =
    at && workspace && screen
      ? sharedHref(at, screen, { folder: params.get('folder'), item: params.get('item') })
      : null;
  useEffect(() => {
    if (to) router.replace(to);
  }, [to, router]);

  if (to || (workspace && pending)) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    );
  }
  return <SharedMissing {...found} />;
}
