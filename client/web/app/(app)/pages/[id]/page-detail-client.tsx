'use client';

import { useRememberLastOpened } from '@/components/last-opened/last-opened';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { Editor, JSONContent } from '@tiptap/react';
import {
  ChevronDown,
  ChevronUp,
  FileCode2,
  GitCommitHorizontal,
  GitCompareArrows,
  Highlighter,
  History,
  Loader2,
  Undo2,
} from 'lucide-react';
import { computeDiffOverlay, type DiffOverlay } from '@mantle/content-core/page-diff';
import { Button } from '@mantle/web-ui/ui/button';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import { TagInput } from '@/components/tag-input';
import { ItemHeader, type HeaderTool } from '@/components/layout/item-header';
import { DraftPill, HeaderIconPicker, HeaderTitleField } from '@/components/layout/header-fields';
import { AccessSlot } from '@/components/share/access-slot';
import { BackLink } from '@mantle/web-ui/layout/back-link';
import { useExportTool } from '@/components/export/export-menu';
import { useIsAdminUser } from '@/components/workspaces/use-shell-workspaces';
import { PAGES_FOLDERS } from '@/lib/kb';
import { itemAccess, readOnlyNote } from '@/lib/item-access';
import { toastMetaSaveFailed } from '@/lib/meta-save';
import { TagPill } from '@mantle/web-ui/tag-pill';
import { SetPageTitle } from '@/components/layout/page-title';
import { PageEditor } from '@/components/page-editor/page-editor';
import { CanvasEmbedHost } from '@/components/page-editor/canvas-embed';
import { revealFoldsAt } from '@/components/page-editor/heading-fold';
import { SurfaceErrorBoundary } from '@mantle/web-ui/ui/error-boundary';
import { docToMarkdown } from '@mantle/content-core/doc-to-markdown';
import { markdownToDoc } from '@mantle/content-core/markdown';
import { PageOutline } from '@mantle/web-ui/page-outline';
import { MeasurePane } from '@mantle/web-ui/ui/measure-pane';
import { PageBacklinks } from '@/components/page-editor/page-backlinks';
import { useSurfaceAssist } from '@/components/assistant/use-surface-assist';
import type { SurfaceSelection } from '@/components/assistant/assistant-dock';
import { buildFocusDirective } from '@/lib/focus-directive';
import type { Backlink } from '@mantle/client-types';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { buildPageToc, type TocEntry } from '@mantle/content-core/page-toc';
import { sameToc } from './toc-equal';
import { OUTLINE_ASIDE, PAGE_BODY, useSolidTool } from '../page-layout';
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
import { useToast } from '@mantle/web-ui/ui/toast';
import { scrollBehavior } from '@mantle/web-ui/lib/motion';
import { useFlushOnLeave } from '@mantle/web-ui/use-flush-on-leave';
import { commitFailedSound } from '@/lib/sounds/events';
import { play } from '@/lib/sounds/play';
import { PageHistorySheet } from '@/components/page-history/page-history-sheet';

/** Still on the wire and still stored, but this route no longer reads it: the
 *  narrow/wide toggle was replaced by the draggable measure (`MeasurePane`).
 *  Kept in the shape so the mapper and this file cannot drift; drop it here
 *  when mantle drops the column. */
type PageWidth = 'narrow' | 'wide';

type PageDetail = {
  id: string;
  title: string;
  icon: string | null;
  tags: string[];
  summary: string | null;
  visibility: 'private' | 'public';
  width: PageWidth;
  createdAt: string;
  updatedAt: string;
  doc: Record<string, unknown>;
  draft: Record<string, unknown> | null;
  /** Draft etag (optimistic concurrency) — round-tripped on every autosave/
   *  commit so a stale write from a second device or the Pages agent conflicts
   *  (409) instead of clobbering newer edits. */
  draftRev?: number;
  /** The folder the page sits in (folder phase 7): null at the top level. */
  folderId: string | null;
};

// The body autosaves into a private *draft* (cheap, never rendered or indexed).
// Only Commit publishes the draft and runs the extractor — so a long editing
// session produces one index per commit, not one per pause.
const DRAFT_DEBOUNCE_MS = 1500;
const DRAFT_MAX_WAIT_MS = 8000;
const META_DEBOUNCE_MS = 1000;

/**
 * Outer gate: client-fetch the page + its backlinks, then mount the editor with
 * the loaded data (Phase 2 · Task 4). The editor (`PageDetailEditor`) seeds a lot
 * of `useState`/refs from `initial`, so it must only mount once data exists —
 * hence the split rather than seeding from an async value.
 */
export function PageDetailClient({ pageId }: { pageId: string }) {
  const pageQuery = useQuery({
    queryKey: ['pages', pageId],
    queryFn: () => apiFetch<{ page: PageDetail }>(`/api/pages/${pageId}`).then((r) => r.page),
    // The editor seeds its draft etag (draftRev) from this data ONCE, but
    // autosaves advance the server rev without touching this cache entry — so
    // a cached entry is stale the moment a page has been edited. With the
    // global staleTime (30s) a revisit within that window would serve the
    // stale rev with NO refetch, and the first autosave would 409 ("changed
    // elsewhere") + reload, wiping the keystrokes. Always revalidate…
    refetchOnMount: 'always',
  });
  const backlinksQuery = useQuery({
    queryKey: ['pages', pageId, 'backlinks'],
    queryFn: () =>
      apiFetch<{ backlinks: Backlink[] }>(`/api/pages/${pageId}/backlinks`).then(
        (r) => r.backlinks,
      ),
  });
  // Pages opens on this page next time (lib/last-opened.ts).
  useRememberLastOpened('pages', pageQuery.isSuccess ? pageId : null);

  // …and gate the editor on the FRESH response (isFetchedAfterMount), never
  // the cached entry — a brief spinner beats losing the first typed characters.
  if (pageQuery.isPending || (!pageQuery.isFetchedAfterMount && !pageQuery.isError)) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (pageQuery.isError) {
    // A 404 sends no code: its status is the code (T15).
    const notFound = pageQuery.error instanceof ApiError && pageQuery.error.status === 404;
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 p-6 text-center text-sm">
        <p className="text-muted-foreground">
          {notFound ? 'Page not found.' : 'Failed to load page.'}
        </p>
        <BackLink href={PAGES_FOLDERS}>Back to pages</BackLink>
      </div>
    );
  }

  return <PageDetailEditor initial={pageQuery.data} backlinks={backlinksQuery.data ?? []} />;
}

