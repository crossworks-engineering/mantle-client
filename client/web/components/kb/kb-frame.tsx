'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { solidPane, usePageSolid } from '@/app/(app)/pages/page-layout';
import { cn } from '@mantle/web-ui/lib/utils';
import { kbHref, type KbEntry } from '@/lib/kb';
import { PagesViewSwitch } from './pages-view-switch';

/** The bar over every screen of the knowledge base, and the screen under it.
 *  `place` names the screen: a new one starts at its top. */
export function KbFrame({
  kbs,
  workspace,
  place,
  actions,
  children,
}: {
  kbs: readonly KbEntry[];
  workspace: string;
  place: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const router = useRouter();
  // The page background the reader of Pages has, by the same switch.
  const [solid] = usePageSolid();
  return (
    <div className={cn('flex h-full min-h-0 flex-col', solidPane(solid))}>
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-border px-3">
        <PagesViewSwitch view="kb" workspace={workspace} />
        {kbs.length > 1 && (
          <Select value={workspace} onValueChange={(id) => router.push(kbHref(id))}>
            <SelectTrigger size="xs" className="w-auto min-w-0" aria-label="Workspace">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {kbs.map((k) => (
                <SelectItem key={k.id} value={k.id}>
                  {k.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <div className="ml-auto flex shrink-0 items-center gap-2">{actions}</div>
      </div>
      <div key={place} className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        <div className="@container mx-auto max-w-7xl px-4 py-8 md:px-8">{children}</div>
      </div>
    </div>
  );
}
