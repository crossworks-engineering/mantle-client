'use client';

import { useCallback, useMemo, useRef, type ReactNode } from 'react';
import type { JSONContent } from '@tiptap/react';
import { revealInFolds } from '@mantle/share-ui/heading-fold-dom';
import { PageOutline } from '@mantle/web-ui/page-outline';
import { buildPageToc } from '@mantle/content-core/page-toc';
import { scrollBehavior } from '@mantle/web-ui/lib/motion';
import { OUTLINE_ASIDE, PAGE_BODY } from './page-layout';

/**
 * A page being read: the outline rail (left, wide screens) and the text,
 * which fills the rest. The rail shrinks to its button when collapsed, so the
 * text moves left with it. `children` draws `doc`.
 */
export function PageReadBody({ doc, children }: { doc: JSONContent; children: ReactNode }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  const toc = useMemo(() => buildPageToc(doc), [doc]);

  // PageView renders through TipTap, which writes block ids as `data-block-id`
  // (block-id.ts avoids the native `id` on purpose). PageOutline's default jump
  // uses getElementById, which only works on the server-rendered share/print
  // surface — so this surface supplies its own.
  const jumpToBlock = useCallback((id: string) => {
    const el = bodyRef.current?.querySelector(`[data-block-id="${CSS.escape(id)}"]`);
    revealInFolds(el); // a heading in a folded section opens first
    el?.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, []);

  return (
    <div className="flex w-full gap-6" ref={bodyRef}>
      {toc.length > 0 && (
        <aside className={OUTLINE_ASIDE}>
          <div className="sticky top-6 max-h-[calc(100vh-9rem)] overflow-y-auto scrollbar-thin">
            <PageOutline entries={toc} onJump={jumpToBlock} />
          </div>
        </aside>
      )}
      <div className={PAGE_BODY} data-testid="page-body">
        {children}
      </div>
    </div>
  );
}
