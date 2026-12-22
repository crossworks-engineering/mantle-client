'use client';

import { useEffect, useId, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MoreHorizontal } from 'lucide-react';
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
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@mantle/web-ui/ui/dropdown-menu';
import { Field, FieldDescription, FieldGroup, FieldLabel } from '@mantle/web-ui/ui/field';
import { Input } from '@mantle/web-ui/ui/input';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { Switch } from '@mantle/web-ui/ui/switch';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import { useToast } from '@mantle/web-ui/ui/toast';
import { hitWorkspaceOf } from '@/lib/workspace-hits';
import { workspaceErrorText } from '@/lib/workspaces';
import {
  BULLETIN_LABELS,
  isBulletinKind,
  type BulletinCard,
  type BulletinLabel,
} from '@/lib/bulletin';
import { useBulletinChange } from './use-bulletin';

type Change = ReturnType<typeof useBulletinChange>;

/** The card as the form keeps it. */
type CardForm = Pick<BulletinCard, 'id' | 'title' | 'label' | 'summary' | 'pinned' | 'draft'>;

const NO_TYPE = 'none';

/** A card's own words: its type, its text, and who sees it. */
function CardFields({
  start,
  isNew,
  change,
  onDone,
  onBack,
}: {
  start: CardForm;
  isNew: boolean;
  change: Change;
  onDone: () => void;
  onBack: () => void;
}) {
  const id = useId();
  const toast = useToast();
  const [form, setForm] = useState(start);
  const set = (patch: Partial<CardForm>) => setForm((f) => ({ ...f, ...patch }));
  const save = () => {
    const { title: _title, summary, ...card } = form;
    change.mutate(
      // The item's own summary is shown here too: only a changed text is the card's.
      { card: summary === start.summary ? card : { ...card, summary } },
      {
        onSuccess: onDone,
        onError: (err) => toast.error(workspaceErrorText(err, 'Could not change the Bulletin.')),
      },
    );
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
    >
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor={`${id}-type`}>Type</FieldLabel>
          <Select
            value={form.label ?? NO_TYPE}
            onValueChange={(v) => set({ label: v === NO_TYPE ? null : (v as BulletinLabel) })}
          >
            <SelectTrigger id={`${id}-type`}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_TYPE}>None</SelectItem>
              {BULLETIN_LABELS.map((l) => (
                <SelectItem key={l} value={l}>
                  {l}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field>
          <FieldLabel htmlFor={`${id}-summary`}>Text on the card</FieldLabel>
          <Textarea
            id={`${id}-summary`}
            rows={4}
            maxLength={400}
            value={form.summary}
            onChange={(e) => set({ summary: e.target.value })}
          />
          <FieldDescription>Leave it empty to show the item’s own summary.</FieldDescription>
        </Field>
        <Field orientation="horizontal">
          <FieldLabel htmlFor={`${id}-pinned`}>Pinned</FieldLabel>
          <Switch
            id={`${id}-pinned`}
            checked={form.pinned}
            onCheckedChange={(pinned) => set({ pinned })}
          />
        </Field>
        <Field orientation="horizontal">
          <FieldLabel htmlFor={`${id}-draft`}>Draft: only Moderators see it</FieldLabel>
          <Switch
            id={`${id}-draft`}
            checked={form.draft}
            onCheckedChange={(draft) => set({ draft })}
          />
        </Field>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onBack}>
            {isNew ? 'Back' : 'Cancel'}
          </Button>
          <Button type="submit" disabled={change.isPending}>
            {isNew ? 'Put on the Bulletin' : 'Save'}
          </Button>
        </div>
      </FieldGroup>
    </form>
  );
}

/** Put an item of the workspace on its Bulletin: find it, then say how. */
export function AddCardDialog({
  workspace,
  shown,
  change,
  onClose,
}: {
  workspace: { id: string; name: string };
  /** The items on the board now. */
  shown: ReadonlySet<string>;
  change: Change;
  onClose: () => void;
}) {
  const [picked, setPicked] = useState<CardForm | null>(null);
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="break-words pr-6">
            {picked ? picked.title : 'Add a card'}
          </DialogTitle>
          <DialogDescription>
            {picked
              ? 'How it looks on the Bulletin. The item itself does not change.'
              : `A card opens a page, note, file or present of ${workspace.name}.`}
          </DialogDescription>
        </DialogHeader>
        {picked ? (
          <CardFields
            start={picked}
            isNew
            change={change}
            onDone={onClose}
            onBack={() => setPicked(null)}
          />
        ) : (
          <ItemSearchList workspace={workspace} shown={shown} onPick={setPicked} />
        )}
      </DialogContent>
    </Dialog>
  );
}

