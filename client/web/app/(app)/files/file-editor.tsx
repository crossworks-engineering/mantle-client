'use client';

import { HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { AccessSlot } from '@/components/share/access-slot';
import { useRememberLastOpened } from '@/components/last-opened/last-opened';
import { useEffect, useRef, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import {
  Activity,
  Database,
  Download,
  Eye,
  EyeOff,
  History,
  Loader2,
  PencilLine,
  Play,
  RefreshCw,
  Save,
  ScrollText,
  SplitSquareHorizontal,
  X,
} from 'lucide-react';
import { describeFile, KIND_TINT } from '@mantle/web-ui/lib/mime-label';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { Button } from '@mantle/web-ui/ui/button';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
import { Input } from '@mantle/web-ui/ui/input';
import { useToast } from '@mantle/web-ui/ui/toast';
import { useIsAdminUser } from '@/components/workspaces/use-shell-workspaces';
import { itemAccess, readOnlyNote } from '@/lib/item-access';
import { play } from '@/lib/sounds/play';
import { FileDataView } from './file-data';
import { FileDoclangView, useDoclangOf } from './file-doclang';
import { readDoclangView, withDoclangView } from './file-doclang-model';
import { ExtractionNote } from './extraction-badge';
import { isTiffMime, unreadHint, type FileExtraction, type FilePreview } from './files-shared';
import { readDbView, withDbView } from './file-data-model';
import { RunPipelineDialog } from './run-pipeline-dialog';
import type { RunTarget } from '@/lib/pipeline-run';
import { detailsFallback, FileDetailsSheet } from './file-details';
import { useReindex } from './file-reindex-ui';
import { FileStatusBadge } from './file-status-badge';
import type { FileStatus } from './file-status';
import { FileHistorySheet } from '@/components/file-history/file-history-sheet';
import { ZoomImage } from '@/components/zoom-pan/zoom-image';
import { wantsSmallFirst } from '@/lib/picture-swap';
import {
  FILE_RESTORED_EVENT,
  hasHistory,
  historyMarkLabel,
  restoredFileId,
} from '@/lib/file-history';

type FileRow = {
  id: string;
  parentPath: string;
  filename: string;
  extension: string;
  mimeType: string;
  sizeBytes: number;
  isText: boolean;
  summary: string | null;
  indexing: 'full' | 'metadata' | null;
  indexingApplied: 'full' | 'metadata' | null;
  /** Whether the content was read (task 8d40932a). */
  extraction?: FileExtraction;
  createdAt: string;
  updatedAt: string;
  /** Whether Files shows its Data view: the brain decides, by the same rule
   *  as `file_sql`. Only the GET answers carry it, not the PATCH ones. */
  dataView?: boolean;
  /** What the brain did with it (P4); only the GET answers carry it. */
  status?: FileStatus;
  /** Kept earlier versions (file history); only the GET answers carry it. */
  versions?: number;
  replacedAt?: string;
  /** The image file that shows it (a drawing's render by its reader); only
   *  the GET answers carry it, and only a brain that knows the field. */
  preview?: FilePreview;
};

type Mode = 'edit' | 'preview' | 'split';

export function FileEditor({
  fileId,
  onClose,
  onSaved,
  onLoaded,
  treeMove = false,
}: {
  fileId: string;
  onClose: () => void;
  onSaved: () => void;
  /** The Files tree is up: "Move to folder…" in the header goes through its
   *  Move dialog. */
  treeMove?: boolean;
  /** The file's detail, once loaded: the files screen opens its folder when
   *  the link named only the file (a /n link). */
  onLoaded?: (file: Pick<FileRow, 'id' | 'filename' | 'parentPath'>) => void;
}) {
  const toAsset = useAssetUrl();
  const toast = useToast();
  // History is a route only an Admin user may call (W6b).
  const isAdminUser = useIsAdminUser();
  const [state, setState] = useState<
    | { kind: 'loading' }
    | { kind: 'error'; message: string }
    | { kind: 'loaded'; file: FileRow; content: string }
  >({ kind: 'loading' });
  const [draft, setDraft] = useState('');
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [mode, setMode] = useState<Mode>('split');
  const [renaming, setRenaming] = useState(false);
  const [renameDraft, setRenameDraft] = useState('');
  // Run a pipeline on this file (run-pipeline-dialog.tsx).
  const [runTarget, setRunTarget] = useState<RunTarget | null>(null);
  // The Details sheet (file-details.tsx), from the header's Info slot.
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Read it again (P5): the whole pipeline.
  const reindex = useReindex();
  // The file's History sheet, and a reload after a restore or an upload's
  // Override put other bytes in it (from this sheet, the list's, the dock).
  // With unsaved edits it asks first (newerHere): a reload drops them.
  const [historyOpen, setHistoryOpen] = useState(false);
  const [reload, setReload] = useState(0);
  const [newerHere, setNewerHere] = useState(false);
  const dirtyRef = useRef(dirty);
  dirtyRef.current = dirty;
  useEffect(() => {
    const onRestored = (e: Event) => {
      if (restoredFileId(e) !== fileId) return;
      if (dirtyRef.current) setNewerHere(true);
      else setReload((n) => n + 1);
    };
    window.addEventListener(FILE_RESTORED_EVENT, onRestored);
    return () => window.removeEventListener(FILE_RESTORED_EVENT, onRestored);
  }, [fileId]);
  // The file's read-only database instead of its preview (file-data.tsx).
  // The URL alone says so (view=data or view=query, and dbtab), so a link,
  // a Data files row or a reload opens it; back to the file clears it.
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const showData = readDbView(params).on;
  const showDataView = (on: boolean) => {
    const next = withDbView(params, on ? { on: true, query: false, tab: null } : { on: false });
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  // A PDF's DocLang file instead of its preview (file-doclang.tsx), when it
  // has one the login reads: `view=doclang` (and its `dlpage`) in the URL.
  const showDoclang = readDoclangView(params).on;
  const showDoclangView = (on: boolean) => {
    const next = withDoclangView(params, on ? { on: true, page: 1 } : { on: false });
    router.replace(`${pathname}?${next}`, { scroll: false });
  };
  const isPdf = state.kind === 'loaded' && state.file.extension.toLowerCase() === 'pdf';
  const doclangOf = useDoclangOf(fileId, isPdf);
  const hasDoclang = isPdf && doclangOf.data?.kind === 'doclang';
  // Files opens on this file next time (lib/last-opened.ts).
  useRememberLastOpened('files', state.kind === 'loaded' ? fileId : null);

  useEffect(() => {
    let cancelled = false;
    // Every login reads the file's detail and its text here, in its own
    // scope (W6b fix round, contract change 4); a file it cannot read is
    // 404. Its bytes stay on the byte route the shell maps for the login.
    async function load() {
      try {
        const body = await apiFetch<{ file: FileRow; content?: string }>(
          `/api/files/files/${fileId}`,
        );
        if (cancelled) return;
        const content = body.content ?? '';
        setState({ kind: 'loaded', file: body.file, content });
        setDraft(content);
        setDirty(false);
        setNewerHere(false);
        onLoaded?.(body.file);
      } catch (err) {
        if (cancelled) return;
        setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
    // Loaded once per file, not on each list refresh: a refresh must not
    // reload the open file over unsaved edits.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fileId, reload]);

  const save = async () => {
    if (state.kind !== 'loaded') return;
    setSaving(true);
    try {
      await apiSend(`/api/files/files/${fileId}`, 'PATCH', { content: draft });
      setDirty(false);
      // The save is the newest version now.
      setNewerHere(false);
      play('success');
      toast.success('Saved');
      onSaved();
    } catch (err) {
      play('danger');
      toast.error(err instanceof ApiError ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const submitRename = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (state.kind !== 'loaded' || !renameDraft.trim()) return;
    setSaving(true);
    try {
      const { file } = await apiSend<{ file: FileRow }>(`/api/files/files/${fileId}`, 'PATCH', {
        rename: renameDraft.trim(),
      });
      // The PATCH answer has no dataView: keep the one the GET gave.
      setState((prev) =>
        prev.kind === 'loaded'
          ? { kind: 'loaded', file: { ...prev.file, ...file }, content: draft }
          : prev,
      );
      setRenaming(false);
      toast.success('Renamed');
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Rename failed');
    } finally {
      setSaving(false);
    }
  };

  if (state.kind === 'loading') {
    return (
      <div className="flex h-full items-center justify-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" /> Loading…
      </div>
    );
  }
  if (state.kind === 'error') {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3">
        <p className="text-sm text-destructive-ink">{state.message}</p>
        <Button variant="outline" size="sm" onClick={onClose}>
          Close
        </Button>
      </div>
    );
  }

  const { file } = state;
  const toggleIndexing = async () => {
    const next =
      file.indexing === 'metadata' || file.indexingApplied === 'metadata' ? 'full' : 'metadata';
    try {
      const { file: updated } = await apiSend<{ file: FileRow }>(
        `/api/files/files/${fileId}`,
        'PATCH',
        { indexing: next },
      );
      setState((prev) =>
        prev.kind === 'loaded' ? { ...prev, file: { ...prev.file, ...updated } } : prev,
      );
      toast.success(
        next === 'metadata' ? 'Name only: its content leaves the index' : 'Content indexing queued',
      );
      onSaved();
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not change indexing');
    }
  };
  const isMarkdown = file.extension === 'md' || file.extension === 'markdown';
  // The login's caps on the file (W6b fix round): no edit, rename or
  // indexing switch without mayEdit (never on a snapshot copy), no Grant
  // Access without mayManage. Delete is in the list.
  const access = itemAccess(file);
  const readOnly = !access.edit;
  const canEdit = access.edit;
  const note = readOnlyNote(access);
  // Without text editing the view is the preview only.
  const view: Mode = canEdit ? mode : 'preview';
  // The brain says whether the file has a database to look at.
  const dataView = file.dataView === true;
  const saveButton =
    file.isText && canEdit && !(dataView && showData) && !(hasDoclang && showDoclang) ? (
      <Button size="sm" onClick={save} disabled={!dirty || saving}>
        {saving ? <Loader2 className="animate-spin" /> : <Save />}
        Save
      </Button>
    ) : null;
  const dataButton = dataView ? (
    <Button
      size="sm"
      variant="outline"
      aria-pressed={showData}
      onClick={() => showDataView(!showData)}
      title={showData ? 'Back to the file' : "See this file's database: its tabs and rows"}
    >
      <Database />
      {showData ? 'File' : 'Data'}
    </Button>
  ) : null;
  const doclangButton = hasDoclang ? (
    <Button
      size="sm"
      variant="outline"
      aria-pressed={showDoclang}
      onClick={() => showDoclangView(!showDoclang)}
      title={
        showDoclang ? 'Back to the file' : 'See its DocLang file: its text and tables, page by page'
      }
    >
      <ScrollText />
      {showDoclang ? 'File' : 'DocLang'}
    </Button>
  ) : null;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* The item header (contract 2026-10-21): one row. Save is the word
          button; the view, indexing, history, download and close are the
          file's tools; the pencil renames it (the name is edited in place);
          where it lives, its type and a read-only note sit behind Info.
          Delete is in the list. */}
      <ItemHeader
        section="Files"
        visual={(() => {
          const d = describeFile(file.mimeType, file.filename);
          const Icon = d.icon;
          return (
            <span className="relative inline-flex shrink-0">
              <Icon aria-hidden className={`size-4 shrink-0 ${KIND_TINT[d.kind]}`} />
              <FileStatusBadge status={file.status} extraction={file.extraction} />
            </span>
          );
        })()}
        title={
          renaming && !readOnly ? (
            <form onSubmit={submitRename} className="flex items-center gap-1.5">
              <Input
                autoFocus
                value={renameDraft}
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Escape' && setRenaming(false)}
                aria-label="File name"
                className="h-7 w-56"
                placeholder="new-name"
              />
              <span className="text-xs font-normal text-muted-foreground">.{file.extension}</span>
              <SubmitButton pending={saving} disabled={!renameDraft.trim()} size="xs">
                Rename
              </SubmitButton>
            </form>
          ) : (
            file.filename
          )
        }
        badges={dirty ? <HeaderPill title="Save keeps your changes">unsaved</HeaderPill> : null}
        textActions={
          saveButton || dataButton || doclangButton ? (
            <>
              {saveButton}
              {dataButton}
              {doclangButton}
            </>
          ) : null
        }
        access={<AccessSlot type="file" nodeId={file.id} canShare={access.share} shares={file} />}
        move={
          treeMove && access.move
            ? { kind: 'files', item: { id: file.id, title: file.filename } }
            : null
        }
        tools={[
          ...(isMarkdown && canEdit
            ? [
                {
                  key: 'view',
                  label: `View: ${mode === 'edit' ? 'Edit' : mode === 'split' ? 'Split' : 'Preview'}`,
                  icon:
                    mode === 'edit' ? (
                      <PencilLine />
                    ) : mode === 'split' ? (
                      <SplitSquareHorizontal />
                    ) : (
                      <Eye />
                    ),
                  choices: (['edit', 'split', 'preview'] as const).map((m) => ({
                    key: m,
                    label: `${m === 'edit' ? 'Edit' : m === 'split' ? 'Split' : 'Preview'}${mode === m ? ' ✓' : ''}`,
                    onSelect: () => setMode(m as Mode),
                  })),
                },
              ]
            : []),
          ...(canEdit
            ? [
                {
                  // Per-file brain-indexing override: one click flips between
                  // content-indexed and name-only; the folder's mode is
                  // restored from the files screen ('inherit' lives there).
                  key: 'indexing',
                  label:
                    file.indexing === 'metadata' || file.indexingApplied === 'metadata'
                      ? 'Name only: content not indexed. Click to index content.'
                      : 'Indexed: click for name only (store and share without indexing)',
                  icon:
                    file.indexing === 'metadata' || file.indexingApplied === 'metadata' ? (
                      <EyeOff />
                    ) : (
                      <Eye />
                    ),
                  onSelect: () => void toggleIndexing(),
                },
              ]
            : []),
          ...(canEdit
            ? [
                {
                  key: 'run',
                  label: 'Run a pipeline on this file',
                  icon: <Play />,
                  onSelect: () => setRunTarget({ kind: 'file', id: file.id, name: file.filename }),
                },
              ]
            : []),
          ...(canEdit
            ? [
                {
                  key: 'reindex',
                  label: 'Reindex: read it again (text, embedding, facts, database)',
                  icon: <RefreshCw />,
                  onSelect: () => void reindex.start([file]),
                },
              ]
            : []),
          ...(isAdminUser
            ? [
                {
                  // Every trace that touched this file (ingest, extractor, …).
                  // Named Activity, so it is never taken for File history.
                  key: 'history',
                  label: 'Activity: what the system did with this file',
                  icon: <Activity />,
                  href: `/nodes/${file.id}/history`,
                },
              ]
            : []),
          ...(hasHistory(file.versions)
            ? [
                {
                  // Its kept versions, to download or restore (file history),
                  // only when there are some (as the history mark).
                  key: 'versions',
                  label: `File history: ${historyMarkLabel(file.versions)}`,
                  icon: <History />,
                  onSelect: () => setHistoryOpen(true),
                },
              ]
            : []),
          {
            key: 'download',
            label: 'Download',
            icon: <Download />,
            href: toAsset(`/api/files/files/${file.id}?raw=1`),
            download: file.filename,
          },
          {
            key: 'close',
            label: 'Close the file',
            icon: <X />,
            onSelect: onClose,
          },
        ]}
        edit={
          readOnly
            ? { disabled: true, label: 'Rename file' }
            : {
                label: 'Rename file',
                pressed: renaming,
                onSelect: () => {
                  if (renaming) return setRenaming(false);
                  const stem =
                    file.filename.lastIndexOf('.') > 0
                      ? file.filename.slice(0, file.filename.lastIndexOf('.'))
                      : file.filename;
                  setRenameDraft(stem);
                  setRenaming(true);
                },
              }
        }
        onInfo={() => setDetailsOpen(true)}
        infoLabel="Details"
      />
      <FileDetailsSheet
        fileId={detailsOpen ? file.id : null}
        filename={file.filename}
        fallback={detailsFallback(file)}
        extra={note ? [{ label: 'Access', value: note }] : []}
        onHistory={hasHistory(file.versions) ? () => setHistoryOpen(true) : undefined}
        canReindex={canEdit}
        onOpenChange={setDetailsOpen}
      />
      <RunPipelineDialog target={runTarget} onOpenChange={(o) => !o && setRunTarget(null)} />
      <FileHistorySheet file={historyOpen ? file : null} onOpenChange={setHistoryOpen} />
      <ExtractionNote x={file.extraction} />
      {newerHere && (
        <div
          role="status"
          className="flex flex-wrap items-center gap-2 border-b border-border bg-warning/10 px-4 py-1.5 text-xs text-warning-ink"
        >
          <span className="min-w-0 flex-1">A newer version is here.</span>
          <Button size="2xs" variant="outline" onClick={() => setReload((n) => n + 1)}>
            Reload (your unsaved edits are lost)
          </Button>
          <Button size="2xs" variant="ghost" onClick={() => setNewerHere(false)}>
            Keep editing
          </Button>
        </div>
      )}

      {/* Body */}
      {hasDoclang && showDoclang ? (
        <FileDoclangView
          fileId={file.id}
          filename={file.filename}
          onOpenFile={() => showDoclangView(false)}
        />
      ) : dataView && showData ? (
        <FileDataView
          fileId={file.id}
          filename={file.filename}
          folder={file.parentPath}
          onOpenFile={() => showDataView(false)}
        />
      ) : file.isText && !canEdit && !isMarkdown ? (
        <pre className="flex-1 overflow-auto scrollbar-thin whitespace-pre-wrap p-4 font-mono text-sm">
          {draft}
        </pre>
      ) : file.isText ? (
        <div className="flex flex-1 overflow-hidden">
          {(view === 'edit' || view === 'split' || !isMarkdown) && (
            <Textarea
              value={draft}
              onChange={(e) => {
                setDraft(e.target.value);
                setDirty(e.target.value !== state.content);
              }}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 's') {
                  e.preventDefault();
                  void save();
                }
              }}
              className={
                // The kit supplies the ring, the placeholder and scrollbar-thin;
                // the overrides are this pane's own: no border (the pane has
                // one), full height, and an INSET ring so it cannot overflow.
                'h-full min-h-0 resize-none rounded-none border-0 bg-background p-4 font-mono text-sm focus-visible:ring-inset focus-visible:ring-offset-0 ' +
                (view === 'split' && isMarkdown ? 'w-1/2 border-r border-border' : 'flex-1')
              }
              spellCheck={file.extension !== 'json'}
            />
          )}
          {isMarkdown && (view === 'preview' || view === 'split') && (
            <article
              className={
                'h-full overflow-y-auto p-6 prose prose-sm dark:prose-invert max-w-none ' +
                (view === 'split' ? 'w-1/2' : 'flex-1')
              }
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft}</ReactMarkdown>
            </article>
          )}
        </div>
      ) : (
        // Keyed by the reload: a restore's bytes load anew (same URL).
        <FilePreviewBody key={reload} file={file} />
      )}
    </div>
  );
}

/**
 * Inline preview for non-text files. Images (incl. SVG logos), PDFs, video, and
 * audio render from the raw asset route (served `content-disposition: inline`);
 * a drawing shows the picture its reader drew (`file.preview`, an image file
 * of its own); a TIFF, which no browser but Safari shows, shows that picture
 * when it is a scanned drawing, and else the brain's copy of it (`?view=1`),
 * which stays when the original does not load; everything else falls back to
 * a download card, with the sentence
 * of a file that was not read (one locked with a password). A picture
 * zooms and pans (ZoomImage), and a large one shows its small copy
 * (`?view=1`) until the original has loaded. SVG renders
 * via `<img>`, which never executes embedded scripts, so it's safe to show.
 */
function FilePreviewBody({ file }: { file: FileRow }) {
  const toAsset = useAssetUrl();
  const src = toAsset(`/api/files/files/${file.id}?raw=1`);
  // A picture that does not load (it was deleted since the file was read
  // here) gives the download card back: held by the picture's id, so
  // another picture of the file is tried again.
  const [failedPreview, setFailedPreview] = useState<string | null>(null);
  const preview = file.preview && failedPreview !== file.preview.fileId ? file.preview : null;
  const mime = file.mimeType || '';
  const isTiff = isTiffMime(mime);
  // A scanned drawing as a TIFF shows its reader's render (below), drawn of
  // a sheet of any size.
  const isImage = mime.startsWith('image/') && !(isTiff && preview);
  const isPdf = mime === 'application/pdf';
  const isVideo = mime.startsWith('video/');
  const isAudio = mime.startsWith('audio/');

  if (isImage && failedPreview !== file.id) {
    return (
      // Muted backdrop (ZoomImage's) so transparent logos (PNG/SVG) read
      // clearly. A large image shows its small copy first.
      <div className="flex min-h-0 flex-1 flex-col">
        <ZoomImage
          key={file.id}
          full={src}
          // A TIFF always asks for the copy: most browsers show no TIFF, and
          // the copy (a WebP) stays when the original does not load.
          small={
            wantsSmallFirst(file) || isTiff ? toAsset(`/api/files/files/${file.id}?view=1`) : null
          }
          alt={file.filename}
          onError={() => setFailedPreview(file.id)}
        />
      </div>
    );
  }
  if (isPdf) {
    return <iframe src={src} title={file.filename} className="w-full flex-1 border-0" />;
  }
  if (isVideo) {
    return (
      // A viewer backdrop, not a surface: black is what makes an image or video
      // read as itself rather than tinted by whichever of the ~40 themes is on.
      // Neutral on purpose, so no token applies.
      // eslint-disable-next-line house/no-palette-literal
      <div className="flex flex-1 items-center justify-center bg-black p-6">
        <video src={src} controls className="max-h-full max-w-full" />
      </div>
    );
  }
  if (isAudio) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <audio src={src} controls className="w-full max-w-xl" />
        {file.summary && (
          <p className="max-w-md text-center text-xs italic text-muted-foreground">
            {file.summary}
          </p>
        )}
      </div>
    );
  }

  // A file the browser cannot show whose reader drew it (a DWG, DXF, DGN or
  // DWF drawing): that picture, an image file of its own, with the file's
  // download below it.
  if (preview) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {/* The render is a PNG of several MB: its small copy shows first. */}
        <ZoomImage
          key={preview.fileId}
          full={toAsset(`/api/files/files/${preview.fileId}?raw=1`)}
          small={toAsset(`/api/files/files/${preview.fileId}?view=1`)}
          alt={`Preview of ${file.filename}`}
          onError={() => setFailedPreview(preview.fileId)}
        />
        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-border px-4 py-2 text-xs text-muted-foreground">
          <span>A picture of this drawing, made when it was read.</span>
          <Button asChild size="sm" variant="outline">
            <a href={src} download={file.filename}>
              <Download /> Download {file.filename}
            </a>
          </Button>
          {file.summary && <p className="line-clamp-2 w-full text-center italic">{file.summary}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm text-muted-foreground">
      <p className="max-w-md text-center">
        {unreadHint(file.extraction) ?? 'Preview not available for this file type.'}
      </p>
      <Button asChild size="sm">
        <a href={src} download={file.filename}>
          <Download /> Download {file.filename}
        </a>
      </Button>
      {file.summary && <p className="max-w-md text-center text-xs italic">{file.summary}</p>}
    </div>
  );
}
