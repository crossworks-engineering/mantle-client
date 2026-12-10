'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { DebugPager, DebugSearchBox } from '@/components/debug/list-nav';
import { fmtRelative, fmtShort } from '../format';
import type { DigestRow } from '@mantle/client-types';

const PAGE_SIZE = 25;

type DigestsData = { digests: DigestRow[]; total: number };

/** Data-free digests list: fetches GET /api/debug/digests keyed on the URL's
 *  page/q (the DebugSearchBox + DebugPager keep those in the URL). */
export function DigestsClient({ page, query }: { page: number; query: string }) {
  const digestsQuery = useQuery({
    queryKey: ['debug', 'digests', { page, query }],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(page) });
      if (query) p.set('q', query);
      return apiFetch<DigestsData>(`/api/debug/digests?${p.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const digests = digestsQuery.data?.digests ?? [];
  const total = digestsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <SectionCard
        title="Conversation digests"
        actions={
          <div className="w-56">
            <DebugSearchBox placeholder="Search digests…" />
          </div>
        }
        bodyClassName={digests.length > 0 ? 'p-0 md:p-0' : undefined}
      >
        {digestsQuery.isPending ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : digestsQuery.isError ? (
          <p className="text-sm text-muted-foreground">Couldn&apos;t load digests.</p>
        ) : digests.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {query
              ? 'No digests match your search.'
              : 'No digests yet. One appears once a chat crosses the summarizer threshold.'}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {digests.map((d) => (
              <li key={d.id} className="px-4 py-3 text-sm md:px-5">
                {d.topic && <div className="mb-1 text-sm font-semibold">{d.topic}</div>}
                <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 text-xs text-muted-foreground">
                  <span className="font-mono">{d.telegramChatId ?? d.chatId.slice(0, 8)}</span>
                  <span>·</span>
                  <span>
                    {fmtShort(d.periodStart)} → {fmtShort(d.periodEnd)}
                  </span>
                  <span>·</span>
                  <span>{d.sourceTurnCount} turns</span>
                  <span>·</span>
                  <span>
                    via <code className="font-mono">{d.model}</code>{' '}
                    {d.agent && <span>({d.agent})</span>}
                  </span>
                  <span className="ml-auto">{fmtRelative(d.createdAt)}</span>
                </div>
                <p className="mt-2 whitespace-pre-wrap text-sm">{d.summary}</p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <DebugPager page={page} totalPages={totalPages} total={total} />
    </>
  );
}
