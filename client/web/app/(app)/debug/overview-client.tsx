'use client';

import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { formatDateTime, localDay } from '@mantle/web-ui/lib/format-datetime';
import { formatDuration, formatMicroUsd } from '@mantle/web-ui/traces-format';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import type { ContentIndexCoverage, DuplicateEdgeStats } from '@mantle/client-types';
import type {
  AgentSpend,
  CacheHitStats,
  DailySpend,
  DuplicateSuppression,
  FactCostCapStats,
  RecentFailure,
  TopError,
  Traffic,
} from '@mantle/client-types';

type OverviewData = {
  traffic24h: Traffic;
  spend7d: AgentSpend[];
  cache7d: CacheHitStats;
  errors7d: TopError[];
  recentFails: RecentFailure[];
  daily14d: DailySpend[];
  dupes: DuplicateEdgeStats;
  coverage: ContentIndexCoverage;
  dupCalls7d: DuplicateSuppression[];
  factCap7d: FactCostCapStats[];
};

/** Data-free Debug overview: fetches the whole health bundle from
 *  GET /api/debug/overview and renders the dashboard. */
export function OverviewClient() {
  const overviewQuery = useQuery({
    queryKey: ['debug', 'overview'],
    queryFn: () => apiFetch<OverviewData>('/api/debug/overview'),
  });

  if (overviewQuery.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  if (overviewQuery.isError && !overviewQuery.data) {
    return (
      <p className="rounded-xl border border-border bg-card px-4 py-6 text-sm text-muted-foreground">
        Couldn&apos;t load the debug overview.
      </p>
    );
  }

  const {
    traffic24h,
    spend7d,
    cache7d,
    errors7d,
    recentFails,
    daily14d,
    dupes,
    coverage,
    dupCalls7d,
    factCap7d,
  } = overviewQuery.data;

  const dupCallTotal = dupCalls7d.reduce((a, b) => a + b.count, 0);
  const factCapDropped = factCap7d.reduce((a, b) => a + b.factsDropped, 0);
  const maxDaily = daily14d.reduce((m, d) => Math.max(m, d.costMicroUsd), 0);
  const totalSpend = spend7d.reduce((sum, r) => sum + r.costMicroUsd, 0);
  const cacheTotal = cache7d.hits + cache7d.misses;
  const cachePct = cacheTotal > 0 ? (cache7d.hits / cacheTotal) * 100 : 0;
  const successRate24 =
    traffic24h.count > 0
      ? ((traffic24h.count - traffic24h.errorCount) / traffic24h.count) * 100
      : 100;

  return (
    <>
      {/* ─── Dashboard widgets ──────────────────────────────────────────── */}
      <section className="grid gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        <StatCard
          title="Last 24h"
          primary={`${traffic24h.count} traces`}
          secondary={
            traffic24h.count === 0
              ? '—'
              : `${successRate24.toFixed(0)}% success · avg ${formatDuration(traffic24h.avgMs)}`
          }
          accent={traffic24h.errorCount > 0 ? 'amber' : 'emerald'}
        />
        <StatCard
          title="Token spend (7d)"
          primary={formatMicroUsd(totalSpend)}
          secondary={
            spend7d.length === 0
              ? '—'
              : spend7d
                  .slice(0, 2)
                  .map((a) => `${a.agentName ?? 'unknown'}: ${formatMicroUsd(a.costMicroUsd)}`)
                  .join(' · ')
          }
        />
        <StatCard
          title="Embed cache (7d)"
          primary={cacheTotal === 0 ? '—' : `${cachePct.toFixed(0)}% hit`}
          secondary={
            cacheTotal === 0
              ? 'no embed activity'
              : `${cache7d.hits} hits · ${cache7d.misses} misses · ${cache7d.apiCalls} api calls`
          }
        />
        <StatCard
          title="Failures (7d)"
          primary={`${errors7d.reduce((a, b) => a + b.count, 0)}`}
          secondary={
            errors7d.length === 0
              ? 'all clean'
              : `${errors7d.length} distinct error${errors7d.length === 1 ? '' : 's'}`
          }
          accent={errors7d.length > 0 ? 'red' : 'emerald'}
        />
        <StatCard
          title="Duplicate edges"
          primary={dupes.redundant === 0 ? 'clean' : `${dupes.redundant}`}
          secondary={
            dupes.redundant === 0
              ? 'no duplicates'
              : `${dupes.groups} link${dupes.groups === 1 ? '' : 's'} · bun run dedupe:edges`
          }
          accent={dupes.redundant > 0 ? 'amber' : 'emerald'}
        />
      </section>

      {/* ─── Duplicate edges (historical) ───────────────────────────────── */}
      {dupes.redundant > 0 && (
        <SectionCard
          title="Duplicate edges"
          description={
            <>
              {dupes.groups} link{dupes.groups === 1 ? '' : 's'} · {dupes.redundant} redundant row
              {dupes.redundant === 1 ? '' : 's'}. Clean with{' '}
              <code className="font-mono text-xs">bun run dedupe:edges --apply</code>.
            </>
          }
          bodyClassName="p-0 md:p-0"
        >
          <ul className="divide-y divide-border">
            {dupes.samples.map((s, i) => (
              <li key={i} className="flex items-baseline gap-3 px-3 py-2 text-sm">
                <span className="rounded-md bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning-ink">
                  ×{s.count}
                </span>
                <span className="shrink-0 text-xs uppercase tracking-wider text-muted-foreground">
                  {s.relation}
                </span>
                <span className="min-w-0 truncate">{s.label}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* ─── Duplicate tool calls suppressed (7d) ───────────────────────── */}
      {dupCallTotal > 0 && (
        <SectionCard
          title="Duplicates suppressed (7d)"
          description="Identical parallel tool calls: only the first one runs."
          actions={
            <span className="text-xs text-muted-foreground">
              {dupCallTotal} tool call{dupCallTotal === 1 ? '' : 's'}
            </span>
          }
          bodyClassName="p-0 md:p-0"
        >
          <ul className="divide-y divide-border">
            {dupCalls7d.map((d) => (
              <li key={d.model} className="flex items-baseline gap-3 px-3 py-2 text-sm">
                <span className="rounded-md bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning-ink">
                  ×{d.count}
                </span>
                <code className="shrink-0 font-mono text-xs">{d.model}</code>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {d.topSlugs}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDateTime(d.lastAt)}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* ─── Facts dropped to cost cap (7d) ──────────────────────────────── */}
      {factCapDropped > 0 && (
        <SectionCard
          title="Facts dropped to cost cap (7d)"
          description="Cut by the per-node cost cap. Raise it, then re-fire the node."
          actions={
            <span className="text-xs text-muted-foreground">
              {factCapDropped} fact{factCapDropped === 1 ? '' : 's'}
            </span>
          }
          bodyClassName="p-0 md:p-0"
        >
          <ul className="divide-y divide-border">
            {factCap7d.map((f) => (
              <li key={f.model} className="flex items-baseline gap-3 px-3 py-2 text-sm">
                <span className="rounded-md bg-warning/10 px-2 py-0.5 text-xs font-medium text-warning-ink">
                  −{f.factsDropped}
                </span>
                <code className="shrink-0 font-mono text-xs">{f.model}</code>
                <span className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                  {f.runs} run{f.runs === 1 ? '' : 's'}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {formatDateTime(f.lastAt)}
                </span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* ─── Top errors ─────────────────────────────────────────────────── */}
      {errors7d.length > 0 && (
        <SectionCard title="Top errors (7d)" bodyClassName="p-0 md:p-0">
          <ul className="divide-y divide-border">
            {errors7d.map((e) => (
              <li key={e.message} className="flex items-baseline gap-3 px-3 py-2 text-sm">
                <span className="rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive-ink">
                  ×{e.count}
                </span>
                <span className="flex-1 truncate">{e.message}</span>
                <Link
                  href={`/traces/${e.lastTraceId}`}
                  className="text-xs text-muted-foreground hover:underline"
                >
                  {formatDateTime(e.lastAt)}
                </Link>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* ─── Recent failures ────────────────────────────────────────────── */}
      {recentFails.length > 0 && (
        <SectionCard title="Recent failed traces" bodyClassName="p-0 md:p-0">
          <ul className="divide-y divide-border">
            {recentFails.map((f) => (
              <li key={f.id} className="flex items-baseline gap-3 px-3 py-2 text-sm">
                <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] uppercase tracking-wider">
                  {f.kind}
                </span>
                <Link
                  href={`/traces/${f.id}`}
                  className="flex-1 truncate text-destructive-ink hover:underline"
                >
                  {f.error.slice(0, 120)}
                </Link>
                <span className="text-xs text-muted-foreground">{formatDateTime(f.startedAt)}</span>
              </li>
            ))}
          </ul>
        </SectionCard>
      )}

      {/* ─── Daily spend (14d) ─────────────────────────────────────────── */}
      <SectionCard
        title="Daily spend (14d)"
        actions={
          <span className="text-xs text-muted-foreground">
            {formatMicroUsd(daily14d.reduce((s, d) => s + d.costMicroUsd, 0))} total
          </span>
        }
      >
        <div>
          <div className="flex h-32 items-end gap-1">
            {daily14d.map((d) => {
              const heightPct = maxDaily > 0 ? (d.costMicroUsd / maxDaily) * 100 : 0;
              const today = d.day === localDay(); // local date, not UTC (wrong bar near local midnight)
              return (
                <div
                  key={d.day}
                  className="group relative min-w-0 flex-1"
                  title={`${d.day} — ${formatMicroUsd(d.costMicroUsd)} · ${d.runs} runs · ${d.tokensIn + d.tokensOut} tok`}
                >
                  <div
                    className={`w-full rounded-t-sm ${today ? 'bg-success/70' : 'bg-success/30'} group-hover:bg-success/80`}
                    style={{ height: `${Math.max(heightPct, d.costMicroUsd > 0 ? 4 : 0)}%` }}
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-1 flex justify-between text-[10px] text-muted-foreground">
            <span>{daily14d[0]?.day.slice(5)}</span>
            <span>{daily14d[daily14d.length - 1]?.day.slice(5)}</span>
          </div>
        </div>
      </SectionCard>

      {/* ─── Content index coverage ────────────────────────────────────── */}
      <SectionCard title="Content index coverage">
        <div className="text-sm">
          {coverage.total === 0 ? (
            <p className="text-muted-foreground">No content nodes yet.</p>
          ) : (
            <>
              <div className="flex items-baseline justify-between">
                <span>
                  <strong>{coverage.indexed}</strong> / {coverage.total} indexed{' '}
                  <span className="text-muted-foreground">
                    ({((coverage.indexed / Math.max(1, coverage.total)) * 100).toFixed(0)}%)
                  </span>
                </span>
                {coverage.indexed < coverage.total && (
                  <span className="text-xs text-warning-ink">
                    Run <code>bun run extract:backfill</code> to catch up.
                  </span>
                )}
              </div>
              <ul className="mt-3 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                {coverage.byType.map((row) => {
                  const pct = (row.indexed / Math.max(1, row.total)) * 100;
                  return (
                    <li key={row.type} className="flex items-baseline justify-between gap-3">
                      <span>
                        <code className="font-mono">{row.type}</code> ·{' '}
                        <strong>{row.indexed}</strong>/{row.total}
                      </span>
                      <span className={pct === 100 ? 'text-success-ink' : ''}>
                        {pct.toFixed(0)}%
                      </span>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </SectionCard>
    </>
  );
}

function StatCard({
  title,
  primary,
  secondary,
  accent,
}: {
  title: string;
  primary: string;
  secondary: string;
  accent?: 'emerald' | 'amber' | 'red';
}) {
  const accentClass =
    accent === 'red'
      ? 'border-destructive/40'
      : accent === 'amber'
        ? 'border-warning/50'
        : 'border-border';
  return (
    <div className={`rounded-xl border bg-card ${accentClass} p-3`}>
      <div className="text-[10px] uppercase tracking-wider text-muted-foreground">{title}</div>
      <div className="mt-1 text-xl font-semibold tabular-nums">{primary}</div>
      <div className="text-xs text-muted-foreground">{secondary}</div>
    </div>
  );
}
