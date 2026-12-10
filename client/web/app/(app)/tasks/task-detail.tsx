'use client';

import { AccessSlot } from '@/components/share/access-slot';
import { useEffect, useRef, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { Archive, ArchiveRestore, Check, Flag } from 'lucide-react';
import { FormShell } from '@mantle/web-ui/ui/form-shell';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { RowButton } from '@mantle/web-ui/ui/row-button';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { cn } from '@mantle/web-ui/lib/utils';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { NO_IMAGES } from '@mantle/web-ui/no-images';
import { useToast } from '@mantle/web-ui/ui/toast';
import { decideTaskPaste } from '@/lib/task-files';
import { HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { TaskForm, taskToForm, type TaskPayload } from './task-form';
import { PRIORITY_BADGE, STATUSES, STATUS_BADGE, STATUS_LABEL, type Status } from './task-meta';
import { TaskTodos } from './task-todos';
import { TaskFilesCard, useTaskFiles } from './task-files';
import { TaskSendCard, TaskSubmissionCard, useSubmitTargets } from './task-submit';
import type { SubmissionKind, TaskSubmission } from '@/lib/task-submit';
import type { TaskRow as WireTaskRow, TaskTodo } from '@mantle/client-types';

// Wire shape is the GET /api/tasks mapper's output — single source of truth.
// Re-exported so the list client keeps importing it from here; a drift between
// the @mantle/content row and what this screen renders is now a compile error.
// `statusBeforeDone` (the status a reopen restores) and `submission` (a task
// sent to Admin, or the copy Admin received) are optional in the brain's
// contract but newer than the pinned one: drop the widening at the pin bump.
export type TaskRow = WireTaskRow & {
  statusBeforeDone?: Status | null;
  submission?: TaskSubmission;
};
export type { Status };

/** A partial task write (status move, todos edit) — subset of the form payload. */
export type TaskPatch = Partial<TaskPayload> & {
  todos?: TaskTodo[];
  /** File the task away (or restore it). The server stamps `archivedAt`. */
  archived?: boolean;
  /** Take a done task back to the status it had before done. The brain
   *  remembers that status; an explicit `status` in the same patch wins. */
  reopen?: boolean;
};

/**
 * Presentational task detail — the client owns the tasks list + all fetches and
 * passes the fresh row + callbacks, so a status toggle from the list card and an
 * edit here stay in sync. Manages only its own edit-mode flag.
 */
export function TaskDetail({
  task,
  onToggleStatus,
  onSave,
  onPatch,
  onDelete,
  onReplace,
  sendKind,
  editing: editingProp,
  onEditingChange,
}: {
  task: TaskRow;
  /** The brain's row after a send or a reply, to put in place of this one. */
  onReplace: (task: TaskRow) => void;
  /** The kind the Send card starts on (a task made from "Report"). */
  sendKind?: SubmissionKind;
  /** Edit mode from the task's address (`?edit=1`); internal when absent. */
  editing?: boolean;
  onEditingChange?: (editing: boolean) => void;
  onToggleStatus: () => void;
  onSave: (payload: TaskPayload) => Promise<boolean>;
  onPatch: (patch: TaskPatch) => Promise<boolean>;
  onDelete: () => void;
}) {
  const [editingState, setEditingState] = useState(false);
  const editing = editingProp ?? editingState;
  const setEditing = (on: boolean) => {
    if (onEditingChange) onEditingChange(on);
    else setEditingState(on);
  };
  const [deleteOpen, setDeleteOpen] = useState(false);
  const done = task.status === 'done';
  const archived = !!task.archivedAt;
  const overdue = !!task.dueAt && new Date(task.dueAt) < new Date() && !done;
  const toast = useToast();
  const { files, uploading, upload, remove } = useTaskFiles(task.id);
  const submitTargets = useSubmitTargets();
  const rootRef = useRef<HTMLDivElement>(null);
  const [dropping, setDropping] = useState(false);

  // Paste a screenshot or a copied file onto the task (lib/task-files has
  // the decision). The listener is on the document, because a paste with
  // nothing focused lands on the body, not on this pane. It takes a paste
  // aimed at this pane or at nothing; a text box elsewhere (the list's
  // search, a chat) keeps its own. Not while the form is open.
  useEffect(() => {
    if (editing) return;
    const onPaste = (e: ClipboardEvent) => {
      if (e.defaultPrevented || !e.clipboardData) return;
      const root = rootRef.current;
      const target = e.target instanceof Node ? e.target : null;
      const aimed =
        !!root &&
        (target === null ||
          target === document.body ||
          target === document.documentElement ||
          root.contains(target));
      if (!aimed) return;
      // A text box inside the pane (a checklist item) keeps its own paste:
      // a picture pasted there is not meant for the task.
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable || target.closest('input, textarea') !== null)
      ) {
        return;
      }
      const d = decideTaskPaste(
        Array.from(e.clipboardData.types),
        Array.from(e.clipboardData.files),
        e.clipboardData.getData('text/plain'),
      );
      if (d.kind === 'text') return;
      // Ours either way: else a Finder paste types the file's name.
      e.preventDefault();
      if (d.kind === 'reject') toast.error(d.reason);
      // Every file: the check names one of a type a task does not take.
      else upload(Array.from(e.clipboardData.files));
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, [editing, upload, toast]);

  /** A drag that carries files (not text, not a card being moved). */
  const carriesFiles = (e: React.DragEvent) => Array.from(e.dataTransfer.types).includes('Files');

  const deleteDialog = (
    <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete “{task.title}”?</AlertDialogTitle>
          <AlertDialogDescription>
            {files.length > 0 &&
              `This also deletes its ${files.length === 1 ? 'file' : `${files.length} files`}. `}
            This cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            onClick={() => {
              setDeleteOpen(false);
              onDelete();
            }}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  if (editing) {
    return (
      // Same boxed composer as the "New task" pane — create and edit are the
      // same form, so they get the same surface. Width comes from the panel
      // divider, not a `max-w-*` here.
      // The item header (contract 2026-10-21) in edit mode: the same row as
      // the read view; the pressed pencil leaves editing. The form keeps its
      // Save and Cancel at its foot.
      <div>
        <ItemHeader
          section="Tasks"
          title={task.title}
          badges={<HeaderPill>editing</HeaderPill>}
          access={<AccessSlot type="task" nodeId={task.id} canShare shares={task} />}
          onDelete={() => setDeleteOpen(true)}
          deleteLabel="Delete task"
          edit={{
            onSelect: () => setEditing(false),
            pressed: true,
            label: 'Done editing: discard unsaved',
          }}
          info={{ tags: task.tags }}
          infoLabel="About this task"
        />
        <div className="p-4 md:p-6">
          <FormShell>
            <TaskForm
              initial={taskToForm(task)}
              submitLabel="Save task"
              onSubmit={async (payload) => {
                if (await onSave(payload)) setEditing(false);
              }}
              onCancel={() => setEditing(false)}
            />
          </FormShell>
        </div>
        {deleteDialog}
      </div>
    );
  }

  return (
    // Fills the panel, like the composer: the divider sets the reading width,
    // so reading a task and editing it occupy the same column. No card wrapper
    // here, unlike the composer — the body and checklist below are
    // already cards, and boxing them again just nests borders.
    // Files dropped anywhere on it go on the task.
    <div
      ref={rootRef}
      className="relative min-h-full"
      onDragOver={(e) => {
        if (!carriesFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
        if (!dropping) setDropping(true);
      }}
      onDragLeave={(e) => {
        // Moving between children fires a leave too; only leaving the pane counts.
        if (e.relatedTarget instanceof Node && e.currentTarget.contains(e.relatedTarget)) return;
        setDropping(false);
      }}
      onDrop={(e) => {
        if (!carriesFiles(e)) return;
        e.preventDefault();
        setDropping(false);
        upload(Array.from(e.dataTransfer.files));
      }}
    >
      {dropping && (
        <div className="pointer-events-none absolute inset-2 z-10 flex items-center justify-center rounded-md border-2 border-dashed border-primary/50 bg-primary/5 text-sm font-medium text-primary-ink">
          Drop to add to this task
        </div>
      )}
      <div>
        {/* The item header (contract 2026-10-21): one row. The done box leads,
            a sibling of the `h2` (a control nested in a heading would join its
            accessible name). The status is the one state pill, still a
            picker; priority, due date and tags sit behind Info. Archive is
            the task's own tool: the reversible way to put finished work away. */}
        <ItemHeader
          section="Tasks"
          lead={
            <RowButton
              onClick={onToggleStatus}
              className={cn(
                'flex size-6 shrink-0 items-center justify-center rounded-md border transition-colors',
                done
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-input hover:bg-muted',
              )}
              aria-label={done ? 'Mark not done' : 'Mark done'}
              aria-pressed={done}
            >
              {done && <Check className="size-4" />}
            </RowButton>
          }
          title={
            <span className={cn(done && 'text-muted-foreground line-through')}>{task.title}</span>
          }
          badges={
            <Select
              value={task.status}
              onValueChange={(status) => void onPatch({ status: status as Status })}
            >
              {/* A status PILL, not a field: rounded-full, no border, and it
                  carries the badge colour. */}
              <SelectTrigger
                aria-label="Status"
                className={cn(
                  'h-6 w-auto shrink-0 gap-1.5 rounded-full border-0 px-2.5 text-[11px] font-medium',
                  STATUS_BADGE[task.status],
                )}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {STATUSES.map((s) => (
                  <SelectItem key={s} value={s}>
                    {STATUS_LABEL[s]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
          access={<AccessSlot type="task" nodeId={task.id} canShare shares={task} />}
          tools={[
            {
              key: 'archive',
              label: archived ? 'Restore from archive' : 'Archive',
              icon: archived ? <ArchiveRestore /> : <Archive />,
              onSelect: () => void onPatch({ archived: !archived }),
            },
          ]}
          onDelete={() => setDeleteOpen(true)}
          deleteLabel="Delete task"
          move={{ kind: 'tasks', item: { id: task.id, title: task.title } }}
          edit={{ onSelect: () => setEditing(true), label: 'Edit task' }}
          info={{
            tags: task.tags,
            rows: [
              {
                label: 'Priority',
                value: (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5',
                      PRIORITY_BADGE[task.priority],
                    )}
                  >
                    <Flag className="size-3" /> {task.priority}
                  </span>
                ),
              },
              ...(task.dueAt
                ? [
                    {
                      label: 'Due',
                      value: (
                        <span className={cn(overdue && 'font-medium text-destructive-ink')}>
                          {formatDateTime(task.dueAt)}
                          {overdue && ' · overdue'}
                        </span>
                      ),
                    },
                  ]
                : []),
            ],
          }}
          infoLabel="About this task"
        />
        <div className="space-y-4 p-4 md:p-6">
          {task.submission && (
            <TaskSubmissionCard
              taskId={task.id}
              submission={task.submission}
              targets={submitTargets}
              onReplied={(t) => {
                toast.success('Reply sent');
                onReplace(t);
              }}
            />
          )}

          {/* No picture loads from a body: a request's task holds a client's
            or a member's words (client tier audit U5). */}
          {task.body && (
            <SectionCard title="Description">
              <article className="prose prose-sm dark:prose-invert max-w-none prose-accent">
                <ReactMarkdown remarkPlugins={[remarkGfm]} components={NO_IMAGES}>
                  {task.body}
                </ReactMarkdown>
              </article>
            </SectionCard>
          )}

          <TaskFilesCard
            taskId={task.id}
            files={files}
            uploading={uploading}
            onUpload={upload}
            onRemove={(fileId) => void remove(fileId)}
          />

          {!task.submission && submitTargets.length > 0 && (
            <TaskSendCard
              taskId={task.id}
              targets={submitTargets}
              initialKind={sendKind}
              onSent={(t) => {
                toast.success('Task sent');
                onReplace(t);
              }}
            />
          )}

          <TaskTodos todos={task.todos} onChange={(todos) => void onPatch({ todos })} />

          {task.summary && (
            <SectionCard title="Indexed summary">
              <p className="text-sm text-muted-foreground">{task.summary}</p>
            </SectionCard>
          )}

          {deleteDialog}
        </div>
      </div>
    </div>
  );
}
