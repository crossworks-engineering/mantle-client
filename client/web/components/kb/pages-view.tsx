'use client';

import { useEffect, type ReactNode } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useListWorkspace } from '@/components/workspaces/use-list-workspace';
import { kbHref, kbPlaceOf, kbToOpen } from '@/lib/kb';
import { KbClient } from './kb-client';
import { useKbs } from './use-kb';

/**
 * Which view of Pages the address asks for: a place in a knowledge base
 * (`?kb=`), or the folders (`children`). Bare `/pages` opens the knowledge
 * base of the workspace in view when it has one (Jason, 2026-12-28), and
 * the folders when it has none.
 */
export function PagesView({ children }: { children: ReactNode }) {
  const router = useRouter();
  const params = useSearchParams();
  const bare = usePathname() === '/pages' && params.toString() === '';
  const place = kbPlaceOf(params);
  const current = useListWorkspace();
  const kbs = useKbs();
  const open = bare && kbs.data ? kbToOpen(kbs.data, current)?.id : undefined;
  useEffect(() => {
    if (open) router.replace(kbHref(open));
  }, [open, router]);

  if (place) return <KbClient place={place} />;
  if (open || (bare && kbs.isPending)) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    );
  }
  return <>{children}</>;
}
