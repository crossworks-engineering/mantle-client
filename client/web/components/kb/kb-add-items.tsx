'use client';

import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { SearchNodeHit } from '@mantle/client-types';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
import { Input } from '@mantle/web-ui/ui/input';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { isKbKind, type KbKind, type KbRef } from '@/lib/kb';
import { hitWorkspaceOf } from '@/lib/workspace-hits';
import { workspaceErrorText } from '@/lib/workspaces';
import { KindIcon } from './kb-parts';

/** Find pages, files and presents of the workspace and add them, one click
 *  each: the dialog stays for the next. */
export function AddItemsDialog({
  workspace,
  title,
  held,
  max,
  onAdd,
  onClose,
}: {
  workspace: { id: string; name: string };
  title: string;
  /** What the list has already. */
  held: readonly string[];
  max: number;
  onAdd: (id: string, ref: KbRef & { kind: KbKind }) => void;
  onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const found = useQuery({
    queryKey: ['kb-items', workspace.id, q],
    queryFn: () =>
      apiFetch<{ results: SearchNodeHit[] }>(
        `/api/search?${new URLSearchParams({ q, ws: workspace.id, limit: '50' }).toString()}`,
      ),
    enabled: q.length > 1,
    placeholderData: keepPreviousData,
  });
  // The search looks in every workspace: a section holds only what this one does.
  const items = (found.data?.results ?? []).flatMap((h) =>
    isKbKind(h.type) && hitWorkspaceOf(h)?.id === workspace.id
      ? [{ id: h.id, kind: h.type, title: h.title || 'Untitled' }]
      : [],
  );
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="pr-6 break-words">{title}</DialogTitle>
          <DialogDescription>
            Find pages, files and presents of {workspace.name}, and click each one to add.
          </DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Search ${workspace.name}…`}
          aria-label={`Search ${workspace.name}`}
        />
        <div className="h-72 overflow-y-auto scrollbar-thin">
          {q.length < 2 ? (
            <Say>Type a word from its title or its text.</Say>
          ) : found.isError ? (
            <Say>{workspaceErrorText(found.error, 'The search did not work. Try again.')}</Say>
          ) : found.isPending ? (
            <div className="flex justify-center p-10">
              <Spinner />
            </div>
          ) : items.length === 0 ? (
            <Say>
              Nothing found in {workspace.name} for “{q}”. Try more words of its title.
            </Say>
          ) : (
            <ul>
              {items.map(({ id, ...ref }) => (
                <li key={id}>
                  <RowButton
                    className="flex w-full items-center gap-3 px-2 py-2 text-sm"
                    disabled={held.includes(id) || held.length >= max}
                    onClick={() => onAdd(id, ref)}
                  >
                    <KindIcon kind={ref.kind} />
                    <span className="min-w-0 flex-1 truncate text-start">{ref.title}</span>
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {held.includes(id) ? 'Added' : 'Add'}
                    </span>
                  </RowButton>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="flex justify-end">
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

const Say = ({ children }: { children: React.ReactNode }) => (
  <p className="p-6 text-center text-sm text-muted-foreground">{children}</p>
);
