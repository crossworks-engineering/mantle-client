'use client';

import type { ReactNode } from 'react';
import { solidPane, usePageSolid } from '@/app/(app)/pages/page-layout';
import { ViewWidthPane, ViewWidthSwitch, useViewWidth } from '@/components/layout/view-width';
import { cn } from '@mantle/web-ui/lib/utils';
import type { KbPlace } from '@/lib/kb';

/** The bar over every screen of the knowledge base, and the screen under it,
 *  at the width the login chose. A new `place` starts at its top. */
export function KbFrame({
  place,
  bar,
  children,
}: {
  place: KbPlace;
  /** Before the width. None where there is nothing to choose. */
  bar?: ReactNode;
  children: ReactNode;
}) {
  // The page background the reader of Pages has, by the same switch.
  const [solid] = usePageSolid();
  const [width, setWidth] = useViewWidth('kb');
  return (
    <div className={cn('flex h-full min-h-0 flex-col', solidPane(solid))}>
      <div
        className={cn(
          'h-11 shrink-0 items-center gap-2 border-b border-border px-3',
          // A phone has no width to choose.
          bar ? 'flex' : 'hidden md:flex',
        )}
      >
        <div className="flex min-w-0 flex-1 items-center gap-2">{bar}</div>
        <ViewWidthSwitch width={width} onWidth={setWidth} />
      </div>
      <div className="min-h-0 flex-1">
        <ViewWidthPane id="kb" width={width} onWidth={setWidth} defaultSize="1280px">
          <div
            key={[place.edit, place.section, place.item?.id].join(':')}
            className="group/kb h-full overflow-y-auto [scrollbar-gutter:stable] scrollbar-thin"
            // The reader sets the width: text takes it (KB_TEXT, KB_LIST).
            data-wide={width === 'centred' ? undefined : ''}
          >
            <div
              className={cn(
                '@container px-4 py-8 md:px-8',
                width === 'centred' && 'mx-auto max-w-7xl',
              )}
            >
              {children}
            </div>
          </div>
        </ViewWidthPane>
      </div>
    </div>
  );
}
