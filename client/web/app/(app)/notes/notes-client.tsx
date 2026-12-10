'use client';

import { useItemAddress } from '@/components/layout/use-item-address';
import { useRememberLastOpened } from '@/components/last-opened/last-opened';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Sparkles, Trash2 } from 'lucide-react';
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
import { shareMarksOf } from '@/components/share/access-stack';
import { AccessSlot } from '@/components/share/access-slot';
import { useExportTool } from '@/components/export/export-menu';
import { ItemHeader } from '@/components/layout/item-header';
import { useZenMode } from '@/components/layout/zen-mode';
import { useToast } from '@mantle/web-ui/ui/toast';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { useSurfaceAssist } from '@/components/assistant/use-surface-assist';
import { NewButton } from '@/components/item-list/item-list-header';
import { useIsAdminUser } from '@/components/workspaces/use-shell-workspaces';
import { itemAccess, readOnlyNote } from '@/lib/item-access';
import { DropdownMenuItem } from '@mantle/web-ui/ui/dropdown-menu';
import { ItemTree } from '@/components/item-tree/item-tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { notesAdapter } from '@/components/item-tree/kinds/simple';
import { treeKey } from '@/components/item-tree/tree-api';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import { NoteMarkdown } from '@/components/note-markdown';
import { ownerNoteAssetPath } from '@/lib/note-media';
import { NoteEditor, type NoteRow } from './note-editor';