function PageDetailEditor({ initial, backlinks }: { initial: PageDetail; backlinks: Backlink[] }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // Export is a route only an Admin user may call (W6b).
  const isAdminUser = useIsAdminUser();
  // The login's caps on the page (W6b fix round): no editor and no draft
  // controls without mayEdit (never on a snapshot copy); no Grant Access or
  // Delete without mayManage. A snapshot copy keeps Delete for its author.
  const access = itemAccess(initial);
  const readOnly = !access.edit;
  const toast = useToast();

  const initialDoc = (initial.draft ?? initial.doc) as JSONContent;

  const [title, setTitle] = useState(initial.title);
  const [icon, setIcon] = useState<string | null>(initial.icon);
  const [tags, setTags] = useState<string[]>(initial.tags);
  const [docDirty, setDocDirty] = useState(
    JSON.stringify(initial.draft ?? initial.doc) !== JSON.stringify(initial.doc),
  );
  const [draftSaving, setDraftSaving] = useState(false);
  const [committing, setCommitting] = useState(false);
  // Deleting a page deletes that one page: pages do not nest (folder phase 7).
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);

  const docRef = useRef<JSONContent>(initialDoc);
  const editorRef = useRef<Editor | null>(null);
  const committedRef = useRef(JSON.stringify(initial.doc)); // last published doc (string)
  const committedDocRef = useRef<JSONContent>(initial.doc as JSONContent); // …as object (diff baseline)
  const draftSavedRef = useRef(JSON.stringify(initial.draft ?? initial.doc)); // last autosaved
  const draftRevRef = useRef(initial.draftRev ?? 0); // draft etag (optimistic concurrency)
  const metaSavedRef = useRef(
    JSON.stringify({ title: initial.title, tags: initial.tags, icon: initial.icon ?? '' }),
  );
  const lastDraftAtRef = useRef(Date.now());
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const metaTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deletedRef = useRef(false);
  const committingRef = useRef(false);
  // Set when an autosave/commit hits a 409: another writer advanced the draft.
  // Autosaving PAUSES until the refetch remounts the editor on server truth
  // (the draft watcher below clears it). Without this, the user typing before
  // the remount re-fires autosave with the stale rev → repeat 409 → toast spam.
  const conflictRef = useRef(false);
  // Serialize autosave PUTs: a second save fired while one is on the wire
  // would carry the SAME if_rev (the new rev only arrives with the first
  // response) — the loser 409s against OUR OWN write and toasts "changed
  // elsewhere". The blur flush, the debounce timer, and the max-wait path can
  // all fire together, so overlap is real. One in flight; at most one queued.
  const saveInFlightRef = useRef(false);
  const saveQueuedRef = useRef(false);

  // ── Autosave the draft body (no publish, no index). ─────────────────
  const saveDraft = useCallback(async () => {
    if (deletedRef.current) return;
    // Paused after a 409 until the reload remounts the editor on server truth.
    // Adopting the server rev and continuing would let the next save CLOBBER the
    // other writer's edit — the exact thing this concurrency guard prevents.
    if (conflictRef.current) return;
    if (saveInFlightRef.current || committingRef.current) {
      // A PUT is on the wire, or a commit is (it holds the same if_rev — a
      // concurrent draft PUT would 409 against our own publish). Queue one
      // follow-up; the finally blocks drain it.
      saveQueuedRef.current = true;
      return;
    }
    // ONE snapshot for the whole save — the user can keep typing during the
    // network await; marking the LIVE doc saved would drop those edits.
    const snapshot = docRef.current;
    const s = JSON.stringify(snapshot);
    if (s === draftSavedRef.current) return;
    saveInFlightRef.current = true;
    setDraftSaving(true);
    try {
      let saved: { draft_rev?: number };
      try {
        saved = await apiSend<{ draft_rev: number }>(`/api/pages/${initial.id}/draft`, 'PUT', {
          doc: snapshot,
          if_rev: draftRevRef.current,
        });
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return;
        if (e instanceof ApiError && e.status === 409) {
          // Another writer (a second device, or the Pages agent) advanced the
          // draft. PAUSE autosaving (conflictRef) so continued typing before the
          // remount can't re-fire with the stale rev and spam 409s/toasts — the
          // flag is cleared when the refetch remounts the editor on server truth
          // (the draft watcher below resets docRef + refs). Toast once. Mark this
          // snapshot "saved" too so a racing flush is a no-op. Mirrors tables.
          conflictRef.current = true;
          draftSavedRef.current = s;
          toast.error('This page changed elsewhere — reloading the latest draft');
          void queryClient.invalidateQueries({ queryKey: ['pages', initial.id] });
          return;
        }
        toast.error(e instanceof Error ? e.message : 'Could not save draft');
        return;
      }
      if (typeof saved.draft_rev === 'number') draftRevRef.current = saved.draft_rev;
      draftSavedRef.current = s;
      lastDraftAtRef.current = Date.now();
    } finally {
      saveInFlightRef.current = false;
      setDraftSaving(false);
      if (saveQueuedRef.current) {
        // Edits arrived while the PUT was on the wire — run one follow-up now
        // that we hold the fresh rev (it no-ops if the doc hasn't moved).
        saveQueuedRef.current = false;
        void saveDraftRef.current();
      }
    }
  }, [initial.id, queryClient, toast]);

  // ── Title / tags save live (cheap metadata, never indexes). ─────────
  const saveMeta = useCallback(async () => {
    // A read-only login cannot save, so it sends nothing (the leave flush
    // calls this too, and a refused write would show a message for no edit).
    if (deletedRef.current || readOnly) return;
    // `icon: ''` clears it — updatePage stores the blank and rowOf normalises a
    // blank back to null, so all the `icon ?? '📄'` fallbacks light up again.
    const payload = { title: title.trim() || 'Untitled page', tags, icon: icon ?? '' };
    const s = JSON.stringify(payload);
    if (s === metaSavedRef.current) return;
    try {
      await apiSend(`/api/pages/${initial.id}`, 'PATCH', payload);
      metaSavedRef.current = s;
    } catch (e) {
      // The screen still shows what was typed; the next edit sends it again.
      toastMetaSaveFailed(toast, e, 'the title, icon and tags');
    }
  }, [initial.id, title, tags, icon, toast, readOnly]);

  // ── Commit: publish + index. The only path that touches the brain. ──
  const commit = useCallback(async () => {
    if (deletedRef.current || committingRef.current || readOnly) return;
    const docStr = JSON.stringify(docRef.current);
    if (docStr === committedRef.current) return; // nothing to commit
    committingRef.current = true;
    setCommitting(true);
    try {
      await saveMeta(); // make sure title/tags reflect the screen too
      // Wait out an in-flight autosave — it holds the same if_rev this commit
      // would send, and racing it guarantees one of our own writes 409s.
      while (saveInFlightRef.current) await new Promise((r) => setTimeout(r, 50));
      // ONE snapshot, taken after the wait: publish exactly what we then mark
      // committed (typing during the await must not slip between the two).
      const snapshot = docRef.current;
      const snapshotStr = JSON.stringify(snapshot);
      try {
        const { page } = await apiSend<{ page: { draftRev?: number } }>(
          `/api/pages/${initial.id}/commit`,
          'POST',
          { doc: snapshot, if_rev: draftRevRef.current },
        );
        if (typeof page?.draftRev === 'number') draftRevRef.current = page.draftRev;
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return;
        play(commitFailedSound(e instanceof ApiError ? e.status : null));
        if (e instanceof ApiError && e.status === 409) {
          // The draft moved under us (another device / the Pages agent).
          // Publishing would blow away their newer work — reload instead.
          toast.error('This page changed elsewhere — reloading the latest draft');
          void queryClient.invalidateQueries({ queryKey: ['pages', initial.id] });
          return;
        }
        toast.error(e instanceof Error ? e.message : 'Publish failed');
        return;
      }
      committedRef.current = snapshotStr;
      committedDocRef.current = snapshot; // new diff baseline
      draftSavedRef.current = snapshotStr;
      setDocDirty(false);
      setEditedIds([]); // changes are now committed — clear nav targets
      setReviewMode(false); // nothing left to review
      setDiffOverlay(null);
      play('commit');
      toast.success('Published');
    } finally {
      committingRef.current = false;
      setCommitting(false);
      if (saveQueuedRef.current) {
        // Typing continued while we published — save it on the fresh rev.
        saveQueuedRef.current = false;
        void saveDraftRef.current();
      }
    }
  }, [initial.id, queryClient, readOnly, saveMeta, toast]);

  // Timers fire stale closures otherwise — always reach the latest fns.
  const saveDraftRef = useRef(saveDraft);
  const saveMetaRef = useRef(saveMeta);
  const commitRef = useRef(commit);
  useEffect(() => {
    saveDraftRef.current = saveDraft;
    saveMetaRef.current = saveMeta;
    commitRef.current = commit;
  }, [saveDraft, saveMeta, commit]);

  const scheduleDraft = useCallback(() => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    const since = Date.now() - lastDraftAtRef.current;
    const wait = since >= DRAFT_MAX_WAIT_MS ? 0 : DRAFT_DEBOUNCE_MS;
    draftTimer.current = setTimeout(() => void saveDraftRef.current(), wait);
  }, []);

  const scheduleMeta = useCallback(() => {
    if (metaTimer.current) clearTimeout(metaTimer.current);
    metaTimer.current = setTimeout(() => void saveMetaRef.current(), META_DEBOUNCE_MS);
  }, []);

  const onDocChange = useCallback(
    (doc: JSONContent) => {
      docRef.current = doc;
      setDocDirty(JSON.stringify(doc) !== committedRef.current);
      scheduleDraft();
    },
    [scheduleDraft],
  );

  // Title / tags edits save live (skips the initial render).
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    scheduleMeta();
  }, [title, tags, icon, scheduleMeta]);

  // Leaving the editor flushes the draft + metadata — never commits. This
  // screen used to cover ONLY unmount, so a reload, a tab close or an expired
  // session inside the debounce window lost the typing; the shared hook covers
  // all four exits. Timers are cleared inside the flush because it now runs on
  // paths that are not unmount, where an armed timer fires a redundant save.
  useFlushOnLeave(() => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    if (metaTimer.current) clearTimeout(metaTimer.current);
    void saveDraftRef.current();
    void saveMetaRef.current();
  });

  // ⌘/Ctrl+S commits.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void commitRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const [tocEditor, setTocEditor] = useState<Editor | null>(null);
  const [toc, setToc] = useState<TocEntry[]>([]);
  const onEditorReady = useCallback((editor: Editor) => {
    editorRef.current = editor;
    setTocEditor(editor);
  }, []);
  const onEditorBlur = useCallback(() => void saveDraftRef.current(), []);

  // Build the outline from the live doc, rebuilt (rAF-throttled) on every edit.
  // Re-subscribes when the editor remounts after an AI change (new instance).
  useEffect(() => {
    const ed = tocEditor;
    if (!ed) return;
    let raf = 0;
    const rebuild = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const next = buildPageToc(ed.getJSON());
        // Returning the previous array bails React out of the update, so typing
        // a sentence no longer re-renders this client once per frame.
        setToc((prev) => (sameToc(prev, next) ? prev : next));
      });
    };
    rebuild();
    ed.on('update', rebuild);
    return () => {
      cancelAnimationFrame(raf);
      ed.off('update', rebuild);
    };
  }, [tocEditor]);

  // Scroll the editor to a block by its stable id (outline click).
  const jumpToBlock = useCallback((id: string) => {
    const ed = editorRef.current;
    if (!ed) return;
    let pos: number | null = null;
    ed.state.doc.descendants((node, p) => {
      if (pos != null) return false;
      if (node.attrs?.id === id) {
        pos = p;
        return false;
      }
      return true;
    });
    if (pos == null) return;
    // A heading inside a folded section opens first, or there is nothing to see.
    revealFoldsAt(ed.view, pos);
    const dom = ed.view.nodeDOM(pos);
    if (dom instanceof HTMLElement)
      dom.scrollIntoView({ behavior: scrollBehavior(), block: 'start' });
  }, []);

  const onTitleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      editorRef.current?.commands.focus('start');
    }
  };

  const [editorKey, setEditorKey] = useState(0);
  // Set when leaving markdown mode (and cleared by the draft watcher): the
  // remounted PageEditor must seed on the locally-parsed doc, not the
  // props-derived `initialDoc`, which only updates on a server refetch.
  const [seedDoc, setSeedDoc] = useState<JSONContent | null>(null);

  // ── Markdown mode ───────────────────────────────────────────────────
  // The Markdown button swaps the formatted editor for a raw-markdown textarea
  // over the SAME draft machinery: edits parse through markdownToDoc into
  // docRef on a debounce (autosave, ⌘S commit, and the unmount flush all keep
  // working), and toggling back remounts PageEditor seeded on the parsed doc.
  // Round-trip note: block ids regenerate on every parse (markdown carries no
  // ids) — heading anchors re-mint, marks/diff overlays don't apply here.
  const [mdMode, setMdMode] = useState(false);
  const [mdText, setMdText] = useState('');
  const mdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Mirrored into a ref so the draft watcher (whose deps must stay
  // props-only) can ask "is the user in markdown mode right now".
  const mdModeRef = useRef(false);
  useEffect(() => {
    mdModeRef.current = mdMode;
  }, [mdMode]);
  const applyMd = useCallback(
    (text: string) => {
      if (mdTimer.current) clearTimeout(mdTimer.current);
      mdTimer.current = null;
      onDocChange(markdownToDoc(text) as JSONContent);
    },
    [onDocChange],
  );
  const onMdChange = useCallback(
    (text: string) => {
      setMdText(text);
      if (mdTimer.current) clearTimeout(mdTimer.current);
      mdTimer.current = setTimeout(() => applyMd(text), 250);
    },
    [applyMd],
  );
  const toggleMarkdown = useCallback(() => {
    if (!mdMode) {
      setMdText(docToMarkdown(docRef.current));
      setMarkerMode(false);
      setMdMode(true);
      return;
    }
    applyMd(mdText);
    setSeedDoc(docRef.current);
    setEditorKey((k) => k + 1);
    setMdMode(false);
  }, [mdMode, mdText, applyMd]);
  // Persistence in md mode leans on the debounced parse + the textarea's
  // onBlur flush (focus always leaves the textarea before navigation unmounts
  // us, mirroring the editor's own blur-flush). Unmount just drops the timer.
  useEffect(
    () => () => {
      if (mdTimer.current) clearTimeout(mdTimer.current);
    },
    [],
  );

  // ── Focus marker ────────────────────────────────────────────────────
  // `markerMode` turns the editor's left gutter into a section-marking strip;
  // `marks` is the set of block ids the user has marked for Pages to focus on.
  // Marks are an ephemeral working overlay — they never touch the document —
  // but we persist them per page in localStorage so a reload doesn't lose a
  // careful multi-section selection. They survive the editor remount on AI
  // changes (they live here, not in the editor).
  const marksKey = `mantle:page-marks:${initial.id}`;
  const [markerMode, setMarkerMode] = useState(false);
  const [marks, setMarks] = useState<string[]>([]);
  // Nav targets for the ‹ › highlight cycle — the diff's added+changed block ids
  // (removed ghosts have no node to scroll to). Derived from the overlay.
  const [editedIds, setEditedIds] = useState<string[]>([]);

  // ── Visual diff / review mode (Phase 3a Pass 2) ──────────────────────────
  // `reviewMode` paints the committed-vs-draft diff in the editor (added/changed
  // borders + removed ghosts + per-block Discard/Restore). Auto-enabled after an
  // AI run; toggleable. `diffOverlay` is recomputed (rAF-throttled) from the
  // committed baseline vs the live editor doc whenever review mode is on.
  const [reviewMode, setReviewMode] = useState(false);
  const [diffOverlay, setDiffOverlay] = useState<DiffOverlay | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(marksKey);
      if (raw) setMarks(JSON.parse(raw) as string[]);
    } catch {
      // ignore malformed / unavailable storage
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    try {
      if (marks.length) localStorage.setItem(marksKey, JSON.stringify(marks));
      else localStorage.removeItem(marksKey);
    } catch {
      // ignore
    }
  }, [marks, marksKey]);

  // ── Cycle through highlights (marked blue + edited green), in doc order ──
  const highlightCursor = useRef(-1);
  const gotoHighlight = useCallback(
    (dir: 1 | -1) => {
      const editor = editorRef.current;
      if (!editor) return;
      const set = new Set([...marks, ...editedIds]);
      if (set.size === 0) return;
      // Collect matching blocks in document order (descendants is pre-order).
      const hits: { id: string; pos: number }[] = [];
      editor.state.doc.descendants((node, pos) => {
        const id = node.attrs?.id as string | undefined;
        if (typeof id === 'string' && set.has(id) && !hits.some((h) => h.id === id)) {
          hits.push({ id, pos });
        }
        return true;
      });
      if (hits.length === 0) return;
      const cur = highlightCursor.current;
      const next =
        dir === 1 ? (cur < 0 ? 0 : (cur + 1) % hits.length) : cur <= 0 ? hits.length - 1 : cur - 1;
      highlightCursor.current = next;
      const dom = editor.view.nodeDOM(hits[next]!.pos);
      if (dom instanceof HTMLElement)
        dom.scrollIntoView({ behavior: scrollBehavior(), block: 'center' });
    },
    [marks, editedIds],
  );
  const highlightCount = new Set([...marks, ...editedIds]).size;
  const reviewChangeCount = diffOverlay
    ? diffOverlay.counts.added + diffOverlay.counts.changed + diffOverlay.counts.removed
    : 0;

  // The marked blocks as human-readable chips for the assistant composer — a
  // snippet of each block's text (or its kind, for figures), in document order.
  // This is the feedback loop for the marker: what you drag in the gutter shows
  // up, verbatim, as "focused section" chips in the chat, so there's never a
  // question of whether the assistant sees the selection.
  const assistSelection = useMemo<SurfaceSelection | null>(() => {
    if (marks.length === 0) return null;
    const markSet = new Set(marks);
    const items: { id: string; label: string }[] = [];
    tocEditor?.state.doc.forEach((node) => {
      const id = node.attrs?.id as string | undefined;
      if (!id || !markSet.has(id)) return;
      // One chip per mark id: legacy docs can carry duplicate block ids (the
      // pre-v0.120.1 split/paste mint), and a dup would double the chip count
      // vs the Mark button. First occurrence wins — same block the id-addressed
      // page tools resolve.
      if (items.some((i) => i.id === id)) return;
      items.push({ id, label: blockSnippet(node) });
    });
    // Marks whose block vanished (deleted while marked) still get a chip so the
    // count matches what buildFocusDirective sends.
    for (const id of marks) {
      if (!items.some((i) => i.id === id)) items.push({ id, label: 'Removed block' });
    }
    return {
      noun: 'section',
      items,
      onRemove: (id: string) => setMarks((prev) => prev.filter((m) => m !== id)),
      onClear: () => setMarks([]),
    };
    // editorKey: re-derive snippets when the editor remounts on a fresh draft.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marks, tocEditor, editorKey]);

  // Recompute the diff overlay (committed baseline vs live doc) while review
  // mode is on — rAF-throttled, re-subscribing when the editor remounts. Off →
  // clear. editedIds (nav targets) tracks the added+changed ids.
  useEffect(() => {
    const ed = tocEditor;
    if (!ed) return;
    if (!reviewMode) {
      setDiffOverlay(null);
      setEditedIds([]);
      return;
    }
    let raf = 0;
    const recompute = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const overlay = computeDiffOverlay(
          committedDocRef.current as Record<string, unknown>,
          ed.getJSON() as Record<string, unknown>,
        );
        setDiffOverlay(overlay);
        setEditedIds([...overlay.addedIds, ...overlay.changedIds]);
      });
    };
    recompute();
    ed.on('update', recompute);
    return () => {
      cancelAnimationFrame(raf);
      ed.off('update', recompute);
    };
  }, [tocEditor, reviewMode]);

  // Per-block diff action from the editor: Discard a change (revert one block to
  // the committed baseline / delete an added block) or Restore a removed block.
  // Mutates the live doc → onChange fires → autosave + overlay recompute.
  const onDiffAction = useCallback(
    (action: 'discard' | 'restore', id: string) => {
      const ed = editorRef.current;
      if (!ed) return;
      const committedById = new Map<string, JSONContent>();
      const collect = (n: { attrs?: { id?: unknown }; content?: unknown[] } | undefined) => {
        if (!n || typeof n !== 'object') return;
        const bid = n.attrs?.id;
        if (typeof bid === 'string') committedById.set(bid, n as JSONContent);
        for (const c of (n.content as (typeof n)[] | undefined) ?? []) collect(c);
      };
      collect(committedDocRef.current as never);

      if (action === 'discard') {
        let target: { pos: number; size: number } | null = null;
        ed.state.doc.descendants((node, pos) => {
          if (target) return false;
          if (node.attrs?.id === id) {
            target = { pos, size: node.nodeSize };
            return false;
          }
          return true;
        });
        if (!target) return;
        const t = target as { pos: number; size: number };
        const committedJson = committedById.get(id);
        ed.chain()
          .command(({ tr }) => {
            if (committedJson) {
              // changed → revert this block to its committed version
              tr.replaceWith(t.pos, t.pos + t.size, ed.schema.nodeFromJSON(committedJson));
            } else {
              // added → drop it
              tr.delete(t.pos, t.pos + t.size);
            }
            return true;
          })
          .run();
        return;
      }

      // restore — re-insert a removed top-level block at its old spot
      const committedJson = committedById.get(id);
      if (!committedJson) return;
      const ghost = diffOverlay?.removed.find((r) => r.id === id);
      let insertPos = 0;
      if (ghost?.afterId) {
        ed.state.doc.forEach((node, offset) => {
          if (node.attrs?.id === ghost.afterId) insertPos = offset + node.nodeSize;
        });
      }
      ed.chain()
        .command(({ tr }) => {
          tr.insert(insertPos, ed.schema.nodeFromJSON(committedJson));
          return true;
        })
        .run();
    },
    [diffOverlay],
  );

  // Watch the SERVER-PROVIDED draft prop. When a refetch (invalidation after
  // an AI run or a 409, mount revalidation, …) brings back a draft REV ahead
  // of everything this editor has seen, someone ELSE advanced the draft — the
  // Pages agent or a second device. Adopt it: reseed the refs and bump
  // editorKey, which remounts PageEditor with the new content (TipTap's
  // useEditor({ content }) only seeds on mount, so remount is the correct
  // primitive here — Phase 3a Pass 1 bug: 'panel says it changed the page but
  // the editor doesn't update').
  //
  // The REV comparison (not a content diff) is what makes this safe against
  // ECHOES of our own writes: refetches return the draft WE just autosaved,
  // and its JSONB round-trip re-orders object keys, so a string compare reads
  // it as foreign — adopting would reseat the editor on pre-typing content
  // with a stale rev, and the next autosave 409s ("changed elsewhere" toast
  // storm). Every server-side draft write bumps draft_rev, so rev-ahead ⇔
  // foreign change, exactly; echoes and stale responses are ≤ and ignored.
  useEffect(() => {
    const rev = initial.draftRev ?? 0;
    if (rev > draftRevRef.current) {
      // The editor remounts with this content; sync docRef to it too. Without
      // this, `docRef.current` still held the pre-run doc after a Pages edit
      // (onChange only fires on user typing), so Commit saw "nothing to commit"
      // (docStr === committedRef) and silently no-oped. commitPage commits the
      // POSTED doc, so docRef MUST reflect the freshly-loaded draft.
      const next = (initial.draft ?? initial.doc) as JSONContent;
      const nextStr = JSON.stringify(next);
      docRef.current = next;
      committedRef.current = JSON.stringify(initial.doc);
      committedDocRef.current = initial.doc as JSONContent; // diff baseline
      draftSavedRef.current = nextStr;
      // Adopt the freshly-loaded etag — a reload after a 409 (or an agent run)
      // resyncs the base so the next autosave/commit isn't a guaranteed conflict.
      draftRevRef.current = rev;
      // Editor is reseeding on server truth — lift the post-409 autosave pause.
      conflictRef.current = false;
      setDocDirty(nextStr !== committedRef.current);
      // Server truth supersedes any markdown-exit seed; and if the user is IN
      // markdown mode, refresh the textarea to the adopted draft so their next
      // keystroke can't clobber the foreign change with stale text.
      setSeedDoc(null);
      setMdText((prev) => (mdModeRef.current ? docToMarkdown(next) : prev));
      setEditorKey((k) => k + 1);
    }
  }, [initial.draft, initial.doc, initial.draftRev]);

  const onAiChanged = useCallback(
    (changedBlockIds?: string[]) => {
      // An AI run (array arg, even empty) enters review mode so the user sees the
      // diff; a discard (no arg) leaves it. The overlay itself is recomputed from
      // committed-vs-draft after the remount — no need to thread block ids here.
      setReviewMode(changedBlockIds !== undefined);
      // Pull the latest draft from the server. Invalidating the page query
      // refetches getPage; the new `initial.draft` propagates down through the
      // outer gate, and the useEffect above detects the prop change and bumps
      // editorKey THEN — so PageEditor remounts with the right content, not the
      // stale-before-refetch content.
      void queryClient.invalidateQueries({ queryKey: ['pages', initial.id] });
    },
    [queryClient, initial.id],
  );

  // Wire the global assistant overlay to this page: arm the Pages specialist,
  // pin this page as context, fold the gutter marks into a focus directive, and
  // refresh the editor into review mode when Pages edits the draft. Replaces the
  // old in-page AI-assist panel; the draft/Commit flow is unchanged.
  const focusDirective = useMemo(() => (marks.length ? buildFocusDirective(marks) : null), [marks]);
  const onPagesEdited = useCallback(() => onAiChanged([]), [onAiChanged]);
  const { busy: aiPending } = useSurfaceAssist({
    node: { id: initial.id, kind: 'page', label: title || 'Untitled page' },
    focusDirective,
    selection: assistSelection,
    changeCount: reviewChangeCount,
    onEdited: onPagesEdited,
  });

  // Revert the entire draft to the last commit (Pages' edits AND any unsaved
  // typing) — the whole-draft escape hatch the assist panel used to host. Leaves
  // review mode; the draft watcher remounts the editor on the fresh draft.
  const [reverting, setReverting] = useState(false);
  /** Before a version restore: save what the debounce still holds, and
   *  wait out a save on the wire, so the brain sees the draft (a restore
   *  over it asks first). */
  const flushDraftNow = useCallback(async () => {
    if (draftTimer.current) clearTimeout(draftTimer.current);
    if (!readOnly) await saveDraftRef.current();
    while (saveInFlightRef.current) await new Promise((r) => setTimeout(r, 50));
  }, [readOnly]);

  const revertDraft = useCallback(async () => {
    if (reverting) return;
    setReverting(true);
    try {
      await apiSend(`/api/pages/${initial.id}/discard-draft`, 'POST');
      toast.success('Draft reverted to the live version');
      onAiChanged();
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return;
      toast.error(e instanceof Error ? e.message : 'Could not revert draft');
    } finally {
      setReverting(false);
    }
  }, [reverting, initial.id, onAiChanged, toast]);

  const confirmDelete = async () => {
    deletedRef.current = true; // suppress flush
    try {
      await apiSend(`/api/pages/${initial.id}`, 'DELETE');
    } catch (e) {
      deletedRef.current = false;
      if (e instanceof ApiError && e.status === 401) return;
      toast.error(e instanceof Error ? e.message : 'Could not delete page');
      return;
    }
    toast.success('Page deleted');
    // Drop the list cache so the deleted page is gone when we land back there.
    void queryClient.invalidateQueries({ queryKey: ['pages'] });
    router.push(PAGES_FOLDERS);
  };

  // The item header (contract 2026-10-21): the SAME one row as the read
  // view, in edit mode. The title is edited in place here (no title band);
  // the icon is the picker; tags and the read-only note sit behind Info.
  // Commit is the one word button. The pressed pencil leaves editing (back to
  // the page in the list, which reopens it). The editor's own toggles
  // (Review, Mark, Revert, Markdown) are the page's tools and fold into More
  // as the pane narrows; marker navigation sits in the content.
  const iconPicker = (
    <HeaderIconPicker
      icon={icon}
      fallback="📄"
      onSelect={setIcon}
      onClear={() => setIcon(null)}
      label="Change page icon"
      readOnly={readOnly}
    />
  );
  const titleField = (
    <HeaderTitleField
      value={title}
      onChange={setTitle}
      onKeyDown={onTitleKeyDown}
      placeholder="New page"
      label="Page title"
      readOnly={readOnly}
    />
  );
  const status = readOnly ? null : (
    <DraftPill committing={committing} saving={draftSaving} dirty={docDirty} />
  );
  const download = useExportTool(initial.id);
  const solidTool = useSolidTool();
  const tools: HeaderTool[] = [
    solidTool,
    ...(docDirty && !readOnly
      ? [
          {
            key: 'review',
            label:
              reviewChangeCount > 0
                ? `Review changes (${reviewChangeCount})`
                : 'Review changes: what Publish will make live',
            icon: <GitCompareArrows />,
            pressed: reviewMode,
            onSelect: () => setReviewMode((v) => !v),
          },
        ]
      : []),
    {
      key: 'mark',
      label:
        marks.length > 0
          ? `Marker (${marks.length} marked)`
          : 'Marker: mark sections for Pages to focus on',
      icon: <Highlighter />,
      pressed: markerMode,
      onSelect: () => setMarkerMode((v) => !v),
    },
    ...(readOnly
      ? []
      : [
          {
            key: 'markdown',
            label: 'Edit as markdown',
            icon: <FileCode2 />,
            pressed: mdMode,
            onSelect: toggleMarkdown,
          },
        ]),
    ...(docDirty && !readOnly
      ? [
          {
            key: 'revert',
            label: reverting ? 'Reverting…' : 'Revert the draft to the live version',
            icon: <Undo2 />,
            onSelect: () => void revertDraft(),
          },
        ]
      : []),
    {
      key: 'history',
      label: 'History: the versions earlier publishes replaced',
      icon: <History />,
      onSelect: () => setHistoryOpen(true),
    },
    ...(isAdminUser ? [download] : []),
  ];
  const header = (
    <ItemHeader
      sticky
      section="Pages"
      visual={iconPicker}
      title={titleField}
      badges={status}
      textActions={
        readOnly ? null : (
          <Button size="sm" onClick={() => void commit()} disabled={!docDirty || committing}>
            <GitCommitHorizontal /> Publish
          </Button>
        )
      }
      access={
        <AccessSlot
          type="page"
          nodeId={initial.id}
          canShare={access.share}
          shares={initial}
          beforeEnable={commit}
        />
      }
      tools={tools}
      onDelete={access.manage ? () => setDeleteOpen(true) : undefined}
      deleteDisabled={!access.manage}
      deleteLabel="Delete page"
      edit={
        readOnly
          ? { disabled: true }
          : { href: `/pages/${initial.id}`, pressed: true, label: 'Done editing: back to the page' }
      }
      info={{
        rows: [
          {
            label: 'Tags',
            value: readOnly ? (
              tags.length > 0 ? (
                <span className="flex flex-wrap gap-1">
                  {tags.map((t) => (
                    <TagPill key={t} tag={t} />
                  ))}
                </span>
              ) : (
                'none'
              )
            ) : (
              <TagInput value={tags} onChange={setTags} placeholder="Add tags…" />
            ),
          },
          ...(readOnly ? [{ label: 'Access', value: readOnlyNote(access) }] : []),
        ],
      }}
      infoLabel="About this page"
    />
  );

  // Marker navigation belongs to the content: shown while there are marked
  // or edited sections to step through.
  const markerBar =
    marks.length > 0 || highlightCount > 0 ? (
      <div className="flex items-center gap-2 px-6 pt-4 text-xs text-muted-foreground">
        {highlightCount > 0 && (
          <div className="flex items-center rounded-md border border-border">
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-r-none"
              onClick={() => gotoHighlight(-1)}
              aria-label="Previous highlight"
              title="Jump to previous highlight (marked + edited)"
            >
              <ChevronUp />
            </Button>
            <span className="px-1 tabular-nums" aria-hidden>
              {highlightCount}
            </span>
            <Button
              variant="ghost"
              size="icon-xs"
              className="rounded-l-none"
              onClick={() => gotoHighlight(1)}
              aria-label="Next highlight"
              title="Jump to next highlight (marked + edited)"
            >
              <ChevronDown />
            </Button>
          </div>
        )}
        {marks.length > 0 && (
          <Button
            size="xs"
            variant="ghost"
            onClick={() => setMarks([])}
            title="Clear all marked sections"
          >
            Clear {marks.length} marked
          </Button>
        )}
      </div>
    ) : null;

  return (
    // `h-full` (not min-h-full) is required so the side-by-side flex
    // container below can give each pane a definite height — without it,
    // the page wrapper grows past the viewport when the editor body is
    // long, and the AI-assist panel's input form ends up off-screen
    // (Phase 3a Pass 1 launch bug). The editor pane now handles its own
    // scroll via the `overflow-y-auto` wrapper directly inside the
    // side-by-side, which works equally well whether the panel is open
    // or closed.
    <div className="flex h-full min-h-0 flex-col">
      <SetPageTitle title={title || 'Untitled page'} />

      {header}

      {/* The editor scrolls in its own pane. Min-h-0 on the wrapper is required
          per ui-style-guide.md so it doesn't hijack the page scroll. Pages-assist
          now lives in the global assistant overlay (auto-armed for this page). */}
      {/* The page's display area: a canvas the page embeds opens live over
          it (CanvasEmbedHost), the header above stays. */}
      <CanvasEmbedHost className="flex min-h-0 flex-1 flex-col">
        {mdMode ? (
          /* Markdown mode is a flat, full-pane source view: header band pinned
             on top, the textarea filling the remaining height edge-to-edge with
             its own internal scroll. The measure deliberately doesn't apply
             here — markdown source is not prose and wants the pane — and
             backlinks stay hidden until the user toggles back. */
          <>
            {aiPending && (
              <div className="flex items-center gap-2 border-b border-border bg-primary/10 px-6 py-2 text-sm">
                <Loader2 className="size-4 shrink-0 animate-spin text-primary-ink" aria-hidden />
                <span className="font-medium text-foreground">Pages is editing your page…</span>
                <span className="text-muted-foreground">— your changes are safe</span>
              </div>
            )}
            <Textarea
              value={mdText}
              autoFocus
              spellCheck={false}
              aria-label="Page markdown source"
              onChange={(e) => onMdChange(e.target.value)}
              onBlur={() => applyMd(mdText)}
              className="min-h-0 w-full flex-1 resize-none rounded-none border-0 bg-transparent px-6 py-5 font-mono text-sm leading-relaxed text-foreground focus-visible:ring-inset focus-visible:ring-offset-0"
            />
          </>
        ) : (
          /* The measure. The body opens at a width at the LEFT of the pane,
             beside the folders, and carries a handle on its right edge that
             locks to Activity's edge (MeasurePane). 1120px, not the 1100px the
             list preview opens at: this body carries the editor's left gutter
             (the marker rail) on top of the same outline aside. */
          <MeasurePane id="page-editor" defaultSize="1120px" minSize="520px">
            <div className="h-full min-h-0 overflow-y-auto scrollbar-thin">
              {markerBar}

              {/* Document body — outline rail (left, wide screens) + content
                  that fills the rest of the measure. */}
              <div className="flex w-full gap-6 px-6 py-8">
                {toc.length > 0 && (
                  <aside className={OUTLINE_ASIDE}>
                    <div className="sticky top-6 max-h-[calc(100vh-9rem)] overflow-y-auto scrollbar-thin">
                      <PageOutline entries={toc} onJump={jumpToBlock} />
                    </div>
                  </aside>
                )}
                <div className={PAGE_BODY} data-testid="page-body">
                  {/* A page's doc JSON is written by the editor, by the
                      assistant, and by ingestion — three producers, so a node
                      shape TipTap cannot render is a real possibility, and it
                      used to take the header, the outline and the review
                      controls down with it. `editorKey` is deliberately the
                      reset key as well as the mount key: everything that
                      remounts the editor (a version restore, a mode switch)
                      is also a fresh chance for it to work. */}
                  <SurfaceErrorBoundary label="this page" resetKeys={[editorKey]}>
                    <PageEditor
                      key={editorKey}
                      content={seedDoc ?? initialDoc}
                      pageId={initial.id}
                      folderId={initial.folderId}
                      folderIndex
                      markerMode={markerMode}
                      marks={marks}
                      diff={reviewMode ? diffOverlay : null}
                      onDiffAction={onDiffAction}
                      onMarksChange={setMarks}
                      onChange={onDocChange}
                      onBlur={onEditorBlur}
                      onEditorReady={onEditorReady}
                      editable={!aiPending && !readOnly}
                    />
                  </SurfaceErrorBoundary>
                  {aiPending && (
                    <div className="mt-3 flex items-center gap-2 rounded-md border border-primary/30 bg-primary/10 px-3 py-2 text-sm shadow-sm">
                      <Loader2
                        className="size-4 shrink-0 animate-spin text-primary-ink"
                        aria-hidden
                      />
                      <span className="font-medium text-foreground">
                        Pages is editing your page…
                      </span>
                      <span className="text-muted-foreground">— your changes are safe</span>
                    </div>
                  )}
                  {markerMode && !aiPending && (
                    <p className="mt-3 pl-10 text-xs italic text-muted-foreground">
                      Marker on: drag the left gutter to mark sections
                      {marks.length > 0 ? ` (${marks.length} marked)` : ''}, then ask Pages (⌘I).
                    </p>
                  )}
                  <PageBacklinks backlinks={backlinks} />
                </div>
              </div>
            </div>
          </MeasurePane>
        )}
      </CanvasEmbedHost>

      <PageHistorySheet
        page={{ id: initial.id, title }}
        open={historyOpen}
        onOpenChange={setHistoryOpen}
        beforeRestore={flushDraftNow}
        onRestored={() => onAiChanged([])}
      />
      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{title || 'Untitled page'}”?</AlertDialogTitle>
            <AlertDialogDescription>This can’t be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

/** Short human-readable label for a marked top-level block: its text (squashed,
 *  truncated) or its kind when it has none (figures, dividers). Drives the
 *  "focused section" chips in the assistant composer. */
function blockSnippet(node: { textContent: string; type: { name: string } }): string {
  const text = node.textContent.trim().replace(/\s+/g, ' ');
  if (text) return text.length > 44 ? `${text.slice(0, 44)}…` : text;
  const nice: Record<string, string> = {
    image: 'Image',
    fileEmbed: 'File embed',
    horizontalRule: 'Divider',
    table: 'Table',
    childPage: 'Page link',
    folderIndex: 'Folder index',
    codeBlock: 'Code block',
  };
  return nice[node.type.name] ?? node.type.name;
}