function ItemSearchList({
  workspace,
  shown,
  onPick,
}: {
  workspace: { id: string; name: string };
  shown: ReadonlySet<string>;
  onPick: (card: CardForm) => void;
}) {
  const [text, setText] = useState('');
  const [q, setQ] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setQ(text.trim()), 300);
    return () => clearTimeout(t);
  }, [text]);
  const hits = useQuery({
    queryKey: ['bulletin-items', workspace.id, q],
    queryFn: () =>
      apiFetch<{ results: SearchNodeHit[] }>(
        `/api/search?${new URLSearchParams({ q, ws: workspace.id, limit: '50' }).toString()}`,
      ),
    enabled: q.length > 1,
    placeholderData: keepPreviousData,
  });
  // The search looks in every workspace: only what this one holds can go up.
  const items = (hits.data?.results ?? []).filter(
    (h) => isBulletinKind(h.type) && hitWorkspaceOf(h)?.id === workspace.id,
  );
  return (
    <div className="space-y-3">
      <Input
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`Search ${workspace.name}…`}
        aria-label={`Search ${workspace.name}`}
      />
      <div className="h-72 overflow-y-auto scrollbar-thin">
        {q.length < 2 ? (
          <Say>Type a word from its title or its text.</Say>
        ) : hits.isError ? (
          <Say>{workspaceErrorText(hits.error, 'The search did not work. Try again.')}</Say>
        ) : hits.isPending ? (
          <div className="flex justify-center p-10">
            <Spinner />
          </div>
        ) : items.length === 0 ? (
          <Say>
            Nothing found in {workspace.name} for “{q}”. Try more words of its title.
          </Say>
        ) : (
          <ul>
            {items.map((h) => (
              <li key={h.id}>
                <RowButton
                  className="flex w-full items-baseline gap-3 px-2 py-2"
                  disabled={shown.has(h.id)}
                  onClick={() =>
                    onPick({
                      id: h.id,
                      title: h.title || 'Untitled',
                      label: null,
                      summary: '',
                      pinned: false,
                      draft: false,
                    })
                  }
                >
                  <span className="min-w-0 flex-1 truncate text-start text-sm">
                    {h.title || 'Untitled'}
                  </span>
                  <span className="shrink-0 text-xs capitalize text-muted-foreground">
                    {shown.has(h.id) ? 'On the board' : h.type}
                  </span>
                </RowButton>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const Say = ({ children }: { children: React.ReactNode }) => (
  <p className="p-6 text-center text-sm text-muted-foreground">{children}</p>
);

/** A Moderator's menu on a card. */
export function CardMenu({ card, change }: { card: BulletinCard; change: Change }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const set = (patch: { pinned?: boolean; draft?: boolean; remove?: boolean }) =>
    change.mutate(
      { card: { id: card.id, ...patch } },
      { onError: (err) => toast.error(workspaceErrorText(err, 'Could not change the Bulletin.')) },
    );
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="size-7"
            aria-label={`Change the card ${card.title}`}
          >
            <MoreHorizontal className="size-4" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditing(true)}>Edit card</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => set({ pinned: !card.pinned })}>
            {card.pinned ? 'Unpin' : 'Pin'}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => set({ draft: !card.draft })}>
            {card.draft ? 'Show to everyone' : 'Make it a draft'}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => set({ remove: true })}>
            Take off the Bulletin
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={editing} onOpenChange={setEditing}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="break-words pr-6">{card.title}</DialogTitle>
            <DialogDescription>
              How it looks on the Bulletin. The item itself does not change.
            </DialogDescription>
          </DialogHeader>
          <CardFields
            start={card}
            isNew={false}
            change={change}
            onDone={() => setEditing(false)}
            onBack={() => setEditing(false)}
          />
        </DialogContent>
      </Dialog>
    </>
  );
}
