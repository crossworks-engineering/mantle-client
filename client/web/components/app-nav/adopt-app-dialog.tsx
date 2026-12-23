'use client';

/**
 * Adopt a copy of an app that a linked box shares (brain task f06dfc45,
 * phase 3): its name here and the workspace it lands in, then the new app
 * opens.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { CopyPlus } from 'lucide-react';
import { ApiError } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
import { Field, FieldError, FieldGroup, FieldLabel } from '@mantle/web-ui/ui/field';
import { Input } from '@mantle/web-ui/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import { treeKey } from '@/components/item-tree/tree-api';
import { itemHref } from '@/components/layout/use-item-address';
import { useListWorkspace } from '@/components/workspaces/use-list-workspace';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import { adoptApp, adoptTargets, type SharedAppRef } from '@/lib/app-adopt';
import { workspaceLabel } from '@/lib/workspaces';

export function AdoptAppDialog({
  app,
  title,
  open,
  onOpenChange,
}: {
  app: SharedAppRef;
  title: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open ? <AdoptForm app={app} title={title} /> : null}
    </Dialog>
  );
}

function AdoptForm({ app, title }: { app: SharedAppRef; title: string }) {
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const targets = adoptTargets(useShellWorkspaces()?.workspaces ?? [], useListWorkspace());
  const [name, setName] = useState(title);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ws = picked ?? targets[0]?.id ?? null;

  async function adopt() {
    setBusy(true);
    setError(null);
    try {
      const made = await adoptApp(app, name, ws);
      void queryClient.invalidateQueries({ queryKey: ['apps'] });
      void queryClient.invalidateQueries({ queryKey: treeKey('apps') });
      if (made.published) toast.success(`“${made.title}” is yours now. It starts empty.`);
      else toast.info(`“${made.title}” is copied, but it did not build here. See its editor.`);
      router.push(itemHref('apps', made.id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not adopt this app. Try again.');
      setBusy(false);
    }
  }

  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Adopt a copy</DialogTitle>
        <DialogDescription>
          The copy is a new app here, with no data. You can change it as you like.
        </DialogDescription>
      </DialogHeader>
      <form
        noValidate
        onSubmit={(ev) => {
          ev.preventDefault();
          if (!busy) void adopt();
        }}
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="adopt-name">Name</FieldLabel>
            <Input
              id="adopt-name"
              value={name}
              maxLength={200}
              onChange={(ev) => setName(ev.target.value)}
              placeholder={title}
            />
          </Field>
          {targets.length > 0 ? (
            <Field>
              <FieldLabel htmlFor="adopt-workspace">Workspace</FieldLabel>
              <Select value={ws ?? undefined} onValueChange={setPicked}>
                <SelectTrigger id="adopt-workspace" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {targets.map((w) => (
                    <SelectItem key={w.id} value={w.id}>
                      {workspaceLabel(w)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          ) : null}
          {error ? <FieldError>{error}</FieldError> : null}
          <div className="flex justify-end">
            <Button type="submit" disabled={busy}>
              {busy ? <Spinner /> : <CopyPlus />}
              {busy ? 'Copying and building' : 'Adopt a copy'}
            </Button>
          </div>
        </FieldGroup>
      </form>
    </DialogContent>
  );
}