export function NotesClient() {
  const queryClient = useQueryClient();
  const toast = useToast();

  // The item tree of notes and folders (docs/folder-tree.md).
  const [treeQuery, setTreeQuery] = useTreeSearch();

  // The note in the address: `/notes/<id>` reads it, `/notes/<id>?edit=1`
  // edits it, beside the folders (item header contract, phase 5). An old
  // `?selected=` link moves there. A NEW note has no address until it saves.
  const address = useItemAddress('notes', 'selected');
  const [selectedId, setSelectedId] = useState<string | null>(address.id);
  useEffect(() => {
    if (address.id) setSelectedId(address.id);
  }, [address.id]);

  // The open note, read by its id (the tree rows carry no body).
  const selectedNoteQuery = useQuery({
    queryKey: ['notes', selectedId],
    queryFn: () => apiFetch<{ note: NoteRow }>(`/api/notes/${selectedId}`).then((r) => r.note),
    enabled: !!selectedId,
  });
  const [creating, setCreating] = useState(false);
  // Editing: a new note, or the open one at its edit address.
  const editing = creating || address.editing;
  // "New note inside" a tree folder: where the note goes once it is saved.
  const [createIn, setCreateIn] = useState<TreeFolder | null>(null);
  const { fileNew, confirm: fileConfirm } = useFileNewItem('notes', 'note');
  // Maximise from the item header (the shell's focus mode) collapses the
  // folders, in the read view and the editor alike.
  const { zen } = useZenMode();
  // The tree row a note was opened from: its share marks, for Access.
  const [openedRow, setOpenedRow] = useState<unknown>(null);
  const [dirty, setDirty] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Pick<NoteRow, 'id' | 'title'> | null>(null);
  /** Pending action held back by the unsaved-changes guard. */
  const [discard, setDiscard] = useState<{ run: () => void } | null>(null);

  // ── Selection / edit state machine ──────────────────────────────────
  const selected = useMemo<NoteRow | null>(
    () => (selectedId && selectedNoteQuery.data?.id === selectedId ? selectedNoteQuery.data : null),
    [selectedId, selectedNoteQuery.data],
  );
  // Notes opens on this note next time (lib/last-opened.ts): one the user
  // picked and that loaded.
  useRememberLastOpened('notes', selectedId && selected?.id === selectedId ? selectedId : null);

  // Pin whatever the right pane is showing. The chip is removable when it
  // isn't what the user meant.
  useSurfaceAssist({
    node: selected
      ? { id: selected.id, kind: 'note', label: selected.title || 'Untitled note' }
      : null,
  });

  /** Run an action, but if the editor has unsaved changes, confirm first. */
  const guard = useCallback(
    (run: () => void) => {
      if (editing && dirty) setDiscard({ run });
      else run();
    },
    [editing, dirty],
  );

  const exitEdit = useCallback(() => {
    setCreating(false);
    setDirty(false);
    if (address.id && address.editing) address.open(address.id);
  }, [address]);

  const selectNote = (id: string) =>
    guard(() => {
      setSelectedId(id);
      setCreating(false);
      setDirty(false);
      if (id !== address.id || address.editing) address.open(id);
    });

  const startCreate = (folder: TreeFolder | null = null) =>
    guard(() => {
      setCreateIn(folder);
      setCreating(true);
    });

  const startEdit = () => {
    setCreating(false);
    if (selected) address.open(selected.id, true);
  };

  const onSaved = (saved: NoteRow) => {
    const fileIn = creating ? createIn : null;
    setCreateIn(null);
    setCreating(false);
    setDirty(false);
    setSelectedId(saved.id);
    address.open(saved.id);
    void queryClient.invalidateQueries({ queryKey: ['notes'] });
    void queryClient.invalidateQueries({ queryKey: treeKey('notes') });
    if (fileIn) void fileNew(saved.id, fileIn);
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await apiSend(`/api/notes/${deleteTarget.id}`, 'DELETE');
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return; // already bounced to /login
      toast.error(e instanceof Error ? e.message : 'Could not delete note');
      return;
    }
    toast.success('Note deleted');
    if (selected?.id === deleteTarget.id) exitEdit();
    if (selectedId === deleteTarget.id) {
      setSelectedId(null);
      if (address.id === deleteTarget.id) address.close();
    }
    setDeleteTarget(null);
    void queryClient.invalidateQueries({ queryKey: ['notes'] });
    void queryClient.invalidateQueries({ queryKey: treeKey('notes') });
  };

  return (
    <>
      <MasterDetail
        id="notes"
        // The screen's old clamps, so the column lands and stops where it did.
        defaultListSize="380px"
        minListSize="300px"
        maxListSize="760px"
        // A note is PROSE, so it takes the three-panel default: a bounded card
        // with a real grab handle and the spacer holding the slack, the way
        // Formulas and Contacts read. It opens at 900px — the measure /pages
        // chose — and `maxDetailSize="100%"` leaves its own handle no ceiling,
        // so a member who wants the whole window can still drag for it.
        //
        // ⚠ This was `detailFills`, and both halves of the comment defending it
        // were wrong. A markdown editor is text the writer READS while writing;
        // style guide §8 puts prose under the default and says so twice,
        // naming `/pages` shipping `detailFills` as the mistake. And the mode
        // below is not "literally called full width" — focus-toggle.tsx labels
        // it "Focus mode". For prose the guide is explicit that focus should
        // remove the CHROME, not re-flow the paragraph the writer is in the
        // middle of, which is exactly what the spacer absorbing the freed width
        // does. So this screen keeps its spacer.
        defaultDetailSize="900px"
        // 480, like /pages: this pane holds the editor AND the preview beside
        // it, and two columns inside the 420px default is not two columns.
        minDetailSize="480px"
        maxDetailSize="100%"
        // Focus mode. The list COLLAPSES rather than unmounting, so the search
        // box, scroll position and page survive the round trip — see the prop's
        // note in master-detail.tsx.
        listCollapsed={zen}
        itemOpen={!!address.id || creating}
        // Through the guard: a draft with changes asks before it goes.
        onBack={() =>
          guard(() => {
            setCreating(false);
            if (address.id) address.close();
          })
        }
        list={
          <aside className="flex h-full flex-col">
            <ItemTree
              kind="notes"
              adapter={notesAdapter}
              selectedItemId={creating ? null : (selected?.id ?? null)}
              query={treeQuery}
              onQueryChange={setTreeQuery}
              searchPlaceholder="Find notes and folders by name…"
              newItemInFolder={{ label: 'note', onCreate: (f) => startCreate(f) }}
              actions={<NewButton onClick={() => startCreate()} />}
              onOpenItem={(item) => {
                setOpenedRow(item);
                selectNote(item.id);
              }}
              itemActions={(item) =>
                itemAccess(item).manage ? (
                  <DropdownMenuItem
                    className="text-destructive-ink focus:text-destructive-ink"
                    onSelect={() => setDeleteTarget({ id: item.id, title: item.title })}
                  >
                    <Trash2 />
                    Delete…
                  </DropdownMenuItem>
                ) : null
              }
              // A share or a move changes the level the open item is read
              // at: its header badge and client thread follow.
              onChanged={() => void queryClient.invalidateQueries({ queryKey: ['notes'] })}
            />
          </aside>
        }
        // Both the editor and the preview open with their own sticky header
        // above a scrolling body, so each keeps its own scroller.
        // `h-full overflow-hidden` means the pane's scroller can never
        // overflow, so only one bar is ever painted.
        detail={
          <div className="md:h-full md:overflow-hidden">
            {/* No editor without mayEdit, never on a snapshot copy (W6b fix
                round): the read view instead. */}
            {editing && (creating || itemAccess(selected).edit) ? (
              <NoteEditor
                note={creating ? null : selected}
                shares={selected ? shareMarksOf(selected, openedRow) : undefined}
                onDelete={
                  !creating && selected && itemAccess(selected).manage
                    ? () => setDeleteTarget(selected)
                    : undefined
                }
                onSaved={onSaved}
                onCancel={() => guard(exitEdit)}
                onDirtyChange={setDirty}
              />
            ) : selected ? (
              <NotePreview
                note={selected}
                shares={shareMarksOf(selected, openedRow)}
                onEdit={startEdit}
                onDelete={() => setDeleteTarget(selected)}
              />
            ) : (
              <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
                Select a note, or click{' '}
                <span className="mx-1 font-medium text-foreground">New</span> to start one.
              </div>
            )}
          </div>
        }
      />

      {fileConfirm}
      {/* Discard-unsaved-changes guard */}
      <AlertDialog open={discard !== null} onOpenChange={(o) => !o && setDiscard(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Discard unsaved changes?</AlertDialogTitle>
            <AlertDialogDescription>
              This note has edits that haven’t been saved. Leaving now will lose them.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep editing</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                const run = discard?.run;
                setDirty(false);
                setDiscard(null);
                run?.();
              }}
            >
              Discard
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete confirm */}
      <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.title}”?</AlertDialogTitle>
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
    </>
  );
}

