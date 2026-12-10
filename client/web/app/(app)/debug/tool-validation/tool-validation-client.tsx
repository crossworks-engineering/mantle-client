'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { Badge } from '@mantle/web-ui/ui/badge';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import type { ToolValidationAgg, ToolValidationEvent } from '@mantle/client-types';

type ToolValidationData = {
  mode: 'off' | 'warn' | 'enforce';
  days: number;
  byTool: ToolValidationAgg[];
  recent: ToolValidationEvent[];
};

const MODE_COPY: Record<ToolValidationData['mode'], { label: string; detail: string }> = {
  warn: {
    label: 'warn (observing)',
    detail: 'Repairs apply; violations are logged but calls still run.',
  },
  enforce: {
    label: 'enforce',
    detail: 'Violations block the call with a teaching error.',
  },
  off: {
    label: 'off',
    detail: 'Off: no repairs, no telemetry. Set MANTLE_TOOL_VALIDATION.',
  },
};

/** Data-free telemetry view: fetches GET /api/debug/tool-validation. */
export function ToolValidationClient() {
  const [days, setDays] = useState(7);
  const query = useQuery({
    queryKey: ['debug', 'tool-validation', days],
    queryFn: () => apiFetch<ToolValidationData>(`/api/debug/tool-validation?days=${days}`),
  });

  if (query.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  if (query.isError && !query.data) {
    return (
      <p className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-sm text-muted-foreground">
        Couldn&apos;t load tool-validation telemetry.
      </p>
    );
  }

  const { mode, byTool, recent } = query.data;
  const modeCopy = MODE_COPY[mode] ?? MODE_COPY.warn;

  return (
    <>
      <SectionCard
        title={
          <span className="flex items-center gap-2">
            Validation mode
            <Badge variant={mode === 'enforce' ? 'default' : 'secondary'}>{modeCopy.label}</Badge>
          </span>
        }
        description={modeCopy.detail}
        actions={
          /* A plain <span>, not the <label> this used to be: Radix renders both a
            trigger button and a hidden native select, so a wrapping label has two
            labelable elements to choose between. The trigger names itself instead. */
          <span className="flex items-center gap-2 text-sm text-muted-foreground">
            Window
            {/* `days` is a number and Radix speaks only strings, so it is converted
              at both ends rather than letting a "7" reach the query key. */}
            <Select value={String(days)} onValueChange={(v) => setDays(Number(v))}>
              <SelectTrigger size="xs" className="w-24 text-sm text-foreground" aria-label="Window">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1">24h</SelectItem>
                <SelectItem value="7">7d</SelectItem>
                <SelectItem value="30">30d</SelectItem>
                <SelectItem value="90">90d</SelectItem>
              </SelectContent>
            </Select>
          </span>
        }
      />

      <SectionCard
        title="Flagged calls by tool"
        description="Violations: enforce would bounce them. Repairs: fixed for free."
        bodyClassName={byTool.length === 0 ? undefined : 'p-0 md:p-0'}
      >
        {byTool.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Nothing flagged in this window. Clean calls write no telemetry.
          </p>
        ) : (
          <div className="overflow-x-auto scrollbar-thin rounded-b-xl">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">Tool</th>
                  <th className="px-3 py-2 text-right font-semibold">Flagged</th>
                  <th className="px-3 py-2 text-right font-semibold">Repairs</th>
                  <th className="px-3 py-2 text-right font-semibold">Unknown keys</th>
                  <th className="px-3 py-2 text-right font-semibold">Violations</th>
                  <th className="px-3 py-2 text-right font-semibold">Last seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {byTool.map((t) => (
                  <tr key={t.tool}>
                    <td className="px-3 py-2 font-mono text-xs">{t.tool}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{t.flaggedCalls}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{t.withRepairs}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{t.withUnknownKeys}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {t.withViolations > 0 ? (
                        <span className="font-semibold text-destructive-ink">
                          {t.withViolations}
                        </span>
                      ) : (
                        t.withViolations
                      )}
                    </td>
                    <td className="px-3 py-2 text-right text-xs text-muted-foreground">
                      {formatDateTime(t.lastAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <SectionCard
        title="Recent flagged calls"
        bodyClassName={recent.length === 0 ? undefined : 'p-0 md:p-0'}
      >
        {recent.length === 0 ? (
          <p className="text-sm text-muted-foreground">No flagged calls in this window.</p>
        ) : (
          <ul className="divide-y divide-border">
            {recent.map((e) => (
              <li key={e.stepId} className="p-3 md:px-5">
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <code className="font-mono text-xs">{e.tool}</code>
                  {e.violations.length > 0 && (
                    <Badge variant="destructive">
                      {e.violations.length} violation{e.violations.length === 1 ? '' : 's'}
                    </Badge>
                  )}
                  {e.repairs.length > 0 && (
                    <Badge variant="secondary">
                      {e.repairs.length} repair{e.repairs.length === 1 ? '' : 's'}
                    </Badge>
                  )}
                  {e.unknownKeys.length > 0 && (
                    <Badge variant="outline">
                      {e.unknownKeys.length} unknown key{e.unknownKeys.length === 1 ? '' : 's'}
                    </Badge>
                  )}
                  <span className="ml-auto flex items-center gap-3 text-xs text-muted-foreground">
                    {formatDateTime(e.startedAt)}
                    <Link className="underline hover:text-foreground" href={`/traces/${e.traceId}`}>
                      trace
                    </Link>
                  </span>
                </div>
                {(e.violations.length > 0 || e.unknownKeys.length > 0 || e.repairs.length > 0) && (
                  <div className="mt-2 space-y-1 text-xs text-muted-foreground">
                    {e.violations.map((v, i) => (
                      <p key={`v${i}`} className="text-destructive-ink">
                        {v}
                      </p>
                    ))}
                    {e.unknownKeys.map((k, i) => (
                      <p key={`k${i}`}>
                        unknown key <code className="font-mono">{k.key}</code>
                        {k.suggestion ? (
                          <>
                            {' '}
                            — did you mean <code className="font-mono">{k.suggestion}</code>?
                          </>
                        ) : null}
                      </p>
                    ))}
                    {e.repairs.map((r, i) => (
                      <p key={`r${i}`}>
                        repaired <code className="font-mono">{r.key}</code> ({r.kind}
                        {r.note ? `: ${r.note}` : ''})
                      </p>
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </SectionCard>
    </>
  );
}
