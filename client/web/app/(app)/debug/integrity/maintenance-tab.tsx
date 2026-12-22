'use client';

/**
 * Maintenance tab — the frontend for the maintenance task registry
 * (lib/maintenance/registry.ts), so an admin can run hygiene/remedy/ops
 * tasks without a terminal. Tasks preview (dry-run) or apply via
 * /api/debug/maintenance/run; output polls into the console below while the
 * single-flight run is in progress. Same safety rails as `bun run maintain`,
 * enforced server-side (spend + retired confirms, env checks).
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@mantle/web-ui/ui/alert-dialog';
import { Button } from '@mantle/web-ui/ui/button';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { useToast } from '@mantle/web-ui/ui/toast';
import { formatDateTime, formatTime } from '@mantle/web-ui/lib/format-datetime';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import type {
  MaintenanceOverview,
  MaintenanceRunView,
  MaintenanceTaskInfo,
  RunHistoryEntry,
  StartRunRequest,
} from '@mantle/web-ui/types/maintenance';
import { ArgsRunButtons } from './maintenance-args-run';

const KIND_ORDER = ['recurring', 'remedy', 'ops', 'backfill'] as const;
const KIND_LABELS: Record<(typeof KIND_ORDER)[number], string> = {
  recurring: 'Recurring hygiene',
  remedy: 'Remedies — run when a monitor flags drift',
  ops: 'Ops — deliberate events',
  backfill: 'Backfills: one-off, run when it applies to this memory core',
};

function CostBadge({ cost }: { cost: MaintenanceTaskInfo['cost'] }) {
  const spend = cost === 'llm' || cost === 'embedding';
  return (
    <span
      className={
        'rounded-sm border px-1.5 py-0.5 font-mono text-[11px] ' +
        (spend
          ? 'border-destructive/30 bg-destructive/10 text-destructive-ink'
          : 'border-border bg-muted text-muted-foreground')
      }
      title={spend ? 'A live run spends real model calls' : 'Free — no model calls'}
    >
      {cost}
    </span>
  );
}

function StatePill({ run }: { run: MaintenanceRunView }) {
  const cls =
    run.state === 'running'
      ? 'bg-primary/10 text-primary-ink border-primary/30'
      : run.state === 'done'
        ? 'bg-primary/10 text-primary-ink border-primary/30'
        : 'bg-destructive/10 text-destructive-ink border-destructive/30';
  return (
    <span className={`rounded-sm border px-1.5 py-0.5 font-mono text-[11px] ${cls}`}>
      {run.state === 'running' ? 'running…' : `${run.state} (exit ${run.exitCode ?? '—'})`}
    </span>
  );
}

function RunButtons({
  task,
  busy,
  lastLines,
  onStart,
}: {
  task: MaintenanceTaskInfo;
  busy: boolean;
  lastLines?: string[];
  onStart: (req: Omit<StartRunRequest, 'slug'>) => void;
}) {
  if (!task.uiRunnable) {
    return <span className="text-xs text-muted-foreground">CLI only</span>;
  }
  if (task.missingEnv.length > 0) {
    return (
      <span
        className="text-xs text-muted-foreground"
        title={`Server is missing: ${task.missingEnv.join(', ')}`}
      >
        needs env: {task.missingEnv.join(', ')}
      </span>
    );
  }

  if (task.args?.length) {
    return <ArgsRunButtons task={task} busy={busy} lastLines={lastLines} onStart={onStart} />;
  }

  const spend = task.cost === 'llm' || task.cost === 'embedding';
  const retired = task.status === 'retired';
  const liveNeedsConfirm = spend || retired || !task.supportsDryRun;
  const liveLabel = task.supportsDryRun ? 'Apply' : 'Run';

  return (
    <div className="flex shrink-0 items-center gap-2">
      {task.supportsDryRun ? (
        retired ? (
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button size="sm" variant="outline" disabled={busy}>
                Preview
              </Button>
            </AlertDialogTrigger>
            <RetiredConfirm
              task={task}
              live={false}
              onConfirm={() => onStart({ apply: false, forceRetired: true })}
            />
          </AlertDialog>
        ) : (
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => onStart({ apply: false })}
          >
            Preview
          </Button>
        )
      ) : null}
      {liveNeedsConfirm ? (
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button
              size="sm"
              variant={spend || retired ? 'destructive' : 'default'}
              disabled={busy}
            >
              {liveLabel}
            </Button>
          </AlertDialogTrigger>
          {retired ? (
            <RetiredConfirm
              task={task}
              live
              onConfirm={() =>
                onStart({ apply: true, forceRetired: true, confirmSpend: spend || undefined })
              }
            />
          ) : (
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Run “{task.title}” live?</AlertDialogTitle>
                <AlertDialogDescription>
                  {spend
                    ? `This spends real ${task.cost} calls against the whole corpus. Preview first if unsure.`
                    : `“${task.slug}” has no dry-run mode — invoking it performs the real operation.`}
                  {task.notes ? ` ${task.notes}` : ''}
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => onStart({ apply: true, confirmSpend: spend || undefined })}
                >
                  {liveLabel} {task.slug}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          )}
        </AlertDialog>
      ) : (
        <Button size="sm" disabled={busy} onClick={() => onStart({ apply: true })}>
          {liveLabel}
        </Button>
      )}
    </div>
  );
}

function RetiredConfirm({
  task,
  live,
  onConfirm,
}: {
  task: MaintenanceTaskInfo;
  live: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>
          {live ? 'Apply' : 'Preview'} a retired backfill — “{task.title}”?
        </AlertDialogTitle>
        <AlertDialogDescription>
          This is a historical migration kept for reference, not casual re-runs. Make sure it still
          applies to this environment.{task.notes ? ` ${task.notes}` : ''}
        </AlertDialogDescription>
      </AlertDialogHeader>
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <AlertDialogAction onClick={onConfirm}>
          {live ? 'Apply' : 'Preview'} {task.slug}
        </AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  );
}

export function MaintenanceView() {
  const toast = useToast();
  const [tasks, setTasks] = useState<MaintenanceTaskInfo[]>([]);
  const [history, setHistory] = useState<RunHistoryEntry[]>([]);
  const [run, setRun] = useState<MaintenanceRunView | null>(null);
  const [loading, setLoading] = useState(true);
  const [showRetired, setShowRetired] = useState(false);
  const consoleRef = useRef<HTMLPreElement>(null);

  const load = useCallback(async () => {
    try {
      const data = await apiFetch<MaintenanceOverview>('/api/debug/maintenance');
      setTasks(data.tasks);
      setHistory(data.history);
      setRun(data.run);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Failed to load maintenance tasks');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  // Poll the run while one is in flight.
  const running = run?.state === 'running';
  useEffect(() => {
    if (!running) return;
    const t = setInterval(async () => {
      try {
        const data = await apiFetch<{ run: MaintenanceRunView | null }>(
          '/api/debug/maintenance/run',
        );
        setRun(data.run);
        // Run just finished — refresh the history list (and env/task state).
        if (data.run && data.run.state !== 'running') void load();
      } catch {
        // transient poll failure — next tick retries
      }
    }, 1200);
    return () => clearInterval(t);
  }, [running, load]);

  // Keep the console scrolled to the latest output.
  useEffect(() => {
    const el = consoleRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [run?.lines.length]);

  const start = useCallback(
    async (slug: string, req: Omit<StartRunRequest, 'slug'>) => {
      try {
        const res = await apiSend<{ run: MaintenanceRunView }>(
          '/api/debug/maintenance/run',
          'POST',
          {
            slug,
            ...req,
          },
        );
        setRun(res.run);
      } catch (err) {
        toast.error(err instanceof ApiError ? err.message : 'Could not start run');
      }
    },
    [toast],
  );

  const cancel = useCallback(async () => {
    try {
      await apiSend('/api/debug/maintenance/run/cancel', 'POST');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not cancel');
    }
  }, [toast]);

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading maintenance tasks…</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        The <code className="font-mono">bun run maintain</code> tasks, one at a time. Preview is a
        dry-run.
      </p>

      {/* Retired-ness is `status`, not `kind`. Grouping the whole backfill kind
          as retired hid a LIVE backfill (one nobody has run on this brain yet)
          behind a "show retired" toggle, under a heading calling it historical. */}
      {[
        ...KIND_ORDER.map((kind) => ({
          key: kind,
          label: KIND_LABELS[kind],
          group: tasks.filter((t) => t.kind === kind && t.status !== 'retired'),
        })),
        ...(showRetired
          ? [
              {
                key: 'retired',
                label: 'Retired backfills (historical, rarely re-run)',
                group: tasks.filter((t) => t.status === 'retired'),
              },
            ]
          : []),
      ].map(({ key, label, group }) => {
        if (group.length === 0) return null;
        return (
          <SectionCard key={key} title={label} bodyClassName="p-0 md:p-0">
            <ul className="divide-y divide-border">
              {group.map((t) => (
                <li
                  key={t.slug}
                  className="flex items-start justify-between gap-4 px-4 py-3 md:px-5"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-foreground">{t.title}</span>
                      <span className="font-mono text-xs text-muted-foreground">{t.slug}</span>
                      <CostBadge cost={t.cost} />
                    </div>
                    <p className="text-xs text-muted-foreground">{t.description}</p>
                  </div>
                  <RunButtons
                    task={t}
                    busy={Boolean(running)}
                    lastLines={run?.slug === t.slug ? run.lines : undefined}
                    onStart={(req) => start(t.slug, req)}
                  />
                </li>
              ))}
            </ul>
          </SectionCard>
        );
      })}

      {showRetired ? null : (
        <div>
          <RowButton
            onClick={() => setShowRetired(true)}
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            Show {tasks.filter((t) => t.status === 'retired').length} retired backfills…
          </RowButton>
        </div>
      )}

      {run ? (
        <SectionCard
          title={
            <span className="flex flex-wrap items-center gap-2">
              Run: <span className="font-mono">{run.slug}</span>
              <StatePill run={run} />
            </span>
          }
          description={`${run.live ? 'live' : 'dry-run'} · started ${formatTime(run.startedAt)}`}
          actions={
            running ? (
              <Button size="sm" variant="outline" onClick={cancel}>
                Cancel
              </Button>
            ) : null
          }
          bodyClassName="p-0 md:p-0"
        >
          <pre
            ref={consoleRef}
            className="max-h-96 overflow-y-auto scrollbar-thin rounded-b-xl bg-field p-4 font-mono text-xs text-foreground md:px-5"
          >
            {run.truncated ? '… (older output dropped)\n' : ''}
            {run.lines.join('\n')}
          </pre>
        </SectionCard>
      ) : null}

      {history.length > 0 ? (
        <SectionCard title="History" bodyClassName="p-0 md:p-0">
          <div className="overflow-x-auto scrollbar-thin rounded-b-xl">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="p-2 font-medium">Task</th>
                  <th className="p-2 font-medium">Source</th>
                  <th className="p-2 font-medium">Mode</th>
                  <th className="p-2 font-medium">State</th>
                  <th className="p-2 font-medium">Started</th>
                  <th className="p-2 font-medium">Duration</th>
                  <th className="p-2 font-medium">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {history.map((h) => (
                  <tr key={h.id} className="text-foreground">
                    <td className="p-2 font-mono">{h.slug}</td>
                    <td className="p-2">{h.source}</td>
                    <td className="p-2">{h.live ? 'live' : 'dry-run'}</td>
                    <td
                      className={
                        'p-2 ' +
                        (h.state === 'done'
                          ? 'text-primary-ink'
                          : h.state === 'running'
                            ? 'text-muted-foreground'
                            : 'text-destructive-ink')
                      }
                    >
                      {h.state}
                    </td>
                    <td className="p-2 whitespace-nowrap text-muted-foreground">
                      {formatDateTime(h.startedAt)}
                    </td>
                    <td className="p-2 whitespace-nowrap text-muted-foreground">
                      {formatDuration(h.startedAt, h.finishedAt)}
                    </td>
                    <td
                      className="max-w-96 truncate p-2 text-muted-foreground"
                      title={h.summary ?? ''}
                    >
                      {h.summary ?? '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      ) : null}
    </div>
  );
}

function formatDuration(startedAt: string, finishedAt: string | null): string {
  if (!finishedAt) return '—';
  const ms = new Date(finishedAt).getTime() - new Date(startedAt).getTime();
  if (ms < 0) return '—';
  if (ms < 1000) return `${ms}ms`;
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
