'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Lock, Plus, Trash2 } from 'lucide-react';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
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
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { SecretInput } from '@mantle/web-ui/ui/secret-input';
import { Label } from '@mantle/web-ui/ui/label';
import { FieldHint, hintId } from '@mantle/web-ui/ui/field-hint';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';

type Pw = { id: string; label: string; lastUsedAt: string | null; createdAt: string };

export function PdfPasswordsClient() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const pwQuery = useQuery({
    queryKey: ['pdf-passwords'],
    queryFn: () => apiFetch<{ passwords: Pw[] }>('/api/pdf-passwords'),
  });
  const [label, setLabel] = useState('');
  const [password, setPassword] = useState('');
  const [pending, setPending] = useState(false);
  // The row whose Delete was clicked: the confirm dialog is open for it.
  const [deleteTarget, setDeleteTarget] = useState<Pw | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: ['pdf-passwords'] });

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return toast.error('Enter a password');
    setPending(true);
    try {
      await apiSend('/api/pdf-passwords', 'POST', {
        label: label.trim() || undefined,
        password,
      });
      await invalidate();
      setLabel('');
      setPassword('');
      toast.success('Password added');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not add');
    } finally {
      setPending(false);
    }
  };

  const remove = async (id: string) => {
    try {
      await apiSend(`/api/pdf-passwords/${id}`, 'DELETE');
      await invalidate();
      toast.success('Password deleted');
    } catch {
      toast.error('Could not delete');
    }
  };

  if (pwQuery.isPending) {
    return (
      <div className="flex justify-center py-12">
        <Spinner />
      </div>
    );
  }
  if (pwQuery.isError && !pwQuery.data) {
    return (
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-3 py-12 text-sm text-muted-foreground">
        <p>Couldn&apos;t load PDF passwords.</p>
        <Button variant="outline" size="sm" onClick={() => pwQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const rows = pwQuery.data.passwords;

  return (
    <div className="space-y-6 p-6">
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <Lock className="size-5 text-primary-ink" aria-hidden />
          <h2 className="text-lg font-semibold">PDF passwords</h2>
        </div>
        <p className="text-sm text-muted-foreground">
          Passwords for encrypted PDF attachments (bank statements, invoices — often the last digits
          of an ID or an account number). When an email attachment is locked, the extractor tries
          each of these to unlock and read it. Sealed at rest; shown once here, never again.
        </p>
      </div>

      <form
        onSubmit={add}
        className="flex flex-col gap-3 rounded-md border border-border p-4 sm:flex-row sm:items-end"
      >
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="pw-label">Label (optional)</Label>
          <Input
            id="pw-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Nedbank — account no"
            aria-describedby={hintId('pw-label')}
          />
          <FieldHint id="pw-label">
            A reminder of which document this unlocks — you won&apos;t see the password again.
          </FieldHint>
        </div>
        <div className="flex-1 space-y-1.5">
          <Label htmlFor="pw-value">Password</Label>
          <SecretInput
            id="pw-value"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="e.g. 1136603190"
            autoComplete="off"
            aria-describedby={hintId('pw-value')}
          />
          <FieldHint id="pw-value" warn="Every stored password is tried on every locked PDF.">
            Tried automatically when a locked attachment arrives.
          </FieldHint>
        </div>
        <SubmitButton pending={pending}>
          <Plus /> Add
        </SubmitButton>
      </form>

      {rows.length === 0 ? (
        <p className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
          No PDF passwords yet. Add one above and locked attachments will start unlocking on the
          next extraction.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {rows.map((r) => (
            <li key={r.id} className="flex items-center gap-3 px-3 py-2.5 text-sm">
              <KeyRound className="size-4 shrink-0 text-muted-foreground" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-medium">{r.label || 'Untitled'}</div>
                <div className="text-xs text-muted-foreground">
                  {r.lastUsedAt
                    ? `Last unlocked a PDF ${formatDateTime(r.lastUsedAt)}`
                    : 'Not used yet'}
                </div>
              </div>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">•••••</span>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="size-7 text-muted-foreground hover:text-destructive-ink"
                onClick={() => setDeleteTarget(r)}
                aria-label={`Delete ${r.label || 'Untitled'}`}
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.label || 'Untitled'}”?</AlertDialogTitle>
            <AlertDialogDescription>
              The memory core can no longer open a PDF that needs this password. The password cannot
              be read back: to use it again you enter it again.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                const target = deleteTarget;
                if (!target) return;
                setDeleteTarget(null);
                void remove(target.id);
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
