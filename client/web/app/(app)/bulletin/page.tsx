import { Suspense } from 'react';
import { SetPageTitle } from '@/components/layout/page-title';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { BulletinClient } from './bulletin-client';

/**
 * /bulletin: the front page of a workspace of this box, an edition feature
 * behind the `atlas` switch (lib/edition-features.ts). `?workspace=<id>`
 * names one; without it, the current workspace's.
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
