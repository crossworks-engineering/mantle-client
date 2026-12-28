import { Suspense } from 'react';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { SharedClient } from './shared-client';

/**
 * /shared/[id]/[kind]: one screen of a workspace another box shares, read
 * only and live from that box (lib/shared-boxes.ts): its Bulletin, Files,
 * Notes, Pages or Apps, each laid out as this box's own. The folder, the
 * search and the open item are in the query.
 */
export default function SharedKindPage() {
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
