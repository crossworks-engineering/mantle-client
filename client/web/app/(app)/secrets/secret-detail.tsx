'use client';

import { useState, useTransition } from 'react';
import { KeyRound } from 'lucide-react';
import { FormShell } from '@mantle/web-ui/ui/form-shell';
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
import { apiSend } from '@mantle/web-ui/api-fetch';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { SecretForm, type Kind, type SecretBody, type SecretFormValues } from './secret-form';
import { SecretValue, type SecretPayload } from './secret-value';
import { play } from '@/lib/sounds/play';
import { HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { AccessSlot } from '@/components/share/access-slot';
import { itemAccess, readOnlyNote, type ItemCaps } from '@/lib/item-access';
import { secretFailureText, withKeptCaps } from '@/lib/secrets-screen';

/** What the Access panel says under its rows on a secret. */
export const SECRET_ACCESS_HINT =
  'People in a workspace you share this with can reveal its value. Each reveal is logged.';

export type SecretRow = {
  id: string;
  title: string;
  description: string;
  kind: Kind;
  tags: string[];
  hasNote: boolean;
  fieldCount: number;
  summary: string | null;
  createdAt: string;
  updatedAt: string;
  // What the login may do with it (the brain's caps, as on every item) and
  // who it is shared with (a list row's marks). A brain that sends none
  // leaves every control on and refuses in its own words.
} & ItemCaps & { workspaces?: unknown; hasLink?: boolean };

/**
 * A secret's detail: the item header (contract 2026-10-21), then reveal
 * (decrypt on demand), edit and delete. Used in the master-detail right pane
 * and on the /secrets/[id] deep-link page. Callbacks let the host keep its
 * list and route in sync. Mount with `key={secret.id}` so another secret
 * resets the revealed and edit state.
 *
 * What the login may do is what the brain says on the row (`itemAccess`):
 * whoever reads it reveals it; Edit needs `mayEdit` (a grant with Write on);
 * Delete, Move and Access need `mayManage`. The screen adds no rule.
 *
 * A revealed value lives in this component's state only: never in the query
 * cache, the address, a toast or an error text (secret-value.tsx shows it).
 */
export function SecretDetail({
  secret,
  shares,
  onUpdated,
  onDeleted,
}: {
  secret: SecretRow;
  /** The share marks for Access (`shareMarksOf`): the row it was opened
   *  from. Absent: the secret's own marks, else its grants. */
  shares?: unknown;
  onUpdated?: (s: SecretRow) => void;
  onDeleted?: () => void;
}) {
  const toast = useToast();
  const [meta, setMeta] = useState(secret);
  const [revealed, setRevealed] = useState<SecretPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [editInitial, setEditInitial] = useState<SecretFormValues | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const access = itemAccess(meta);
  const readNote = readOnlyNote(access);

  const fetchPayload = async (): Promise<SecretPayload | null> => {
    try {
      const { payload } = await apiSend<{ payload: SecretPayload }>(
        `/api/secrets/${meta.id}/reveal`,
        'POST',
      );
      return payload;
    } catch (err) {
      toast.error(secretFailureText(err, 'reveal'));
      return null;
    }
  };

  const reveal = async () => {
    setLoading(true);
    try {
      const payload = await fetchPayload();
      if (payload) setRevealed(payload);
    } finally {
      setLoading(false);
    }
  };

  const startEdit = async () => {
    setLoading(true);
    try {
      const payload = revealed ?? (await fetchPayload());
      if (!payload) return;
      setRevealed(payload);
      setEditInitial({
        title: meta.title,
        description: meta.description,
        kind: meta.kind,
        tags: meta.tags,
        note: payload.note,
        fields: payload.fields.length > 0 ? payload.fields : [{ label: '', value: '' }],
      });
      setEditing(true);
    } finally {
      setLoading(false);
    }
  };

  const saveEdit = async (body: SecretBody) => {
    let updated: SecretRow;
    try {
      ({ secret: updated } = await apiSend<{ secret: SecretRow }>(
        `/api/secrets/${meta.id}`,
        'PATCH',
        body,
      ));
    } catch (err) {
      play('danger');
      toast.error(secretFailureText(err, 'save'));
      return;
    }
    play('success');
    // A brain that answers a save without caps: keep the ones on screen.
    updated = withKeptCaps(updated, meta);
    setMeta(updated);
    setRevealed({ note: body.note, fields: body.fields });
    setEditing(false);
    onUpdated?.(updated);
  };

  const confirmDelete = async () => {
    setDeleteOpen(false);
    try {
      await apiSend(`/api/secrets/${meta.id}`, 'DELETE');
    } catch (err) {
      toast.error(secretFailureText(err, 'delete'));
      return;
    }
    toast.success(`Deleted “${meta.title}”`);
    startTransition(() => onDeleted?.());
  };

  // The item header, read and edit mode alike. Every control on the row and
  // in its More menu is a person's own act for an agent (`data-agent-risk`):
  // Edit reads the value, and Delete, Move and Access start here.
  const header = (
    <ItemHeader
      data-agent-risk="person"
      edit={
        !access.edit
          ? { disabled: true }
          : editing
            ? { onSelect: () => setEditing(false), pressed: true, label: 'Stop editing' }
            : { onSelect: startEdit, label: 'Edit secret' }
      }
      section="Secrets"
      visual={<KeyRound className="size-4" aria-hidden />}
      title={meta.title || 'Untitled secret'}
      badges={<HeaderPill title="The kind of secret">{meta.kind}</HeaderPill>}
      access={
        <AccessSlot
          type="secret"
          nodeId={meta.id}
          canShare={access.share}
          shares={shares ?? meta}
          hint={SECRET_ACCESS_HINT}
        />
      }
      onDelete={access.manage ? () => setDeleteOpen(true) : undefined}
      deleteDisabled={!access.manage}
      deleteLabel="Delete secret"
      move={access.move ? { kind: 'secrets', item: { id: meta.id, title: meta.title } } : null}
      info={{
        description: meta.description || undefined,
        tags: meta.tags,
        rows: [
          ...(readNote ? [{ label: 'Access', value: readNote }] : []),
          ...(meta.summary && !meta.description ? [{ label: 'Indexed', value: meta.summary }] : []),
          { label: 'Updated', value: formatDateTime(meta.updatedAt) },
          { label: 'Created', value: formatDateTime(meta.createdAt) },
        ],
      }}
      infoLabel="About this secret"
    />
  );

  if (editing && editInitial) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {header}
        {/* Same boxed composer as the "New secret" pane (§6c): create and
            edit are the same form, so they get the same surface. */}
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-4 md:p-6">
          <FormShell>
            <SecretForm
              initial={editInitial}
              submitLabel="Save secret"
              submitting={pending}
              onSubmit={saveEdit}
              onCancel={() => setEditing(false)}
            />
          </FormShell>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {header}
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto scrollbar-thin p-4 md:p-6">
        <SecretValue
          fieldCount={meta.fieldCount}
          hasNote={meta.hasNote}
          revealed={revealed}
          loading={loading}
          onReveal={reveal}
          onHide={() => setRevealed(null)}
          emptyHint={access.edit ? ' Click the pencil to add some.' : ''}
        />
      </div>

      <AlertDialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{meta.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The encrypted value will be wiped. This cannot be undone.
            </AlertDialogDescription>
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
