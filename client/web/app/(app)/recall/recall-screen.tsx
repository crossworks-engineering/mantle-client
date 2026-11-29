'use client';

import { useSearchParams } from 'next/navigation';
import { useRouteParams } from '@/lib/route-params';
import { RecallV2Client, type RecallV2View } from './v2/recall-v2-client';

/** The Recall screen: the native map editor, from the address. */
export function RecallScreen() {
  // The open map is the address (`/recall/<id>`); an old `?selected=` link
  // still opens it (and the pin moves it to the address). The rest are query
  // params: `view`, `card`, `q`, `page` and `list`.
  const routeId = useRouteParams<{ id?: string }>('/recall/[id]').id;
  const sp = useSearchParams();
  const selected =
    (typeof routeId === 'string' ? decodeURIComponent(routeId) : null) ??
    (sp.get('selected')?.trim() || null);
  const view = sp.get('view')?.trim() || null;
  const card = sp.get('card')?.trim() || null;
  const q = sp.get('q')?.trim() || '';
  const page = Math.max(1, Number.parseInt(sp.get('page') ?? '1', 10) || 1);
  const v: RecallV2View = view === 'graph' || view === 'revisions' ? view : 'cards';
  return <RecallV2Client selected={selected} view={v} card={card} q={q} page={page} />;
}
