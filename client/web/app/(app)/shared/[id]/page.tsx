import { Suspense } from 'react';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { SharedClient } from './shared-client';

/**
 * /shared/[id]: a workspace another box shares, read only and live from that
 * box (lib/shared-boxes.ts). `[id]` is `<box>.<workspace>`; the tab, the
 * folder, the search and the open item are in the query.
 */
export default function SharedPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-full items-center justify-center">
          <Spinner />
        </div>
      }
    >
      <SharedClient />
    </Suspense>
  );
}
