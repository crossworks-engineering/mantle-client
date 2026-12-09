'use client';

import { useState, useTransition } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { KeyRound, Plus } from 'lucide-react';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { FormShell } from '@mantle/web-ui/ui/form-shell';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { useToast } from '@mantle/web-ui/ui/toast';
import { SecretForm, emptySecretForm, type SecretBody } from './secret-form';
import { SecretDetail, type SecretRow } from './secret-detail';
import { ItemTree } from '@/components/item-tree/item-tree';
import { useTreeSearch } from '@/components/item-tree/use-tree-search';
import { secretsAdapter } from '@/components/item-tree/kinds/simple';
import { treeKey } from '@/components/item-tree/tree-api';
import { useFileNewItem } from '@/components/item-tree/use-file-new-item';
import type { TreeFolder } from '@mantle/web-ui/types/tree';
import { play } from '@/lib/sounds/play';
import { shareMarksOf } from '@/components/share/access-stack';
import { useListWorkspace } from '@/components/workspaces/use-list-workspace';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import {
  SECRET_GONE_TEXT,
  landingNote,
  SECRETS_REFUSED_TEXT,
  secretFailureText,
  secretsFailureOf,
} from '@/lib/secrets-screen';

/** `in`: "New secret inside" a tree folder, where it goes once saved. */
type Selection = { mode: 'create'; in?: TreeFolder } | { mode: 'view'; id: string } | null;

/** The item tree of secrets and folders (docs/folder-tree.md), beside the
 *  open secret. */
export function SecretsClient() {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [pending, startTransition] = useTransition();
  const [treeQuery, setTreeQuery] = useTreeSearch();
  // The tree has no rows to default to, so it opens on the empty pane rather
  // than the create form.
  const [sel, setSel] = useState<Selection>(null);
  const { fileNew, confirm: fileConfirm } = useFileNewItem('secrets', 'secret');
  // The tree row the open secret was opened from: its share marks, for the
  // header's Access slot (a secret read by its own route carries the caps,
  // not who it is shared with).
  const [openedRow, setOpenedRow] = useState<unknown>(null);
  // Said in the create form when a new secret is shared the moment it is
  // saved (the switcher shows a shared workspace the login moderates).
  const sharedOnSave = landingNote(useListWorkspace(), useShellWorkspaces()?.workspaces);

  const refresh = () => {
    startTransition(() => {
      void queryClient.invalidateQueries({ queryKey: ['secrets'] });
      void queryClient.invalidateQueries({ queryKey: treeKey('secrets') });
    });
  };

  // The open secret, read by its id; same key and shape as the
  // /secrets/[id] deep link.
  const viewId = sel?.mode === 'view' ? sel.id : null;
  const selectedSecretQuery = useQuery({
    queryKey: ['secrets', viewId],
    queryFn: () => apiFetch<{ secret: SecretRow }>(`/api/secrets/${viewId}`),
    enabled: !!viewId,
    retry: false,
  });
  const selected =
    viewId && selectedSecretQuery.data?.secret.id === viewId
      ? selectedSecretQuery.data.secret
      : null;

  const createSecret = async (body: SecretBody) => {
    const fileIn = sel?.mode === 'create' ? sel.in : undefined;
    let secret: SecretRow;
    try {
      ({ secret } = await apiSend<{ secret: SecretRow }>('/api/secrets', 'POST', body));
    } catch (err) {
      play('danger');
      toast.error(secretFailureText(err, 'create'));
      return;
    }
    queryClient.setQueryData(['secrets', secret.id], { secret });
    setSel({ mode: 'view', id: secret.id });
    if (fileIn) void fileNew(secret.id, fileIn);
    play('success');
    toast.success(`Saved “${secret.title}”`);
    refresh();
  };

  const onUpdated = (s: SecretRow) => {
    queryClient.setQueryData(['secrets', s.id], { secret: s });
    void queryClient.invalidateQueries({ queryKey: treeKey('secrets') });
  };

  const onDeleted = () => {
    setSel(null);
    refresh();
  };

  // ONE detail pane for all three states, as /tasks does it.
  const detailPane =
    sel?.mode === 'create' ? (
      <div className="p-6">
        {/* §6c: boxed, left-aligned card, width from the divider. */}
        <FormShell>
          <div className="flex items-center gap-2">
            <KeyRound className="size-5 text-primary-ink" aria-hidden />
            <h2 className="text-lg font-semibold">
              {sel.in ? `New secret in “${sel.in.name}”` : 'New secret'}
            </h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Stored sealed (AES-256-GCM). Only the title, description, and tags are indexed.
          </p>
          {sharedOnSave ? (
            <p className="text-xs font-medium text-foreground" data-testid="secret-landing-note">
              {sharedOnSave}
            </p>
          ) : null}
          <SecretForm
            initial={emptySecretForm()}
            submitLabel="Save secret"
            submitting={pending}
            onSubmit={createSecret}
            onCancel={() => setSel(null)}
          />
        </FormShell>
      </div>
    ) : selected ? (
      <SecretDetail
        key={selected.id}
        secret={selected}
        shares={shareMarksOf(selected, openedRow)}
        onUpdated={onUpdated}
        onDeleted={onDeleted}
      />
    ) : viewId && selectedSecretQuery.isPending ? (
      <div className="flex h-full items-center justify-center" role="status" aria-label="Loading">
        <Spinner />
      </div>
    ) : viewId && selectedSecretQuery.isError ? (
      // Fixed words by the status: gone (deleted, or no longer shared with
      // this login), refused, or a failure to try again.
      <div className="flex h-full flex-col items-center justify-center gap-3 p-10 text-center text-sm text-muted-foreground">
        {secretsFailureOf(selectedSecretQuery.error) === 'error' ? (
          <>
            <p>Couldn&apos;t load this secret.</p>
            <Button variant="outline" size="sm" onClick={() => selectedSecretQuery.refetch()}>
              Retry
            </Button>
          </>
        ) : (
          <p>
            {secretsFailureOf(selectedSecretQuery.error) === 'refused'
              ? SECRETS_REFUSED_TEXT
              : SECRET_GONE_TEXT}
          </p>
        )}
      </div>
    ) : (
      <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
        Select a secret, or add a new one.
      </div>
    );

  return (
    <MasterDetail
      id="secrets"
      list={
        <aside className="flex h-full flex-col bg-muted/20">
          {fileConfirm}
          <ItemTree
            kind="secrets"
            adapter={secretsAdapter}
            selectedItemId={viewId}
            query={treeQuery}
            onQueryChange={setTreeQuery}
            searchPlaceholder="Find secrets and folders by name…"
            newItemInFolder={{
              label: 'secret',
              icon: KeyRound,
              onCreate: (f) => setSel({ mode: 'create', in: f }),
            }}
            actions={
              <Button type="button" size="sm" onClick={() => setSel({ mode: 'create' })}>
                <Plus /> New
              </Button>
            }
            onOpenItem={(item) => {
              setOpenedRow(item);
              setSel({ mode: 'view', id: item.id });
            }}
          />
        </aside>
      }
      detail={detailPane}
    />
  );
}
