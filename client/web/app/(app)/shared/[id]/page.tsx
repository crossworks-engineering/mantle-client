import { Suspense } from 'react';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { SharedEntry } from './shared-entry';

/**
 * /shared/[id]: a workspace another box shares, `[id]` being
 * `<box>.<workspace>`. It opens the first of its screens that has something
 * to show, /shared/[id]/[kind], or says why there is none.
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
      <SharedEntry />
    </Suspense>
  );
}
