'use client';

/**
 * What changed between two versions of an app's code (brain task f06dfc45,
 * phase 2): the History's compare. It opens on an entry against the one
 * before it; either side can be another entry, the live code or the draft.
 */
import { useQuery } from '@tanstack/react-query';
import { ArrowRight } from 'lucide-react';
import type { AppSnapshot } from '@mantle/client-types';
import { ApiError, apiFetch } from '@mantle/web-ui/api-fetch';
import { Badge } from '@mantle/web-ui/ui/badge';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';
import {
  comparePath,
  diffLines,
  type AppCompare,
  type CompareRef,
  type DiffLine,
} from '@/lib/app-compare';

const CHANGE_LABEL = { added: 'New', removed: 'Removed', modified: 'Changed' } as const;

const LINE_CLASS: Record<DiffLine['kind'], string> = {
  add: 'bg-success/10 text-success-ink',
  del: 'bg-destructive/10 text-destructive-ink',
  hunk: 'bg-muted text-muted-foreground',
  same: '',
};

export type CompareSides = { from: CompareRef; to: CompareRef };

export function AppCompareDialog({
  appId,
  entries,
  hasDraft,
  sides,
  onSides,
}: {
  appId: string;
  entries: AppSnapshot[];
  hasDraft: boolean;
  /** Null: closed. */
  sides: CompareSides | null;
  onSides: (sides: CompareSides | null) => void;
}) {
  return (
    <Dialog open={sides !== null} onOpenChange={(o) => !o && onSides(null)}>
      {sides ? (
        <DialogContent className="flex max-h-[85vh] flex-col sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Compare versions</DialogTitle>
            <DialogDescription>
              The code only. Green lines came in, red lines went out.
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <SidePick
              label="Older version"
              value={sides.from}
              entries={entries}
              hasDraft={hasDraft}
              onChange={(from) => onSides({ ...sides, from })}
            />
            <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
            <SidePick
              label="Newer version"
              value={sides.to}
              entries={entries}
              hasDraft={hasDraft}
              onChange={(to) => onSides({ ...sides, to })}
            />
          </div>
          <Changes appId={appId} sides={sides} />
        </DialogContent>
      ) : null}
    </Dialog>
  );
}

function SidePick({
  label,
  value,
  entries,
  hasDraft,
  onChange,
}: {
  label: string;
  value: CompareRef;
  entries: AppSnapshot[];
  hasDraft: boolean;
  onChange: (ref: CompareRef) => void;
}) {
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger size="sm" className="w-full sm:w-64" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {hasDraft ? <SelectItem value="draft">Draft</SelectItem> : null}
        <SelectItem value="live">Live now</SelectItem>
        {entries.map((e) => (
          <SelectItem key={e.id} value={`v${e.seq}`}>
            v{e.seq} · {e.note ?? formatDateTime(e.createdAt)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function Changes({ appId, sides }: { appId: string; sides: CompareSides }) {
  const q = useQuery({
    queryKey: ['apps', appId, 'diff', sides.from, sides.to],
    queryFn: () => apiFetch<AppCompare>(comparePath(appId, sides.from, sides.to)),
    // Live and draft move with a publish or a save: read again on each open.
    staleTime: 0,
    retry: false,
  });
  if (q.isPending) {
    return (
      <div className="flex justify-center p-8">
        <Spinner />
      </div>
    );
  }
  if (q.isError) {
    return (
      <p className="p-6 text-center text-sm text-muted-foreground">
        {q.error instanceof ApiError ? q.error.message : 'Could not compare the versions.'}
      </p>
    );
  }
  const { files } = q.data;
  return (
    <div className="scrollbar-thin flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
      {files.length === 0 ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          The code is the same in both.
        </p>
      ) : (
        files.map((f) => (
          <section key={f.path} aria-label={f.path} className="rounded-md border border-border">
            <h3 className="flex items-center gap-2 border-b border-border px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate font-mono text-xs">{f.path}</span>
              <Badge variant="outline">{CHANGE_LABEL[f.change]}</Badge>
            </h3>
            {f.diff ? (
              <pre className="scrollbar-thin overflow-x-auto py-1 font-mono text-xs leading-5">
                {diffLines(f.diff).map((l, i) => (
                  <span key={i} className={cn('block min-w-max px-3', LINE_CLASS[l.kind])}>
                    {l.text || ' '}
                  </span>
                ))}
              </pre>
            ) : (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                Changed. The compare was too long to show this file.
              </p>
            )}
          </section>
        ))
      )}
    </div>
  );
}
