'use client';

/**
 * A page's History (brain migration 0417): a side sheet with the live page
 * on top and the versions earlier publishes replaced under it, newest
 * first. Each version shows its text; with `mayRestore` (whoever may edit
 * the page) it also restores. A restore puts the version in the DRAFT, so
 * the author reviews it (the editor opens in review mode) and publishes.
 * The publish keeps the doc it replaces, so a restore is undone the same
 * way.
 *
 * The pattern is the file History sheet's
 * (components/file-history/file-history-sheet.tsx).
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff, History, RotateCcw } from 'lucide-react';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { cn } from '@mantle/web-ui/lib/utils';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { Badge } from '@mantle/web-ui/ui/badge';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@mantle/web-ui/ui/sheet';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@mantle/web-ui/ui/alert-dialog';
import {
  PAGE_HISTORY_EMPTY,
  isDraftInTheWay,
  pageHistoryKey,
  pageHistoryLoadError,
  pageHistoryPath,
  pageHistoryRows,
  pageRestoreError,
  pageRestorePath,
  pageVersionKey,
  pageVersionPath,
  replaceDraftConfirm,
  restoredLine,
  type PageHistoryResponse,
  type PageHistoryRow,
  type PageRestoreResponse,
  type PageVersion,
  type PageVersionResponse,
} from '@/lib/page-history';
import { play } from '@/lib/sounds/play';

export function PageHistorySheet({
  page,
  open,
  onOpenChange,
  beforeRestore,
  onRestored,
}: {
  page: { id: string; title: string; updatedAt?: string | null };
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Save what the editor has not saved yet, so the brain sees the draft. */
  beforeRestore: () => Promise<void>;
  /** The draft changed on the server: reload the editor on it. */
  onRestored: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        {open && (
          <HistoryBody
            page={page}
            beforeRestore={beforeRestore}
            onRestored={() => {
              onOpenChange(false);
              onRestored();
            }}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

function HistoryBody({
  page,
  beforeRestore,
  onRestored,
}: {
  page: { id: string; title: string; updatedAt?: string | null };
  beforeRestore: () => Promise<void>;
  onRestored: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [replacing, setReplacing] = useState<PageVersion | null>(null);
  const [shown, setShown] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const q = useQuery({
    queryKey: pageHistoryKey(page.id),
    queryFn: () => apiFetch<PageHistoryResponse>(pageHistoryPath(page.id)),
    retry: false,
  });

  async function restore(v: PageVersion, replaceDraft: boolean) {
    setBusy(true);
    try {
      await beforeRestore();
      await apiSend<PageRestoreResponse>(
        pageRestorePath(page.id, v.id),
        'POST',
        replaceDraft ? { replaceDraft: true } : {},
      );
      setReplacing(null);
      play('success');
      toast.success(restoredLine(v.seq));
      onRestored();
    } catch (err) {
      if (!replaceDraft && isDraftInTheWay(err)) {
        setReplacing(v);
        return;
      }
      setReplacing(null);
      play('danger');
      toast.error(pageRestoreError(err));
      void queryClient.invalidateQueries({ queryKey: pageHistoryKey(page.id) });
    } finally {
      setBusy(false);
    }
  }

  const mayRestore = q.data?.mayRestore === true;
  const versions = q.data?.versions ?? [];
  const rows = pageHistoryRows(page, versions);

  return (
    <>
      <SheetHeader className="border-b border-border px-5 pb-3 pt-5 text-left">
        <SheetTitle className="flex items-center gap-2 text-base">
          <History className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          History
        </SheetTitle>
        <SheetDescription className="truncate" title={page.title}>
          {page.title || 'Untitled page'}
        </SheetDescription>
      </SheetHeader>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin px-5 py-4">
        {q.isPending ? (
          <div className="flex justify-center p-8">
            <Spinner />
          </div>
        ) : q.isError ? (
          <p className="p-6 text-center text-sm text-muted-foreground">
            {pageHistoryLoadError(q.error)}
          </p>
        ) : (
          <>
            <ol className="relative flex flex-col">
              {rows.map((row, i) => (
                <HistoryLine
                  key={row.key}
                  pageId={page.id}
                  row={row}
                  last={i === rows.length - 1}
                  busy={busy}
                  mayRestore={mayRestore}
                  shown={row.version !== null && shown === row.version.id}
                  onToggle={() =>
                    row.version && setShown((s) => (s === row.version!.id ? null : row.version!.id))
                  }
                  onRestore={() => row.version && void restore(row.version, false)}
                />
              ))}
            </ol>
            {versions.length === 0 ? (
              <p className="mt-4 rounded-md border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
                {PAGE_HISTORY_EMPTY}
              </p>
            ) : (
              <p className="mt-4 text-xs text-muted-foreground">
                {mayRestore
                  ? 'A restore puts the version in your draft. Publish keeps the live page as a new version.'
                  : 'Whoever may edit this page can restore a version.'}{' '}
                The oldest go first.
              </p>
            )}
          </>
        )}
      </div>

      <AlertDialog
        open={replacing !== null}
        onOpenChange={(o) => !o && !busy && setReplacing(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {replacing ? replaceDraftConfirm(replacing.seq).title : ''}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {replacing ? replaceDraftConfirm(replacing.seq).body : ''}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={busy}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={busy}
              onClick={(ev) => {
                // Open, with the progress, until it is done.
                ev.preventDefault();
                if (replacing) void restore(replacing, true);
              }}
            >
              {busy ? 'Restoring…' : 'Replace draft'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** One version on the line: its tag, what happened, when, its text on
 *  demand, and Restore. The live page is the filled dot at the top. */
function HistoryLine({
  pageId,
  row,
  last,
  busy,
  mayRestore,
  shown,
  onToggle,
  onRestore,
}: {
  pageId: string;
  row: PageHistoryRow;
  last: boolean;
  busy: boolean;
  mayRestore: boolean;
  shown: boolean;
  onToggle: () => void;
  onRestore: () => void;
}) {
  const live = row.version === null;
  return (
    <li className="relative flex gap-3 pb-4">
      {/* The line joining the versions, and this one's dot on it. */}
      {!last && <span aria-hidden className="absolute left-[5px] top-4 bottom-0 w-px bg-border" />}
      <span
        aria-hidden
        className={cn(
          'relative mt-1.5 size-[11px] shrink-0 rounded-full border-2',
          live ? 'border-primary bg-primary' : 'border-muted-foreground/50 bg-background',
        )}
      />
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-2">
          <Badge
            variant={live ? 'default' : 'outline'}
            className={cn('shrink-0', !live && 'font-mono')}
          >
            {row.label}
          </Badge>
          <span className="min-w-0 truncate text-sm">{row.title}</span>
        </div>
        {row.at && <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(row.at)}</p>}
        {!live && (
          <div className="mt-1.5 flex flex-wrap items-center gap-1">
            <Button
              variant="ghost"
              size="2xs"
              className="text-muted-foreground"
              onClick={onToggle}
              aria-expanded={shown}
              aria-label={`${shown ? 'Hide' : 'Show'} ${row.label}`}
            >
              {shown ? (
                <EyeOff className="size-3.5" aria-hidden />
              ) : (
                <Eye className="size-3.5" aria-hidden />
              )}
              {shown ? 'Hide' : 'Show'}
            </Button>
            {mayRestore && (
              <Button
                variant="outline"
                size="2xs"
                disabled={busy}
                onClick={onRestore}
                aria-label={`Restore ${row.label} to the draft`}
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Restore to draft
              </Button>
            )}
          </div>
        )}
        {shown && row.version && <VersionText pageId={pageId} versionId={row.version.id} />}
      </div>
    </li>
  );
}

/** A version's text, read when first shown. */
function VersionText({ pageId, versionId }: { pageId: string; versionId: string }) {
  const q = useQuery({
    queryKey: pageVersionKey(pageId, versionId),
    queryFn: () => apiFetch<PageVersionResponse>(pageVersionPath(pageId, versionId)),
    retry: false,
    staleTime: Infinity,
  });
  if (q.isPending) {
    return (
      <div className="mt-2 flex justify-center p-3">
        <Spinner />
      </div>
    );
  }
  if (q.isError) {
    return <p className="mt-2 text-xs text-muted-foreground">{pageHistoryLoadError(q.error)}</p>;
  }
  return (
    <div className="mt-2 max-h-72 overflow-y-auto scrollbar-thin whitespace-pre-wrap rounded-md border border-border bg-muted/40 p-3 text-xs leading-relaxed">
      {q.data.text.trim() || 'This version has no text.'}
    </div>
  );
}
