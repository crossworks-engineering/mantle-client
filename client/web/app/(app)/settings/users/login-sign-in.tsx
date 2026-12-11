'use client';

/**
 * A login's own sign-in on Settings > Users: the Company sign-in card (its
 * link, Remove link, the Outside person switch) and the Change email
 * dialog. The rules and the words: lib/login-sign-in.ts.
 */
import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2 } from 'lucide-react';
import type { OidcAdminSummaryDTO } from '@mantle/client-types';
import { apiFetch, apiSend, ApiError } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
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
import { Input } from '@mantle/web-ui/ui/input';
import { Switch } from '@mantle/web-ui/ui/switch';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { Field, FieldError, FieldLabel } from '@mantle/web-ui/ui/field';
import { FieldHint } from '@mantle/web-ui/ui/field-hint';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
import { useToast } from '@mantle/web-ui/ui/toast';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { loginRefusalText } from '@/lib/login-refusals';
import {
  emailChangedText,
  emailProblem,
  notLinkedText,
  outsideSwitchShown,
  removeLinkText,
  summaryOn,
  type EmailChanged,
} from '@/lib/login-sign-in';

const OIDC_KEY = ['users-oidc'];

/** The company sign-in summary; a box a release behind (404) reads as off. */
function useOidcSummary() {
  return useQuery({
    queryKey: OIDC_KEY,
    queryFn: async (): Promise<OidcAdminSummaryDTO> => {
      try {
        return await apiFetch<OidcAdminSummaryDTO>('/api/users/oidc');
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return { mode: 'off' };
        throw err;
      }
    },
  });
}

/** The Company sign-in card of one login. Nothing when company sign-in is
 *  off on the box. */
