'use client';

import type { ReactNode } from 'react';
import { solidPane, usePageSolid } from '@/app/(app)/pages/page-layout';
import { cn } from '@mantle/web-ui/lib/utils';
import type { KbPlace } from '@/lib/kb';

/** The bar over every screen of the knowledge base, and the screen under it.
 *  A new `place` starts at its top. */
export function KbFrame({
  place,
  bar,
  children,
}: {
  place: KbPlace;
  /** None where there is nothing to choose. */
  bar?: ReactNode;
  children: ReactNode;
}) {
  // The page background the reader of Pages has, by the same switch.
  const [solid] = usePageSolid();
  return (
    <div className={cn('flex h-full min-h-0 flex-col', solidPane(solid))}>
      {bar && (
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
          {bar}
        </div>
      )}
      <div
        key={[place.edit, place.section, place.item?.id].join(':')}
        className="min-h-0 flex-1 overflow-y-auto scrollbar-thin"
      >
        <div className="@container mx-auto max-w-7xl px-4 py-8 md:px-8">{children}</div>
      </div>
    </div>
  );
}
