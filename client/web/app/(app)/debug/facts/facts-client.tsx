'use client';

import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { DebugPager, DebugSearchBox } from '@/components/debug/list-nav';
import { fmtRelative } from '../format';
import type { FactRow } from '@mantle/client-types';

const PAGE_SIZE = 50;

type FactsData = { facts: FactRow[]; total: number };

/** Data-free facts list: fetches GET /api/debug/facts keyed on the URL's page/q. */
export function FactsClient({ page, query }: { page: number; query: string }) {
  const factsQuery = useQuery({
    queryKey: ['debug', 'facts', { page, query }],
    queryFn: () => {
      const p = new URLSearchParams({ page: String(page) });
      if (query) p.set('q', query);
      return apiFetch<FactsData>(`/api/debug/facts?${p.toString()}`);
    },
    placeholderData: (prev) => prev,
  });

  const factRows = factsQuery.data?.facts ?? [];
  const total = factsQuery.data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <>
      <SectionCard
        title="Extracted facts (profile)"
        actions={
          <div className="w-56">
            <DebugSearchBox placeholder="Search facts…" />
          </div>
        }
        bodyClassName={factRows.length > 0 ? 'p-0 md:p-0' : undefined}
      >
        {factsQuery.isPending ? (
          <div className="flex justify-center py-10">
            <Spinner />
          </div>
        ) : factsQuery.isError ? (
          <p className="text-sm text-muted-foreground">Couldn&apos;t load facts.</p>
        ) : factRows.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {query ? (
              'No facts match your search.'
            ) : (
              <>
                No facts yet. Set up an <code>extractor</code> agent at{' '}
                <a href="/settings/agents" className="underline">
                  /settings/agents
                </a>{' '}
                and ingest some content (or run <code>bun run extract:backfill</code>).
              </>
            )}
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {factRows.map((f) => (
              <li key={f.id} className="px-4 py-2 text-sm md:px-5">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                  <span className="rounded-sm bg-muted px-1.5 py-0.5 uppercase tracking-wider">
                    {f.kind}
                  </span>
                  {f.entityName && (
                    <span>
                      <strong>{f.entityName}</strong>{' '}
                      <span className="text-muted-foreground/70">({f.entityKind})</span>
                    </span>
                  )}
                  {f.confidence < 1 && (
                    <span className="text-warning-ink">confidence {f.confidence.toFixed(2)}</span>
                  )}
                  {f.sourceTitle && (
                    <span className="text-muted-foreground/70">← {f.sourceTitle.slice(0, 40)}</span>
                  )}
                  <span className="ml-auto">{fmtRelative(f.createdAt)}</span>
                </div>
                <p className="mt-1 text-sm">{f.content}</p>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <DebugPager page={page} totalPages={totalPages} total={total} />
    </>
  );
}