export function CompanySignInCard({
  loginId,
  email,
  disabled,
  isSelf,
}: {
  loginId: string;
  email: string;
  disabled: boolean;
  isSelf: boolean;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const q = useOidcSummary();
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [pending, setPending] = useState(false);
  const s = summaryOn(q.data);
  if (!s) return null;
  const link = s.logins.find((l) => l.loginId === loginId) ?? null;

  const refresh = () => queryClient.invalidateQueries({ queryKey: OIDC_KEY });

  const removeLink = async () => {
    setPending(true);
    try {
      await apiSend(`/api/users/${loginId}/oidc`, 'DELETE');
      toast.success(`Link removed for ${email}`);
      setConfirmRemove(false);
      await refresh();
    } catch (err) {
      // The refusal says what to do first (set a password): close the
      // confirm so the card is in view.
      setConfirmRemove(false);
      toast.error(loginRefusalText(err, 'Could not remove the link'));
    } finally {
      setPending(false);
    }
  };

  const setOutside = async (outside: boolean) => {
    setPending(true);
    try {
      await apiSend(`/api/users/${loginId}/oidc`, 'PATCH', { outside });
      toast.success(outside ? 'Marked as an outside person' : 'Outside mark cleared');
      await refresh();
    } catch (err) {
      toast.error(loginRefusalText(err, 'Could not change the mark'));
    } finally {
      setPending(false);
    }
  };

  const title = (
    <span className="flex items-center gap-2">
      <Building2 className="size-4 text-muted-foreground" /> Company sign-in
    </span>
  );

  // Only active logins are listed: a disabled one has no sign-in to show.
  if (!link) {
    return (
      <SectionCard
        title={title}
        description={
          disabled
            ? 'This login is disabled, so its company sign-in is not shown. A link it holds stays: enable the login to see or remove it.'
            : 'This login does not sign in with a password, so it has no company sign-in.'
        }
      />
    );
  }

  return (
    <>
      <SectionCard
        title={title}
        description={link.linked ? `Linked to their ${s.label} account.` : notLinkedText(s, link)}
        actions={
          link.linked ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={pending}
              onClick={() => setConfirmRemove(true)}
            >
              Remove link
            </Button>
          ) : undefined
        }
      >
        {link.linked && (
          <div className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">Linked</div>
              <div className="mt-0.5">{link.linkedAt ? formatDateTime(link.linkedAt) : '-'}</div>
            </div>
            <div>
              <div className="text-xs uppercase tracking-wider text-muted-foreground">
                Last used
              </div>
              <div className="mt-0.5">
                {link.lastUsedAt ? formatDateTime(link.lastUsedAt) : 'Not used yet'}
              </div>
            </div>
          </div>
        )}
        {outsideSwitchShown(s, link, isSelf) && (
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-sm font-medium">Outside person</div>
              <p className="text-xs text-muted-foreground">
                Someone outside the company. When company sign-in is required, they keep their
                password.
                {s.mode === 'required' && link.outside
                  ? ' Turning it off ends their password sessions.'
                  : ''}
              </p>
            </div>
            <Switch
              checked={link.outside}
              disabled={pending}
              onCheckedChange={(v) => void setOutside(v)}
              aria-label="Outside person"
            />
          </div>
        )}
      </SectionCard>
      <AlertDialog
        open={confirmRemove}
        onOpenChange={(o) => !o && !pending && setConfirmRemove(false)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove the company sign-in link?</AlertDialogTitle>
            <AlertDialogDescription>{removeLinkText(s, email, isSelf)}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={pending}
              onClick={(e) => {
                e.preventDefault();
                void removeLink();
              }}
            >
              Remove link
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** Whether the company directory (SCIM) is on: then the dialog says so. */
function useScimOn(open: boolean) {
  return useQuery({
    queryKey: ['users-scim'],
    enabled: open,
    queryFn: async () => {
      try {
        return (await apiFetch<{ on: boolean }>('/api/users/scim')).on === true;
      } catch {
        return false;
      }
    },
  });
}

/** Change a login's email: the sign-in name. */
export function ChangeEmailDialog({
  open,
  onOpenChange,
  loginId,
  email,
  onChanged,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  loginId: string;
  email: string;
  onChanged: () => void;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [value, setValue] = useState('');
  const [error, setError] = useState<string>();
  const [pending, setPending] = useState(false);
  const scimOn = useScimOn(open).data === true;

  const close = (o: boolean) => {
    if (pending) return;
    if (!o) {
      setValue('');
      setError(undefined);
    }
    onOpenChange(o);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const problem = emailProblem(value, email);
    if (problem) {
      setError(problem);
      document.getElementById('change-email-value')?.focus();
      return;
    }
    setError(undefined);
    setPending(true);
    try {
      const done = await apiSend<EmailChanged>(`/api/users/${loginId}/email`, 'PATCH', {
        email: value.trim(),
      });
      // A SCIM-managed login: the words say to change the directory too, and
      // the info tone keeps it on screen as long as a success.
      if (done.scim) toast.info(emailChangedText(done));
      else toast.success(emailChangedText(done));
      setValue('');
      onOpenChange(false);
      onChanged();
      void queryClient.invalidateQueries({ queryKey: OIDC_KEY });
    } catch (err) {
      setError(loginRefusalText(err, 'Could not change the email'));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change email</DialogTitle>
          <DialogDescription>
            {email} signs in with the new email at once; the old one stops working. Their sessions,
            devices and company sign-in link stay. They are told, and the audit log records both
            emails.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="space-y-3">
          <Field data-invalid={!!error || undefined}>
            <FieldLabel htmlFor="change-email-value">New email</FieldLabel>
            <Input
              id="change-email-value"
              type="email"
              required
              autoComplete="off"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="name@example.com"
              aria-invalid={!!error || undefined}
              aria-describedby={
                error
                  ? 'change-email-value-error change-email-value-hint'
                  : 'change-email-value-hint'
              }
            />
            <FieldHint
              id="change-email-value"
              warn={
                scimOn
                  ? 'If the company directory manages this login, change the name there too, or it may add a second login for the old email.'
                  : undefined
              }
            >
              No other login may use it.
            </FieldHint>
            <FieldError id="change-email-value-error">{error}</FieldError>
          </Field>
          <div className="flex justify-end pt-1">
            <SubmitButton pending={pending}>Change email</SubmitButton>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