/** Right-pane read view — de-boxed: full-width prose, sticky header, own scroll. */
function NotePreview({
  note,
  shares,
  onEdit,
  onDelete,
}: {
  note: NoteRow;
  /** The share marks for Access (`shareMarksOf`). */
  shares: unknown;
  onEdit: () => void;
  onDelete: () => void;
}) {
  // Export is a route only an Admin user may call (W6b).
  const isAdminUser = useIsAdminUser();
  // The login's caps on the note (W6b fix round): no Edit without mayEdit
  // (never on a snapshot copy), no Grant Access or Delete without mayManage.
  const access = itemAccess(note);
  const readNote = readOnlyNote(access);
  const download = useExportTool(note.id);
  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* The item header (contract 2026-10-21): one row; tags, dates and the
          read-only note behind Info. */}
      <ItemHeader
        section="Notes"
        visual={<FileText className="size-4" aria-hidden />}
        title={note.title || 'Untitled note'}
        access={<AccessSlot type="note" nodeId={note.id} canShare={access.share} shares={shares} />}
        tools={isAdminUser ? [download] : []}
        onDelete={access.manage ? onDelete : undefined}
        deleteDisabled={!access.manage}
        deleteLabel="Delete note"
        move={access.move ? { kind: 'notes', item: { id: note.id, title: note.title } } : null}
        edit={access.edit ? { onSelect: onEdit, label: 'Edit note' } : { disabled: true }}
        info={{
          tags: note.tags,
          rows: [
            ...(readNote ? [{ label: 'Access', value: readNote }] : []),
            { label: 'Updated', value: formatDateTime(note.updatedAt) },
            { label: 'Created', value: formatDateTime(note.createdAt) },
          ],
        }}
        infoLabel="About this note"
      />

      <div className="min-h-0 flex-1 space-y-5 overflow-y-auto scrollbar-thin p-4 md:p-6">
        <article className="prose prose-sm dark:prose-invert max-w-none prose-accent prose-document">
          {note.content ? (
            <NoteMarkdown content={note.content} assetPath={ownerNoteAssetPath} />
          ) : (
            <p className="text-sm italic text-muted-foreground">
              No content yet.
              {access.edit ? (
                <>
                  {' '}
                  Click the <span className="font-medium not-italic text-foreground">
                    pencil
                  </span>{' '}
                  to add some.
                </>
              ) : null}
            </p>
          )}
        </article>

        {/* Digest notes store the same text as content and summary (the note IS
            a summary) — skip the box rather than render the body twice. */}
        {note.summary && note.summary.trim() !== note.content.trim() && (
          <SectionCard
            title={
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="size-3.5 text-muted-foreground" aria-hidden /> Indexed summary
              </span>
            }
          >
            <p className="text-sm text-muted-foreground">{note.summary}</p>
          </SectionCard>
        )}
      </div>
    </div>
  );
}
