'use client';

import { useCallback, useEffect, useState } from 'react';

import { Button } from '@mantle/web-ui/ui/button';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { useToast } from '@mantle/web-ui/ui/toast';
import { apiFetch, ApiError } from '@mantle/web-ui/api-fetch';
import type { SanityCheck, SanityReport, SanityStatus } from '@mantle/web-ui/types/sanity';
import { copyText } from '@mantle/web-ui/lib/secure-context-fallbacks';

const STATUS_STYLE: Record<SanityStatus, { badge: string; glyph: string; label: string }> = {
  pass: { badge: 'bg-primary/10 text-primary-ink border-primary/30', glyph: '✓', label: 'PASS' },
  warn: { badge: 'bg-muted text-foreground border-border', glyph: '!', label: 'WARN' },
  fail: {
    badge: 'bg-destructive/10 text-destructive-ink border-destructive/30',
    glyph: '✗',
    label: 'FAIL',
  },
  na: { badge: 'bg-muted text-muted-foreground border-border', glyph: '—', label: 'N/A' },
};

// Severity order: surface the breaks first, the noise (na/pass) last.
const ORDER: Record<SanityStatus, number> = { fail: 0, warn: 1, pass: 2, na: 3 };

function CopyButton({ text }: { text: string }) {
  const toast = useToast();
  return (
    <Button
      variant="ghost"
      size="sm"
      onClick={() => {
        void copyText(text).then(
          () => toast.success('Copied'),
          () => toast.error('Copy failed'),
        );
      }}
    >
      Copy
    </Button>
  );
}

function CheckRow({ check }: { check: SanityCheck }) {
  const [open, setOpen] = useState(false);
  const s = STATUS_STYLE[check.status];
  const expandable = Boolean(check.fix);
  return (
    <li className="px-4 py-2.5 md:px-5">
      <RowButton
        onClick={() => setOpen((v) => !v)}
        disabled={!expandable}
        className="flex w-full flex-wrap items-center gap-x-3 gap-y-1.5 text-left disabled:cursor-default"
      >
        <span
          className={`inline-flex w-[56px] shrink-0 items-center justify-center gap-1 rounded-sm border px-1.5 py-0.5 text-[11px] font-semibold tracking-wider ${s.badge}`}
        >
          <span className="font-mono">{s.glyph}</span>
          {s.label}
        </span>
        <span className="min-w-[160px] text-sm font-medium text-foreground">{check.label}</span>
        <span className="shrink-0 rounded-sm bg-muted px-1.5 py-0.5 font-mono text-[11px] uppercase tracking-wider text-muted-foreground">
          {check.category}
        </span>
        <span className="flex-1 text-xs text-muted-foreground">{check.detail}</span>
        {expandable && (
          <span className="shrink-0 text-[11px] text-muted-foreground">
            {open ? 'Hide fix' : 'Show fix'}
          </span>
        )}
      </RowButton>

      {open && check.fix && (
        <div className="mt-2 space-y-2 rounded-md border border-border bg-muted/30 px-3 py-2.5 text-xs">
          <p className="text-foreground">{check.fix.summary}</p>
          {check.fix.command && (
            <div className="flex items-start gap-2">
              <pre className="flex-1 overflow-x-auto scrollbar-thin rounded-sm border border-border bg-background px-2 py-1.5 font-mono text-[11px] leading-relaxed text-foreground">
                {check.fix.command}
              </pre>
              <CopyButton text={check.fix.command} />
            </div>
          )}
        </div>
      )}
    </li>
  );
}

export function SanityClient() {
  const toast = useToast();
  const [running, setRunning] = useState(false);
  const [report, setReport] = useState<SanityReport | null>(null);

  const run = useCallback(async () => {
    setRunning(true);
    try {
      const data = await apiFetch<SanityReport>('/api/debug/sanity');
      setReport(data);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) return;
      toast.error(err instanceof Error ? err.message : 'Check failed');
    } finally {
      setRunning(false);
    }
  }, [toast]);

  // Auto-run once on open. Not keyed on `run` — the toast api object isn't
  // memoized, so keying would re-fetch on every toast (see integrity-client).

  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- mount-once; `run` re-identifies every render (toast api unmemoized), so keying on it would infinite-loop
  }, []);

  const sorted = report ? [...report.checks].sort((a, b) => ORDER[a.status] - ORDER[b.status]) : [];
  const headline = report
    ? report.fails > 0
      ? `${report.fails} check${report.fails === 1 ? '' : 's'} failing`
      : report.warns > 0
        ? `${report.warns} warning${report.warns === 1 ? '' : 's'}`
        : 'All clear'
    : '';

  return (
    <SectionCard
      title="System sanity"
      description="Read-only checks for settings that break silently."
      actions={
        <Button onClick={run} disabled={running}>
          {running ? 'Checking…' : 'Re-check'}
        </Button>
      }
      bodyClassName="space-y-0 p-0 md:p-0"
    >
      {report && (
        <>
          <div className="flex flex-wrap items-center gap-3 border-b border-border px-4 py-3 text-sm md:px-5">
            <span className="font-semibold">{headline}</span>
            <span className="text-muted-foreground">·</span>
            <span className="text-muted-foreground">
              {report.checks.filter((c) => c.status === 'pass').length}/{report.checks.length}{' '}
              passing
            </span>
          </div>
          <ul className="divide-y divide-border">
            {sorted.map((c) => (
              <CheckRow key={c.key} check={c} />
            ))}
          </ul>
        </>
      )}

      {!report && running && (
        <p className="px-4 py-6 text-center text-xs text-muted-foreground">Running checks…</p>
      )}
    </SectionCard>
  );
}
