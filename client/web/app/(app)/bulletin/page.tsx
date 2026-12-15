import { Suspense } from 'react';
import { SetPageTitle } from '@/components/layout/page-title';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { BulletinClient } from './bulletin-client';

/**
 * /bulletin: the Bulletin board, an edition feature behind the `bulletin`
 * switch (lib/edition-features.ts). Cards from the bulletin feed table on
 * the source box; `?item=<id>` reads a page here.
 */
export default function BulletinPage() {
  return (
    <>
      <SetPageTitle title="Bulletin" />
      <Suspense
        fallback={
          <div className="flex h-full items-center justify-center">
            <Spinner />
          </div>
        }
      >
        <BulletinClient />
      </Suspense>
    </>
  );
}
