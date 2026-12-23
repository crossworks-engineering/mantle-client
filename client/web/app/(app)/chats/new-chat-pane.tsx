'use client';

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  AtSign,
  Bot,
  Check,
  ChevronDown,
  ListFilter,
  SquarePen,
  User,
  Users,
  X,
} from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { Checkbox } from '@mantle/web-ui/ui/checkbox';
import { Field, FieldError, FieldLabel } from '@mantle/web-ui/ui/field';
import { Input } from '@mantle/web-ui/ui/input';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@mantle/web-ui/ui/dropdown-menu';
import { useToast } from '@mantle/web-ui/ui/toast';
import { cn } from '@mantle/web-ui/lib/utils';
import { ItemHeader } from '@/components/layout/item-header';
import { AppLookPicker } from '@/components/app-nav/app-look-picker';
import { ChatAvatar } from '@/components/messenger/chat-avatar';
import { GroupInfoField } from '@/components/messenger/group-info-field';
import { messengerApi, messengerKeys } from '@/lib/messenger/api';
import type { MessengerDirectoryEntry, MessengerMention } from '@/lib/messenger/dto';
import type { ChatFace, FaceOf, GroupLook } from '@/lib/messenger/faces';
import { addressPicks, type AddressPick } from '@/lib/messenger/fleet';
import { rowAddress } from '@/lib/messenger/format';
import { boxOf, isRemote } from '@/lib/messenger/remote';
import { infoCounter, infoToSend } from '@/lib/messenger/group-info';
import { newClientMsgId } from '@/lib/messenger/transcript';
import { draftStorageKey } from '@/app/(app)/assistant/assistant-thread-state';
import { ChatComposer } from './chat-composer';
import { ColumnSearch } from './column-search';

/** The search asks the brain this long after the last key. */
const SEARCH_DEBOUNCE_MS = 250;

type Filter = 'all' | 'people' | 'agents' | 'groups';

const FILTERS: { id: Filter; label: string; Icon: typeof User }[] = [
  { id: 'all', label: 'All', Icon: ListFilter },
  { id: 'people', label: 'People', Icon: User },
  { id: 'agents', label: 'Agents', Icon: Bot },
  { id: 'groups', label: 'Groups', Icon: Users },
];

/**
 * New message, in the chat pane where the transcript goes (no dialog): a
 * search with the filter beside it (a menu: All, People, Agents, Groups;
 * the pick shows on its button), the pick list, and the composer under it,
 * so the first message is written and sent in one go.
 *
 * - A person: picked as the recipient ("To"); Send makes our direct chat (the
 *   brain answers the existing one) and the room sends the line through its
 *   outbox. Open chat goes there without a message. A person on another
 *   box of the company (the Switchboard) is picked the same way, with that
 *   box's name under theirs.
 * - An agent: its thread opens at once. It is the assistant's own thread, not
 *   a messenger chat: a line typed here becomes that composer's draft (its
 *   own session draft, when it has none), sent from there.
 * - Groups: New group, its icon and colour (the folders' look popup), a
 *   name, its info (what it is for and its rules, 2000 characters) and its
 *   members; Send creates it with the line, Create group without one. I am
 *   its first admin; a group of one ("message yourself") is allowed.
 */
export function NewChatPane({
  directory,
  directoryError,
  faceOf,
  me,
  onOpen,
  onCreated,
  onCancel,
  windowBack,
}: {
  /** null while it loads. */
  directory: MessengerDirectoryEntry[] | null;
  directoryError: boolean;
  faceOf: (who: FaceOf) => ChatFace;
  me: string | null;
  /** Opens an address without creating anything (an agent's thread). */
  onOpen: (address: string) => void;
  /** The chat exists; its room sends `first` (not called once the form
   *  has closed). */
  onCreated: (
    conversationId: string,
    first: { body: string; mentions: MessengerMention[]; clientMsgId: string } | null,
  ) => void;
  onCancel: () => void;
  /** In the Chats window: its back button (with the other chats' count)
   *  first in the header, and no Focus slot (it hides the screen's folders). */
  windowBack?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const uid = useId();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const [to, setTo] = useState<MessengerDirectoryEntry | null>(null);
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [members, setMembers] = useState<Set<string>>(new Set());
  const [look, setLook] = useState<GroupLook>({ icon: null, color: null });
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const draft = useRef('');
  // Closed (Cancel, a row opened) while a create was in flight: the chat
  // still exists, but nothing opens and no line goes out.
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const q = query.trim().toLowerCase();
  // The name or who the person is ("developer"), as the brain's search.
  const matches = (e: MessengerDirectoryEntry) =>
    !q || e.name.toLowerCase().includes(q) || !!e.description?.toLowerCase().includes(q);
  const people = useMemo(
    () =>
      (directory ?? [])
        .filter((e) => e.kind === 'login' && e.id !== me)
        .sort((a, b) => Number(b.online) - Number(a.online) || a.name.localeCompare(b.name)),
    [directory, me],
  );
  const agents = useMemo(
    () =>
      (directory ?? [])
        .filter((e) => e.kind === 'agent')
        .sort((a, b) => a.name.localeCompare(b.name)),
    [directory],
  );
  // The people of the company's other boxes. The directory lists the first of
  // them; a search asks the brain, which also knows an email typed in full.
  const listed = useMemo(() => (directory ?? []).filter((e) => isRemote(e.kind)), [directory]);
  const [asked, setAsked] = useState('');
  useEffect(() => {
    const t = setTimeout(() => setAsked(q), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [q]);
  const found = useQuery({
    queryKey: [...messengerKeys.directory, asked],
    queryFn: () => messengerApi.directory(asked),
    enabled: listed.length > 0 && asked !== '',
    staleTime: 60_000,
  });
  const shownRemote =
    q === ''
      ? listed
      : asked === q && found.data
        ? found.data.filter((e) => isRemote(e.kind))
        : listed.filter((e) => matches(e) || !!boxOf(e)?.toLowerCase().includes(q));
  // Fleet chat: the box's handles and IT desks. A pick opens the group (a
  // member) or my own "To @qa" thread, where every line goes to the address.
  const addresses = useMemo(() => addressPicks(directory ?? []), [directory]);
  const shownAddresses = addresses.filter(
    (a) => !q || a.name.includes(q) || a.title.toLowerCase().includes(q),
  );
  const openAddress = async (a: AddressPick) => {
    if (busy) return;
    setBusy(true);
    try {
      const out = await messengerApi.to(a.to.handle, a.to.site);
      void queryClient.invalidateQueries({ queryKey: messengerKeys.list });
      if (alive.current) onCreated(out.conversationId, null);
    } catch (err) {
      setBusy(false);
      toast.error(err instanceof Error ? err.message : 'Could not open that address');
    }
  };
  const shownPeople = people.filter(matches);
  const shownAgents = agents.filter(matches);
  const grouping = filter === 'groups';
  const current = FILTERS.find((f) => f.id === filter) ?? FILTERS[0]!;

  const face = (e: MessengerDirectoryEntry) =>
    faceOf({
      kind: e.kind === 'agent' ? 'agent' : 'login',
      id: e.id,
      avatar: e.avatar,
      photoVersion: e.photoVersion,
      slug: e.slug,
    });

  /** Make the chat, then hand the line to its room. false keeps the text. */
  const create = async (line: { body: string; mentions: MessengerMention[] } | null) => {
    if (busy) return false;
    let request: Parameters<typeof messengerApi.create>[0];
    if (grouping) {
      const name = title.trim();
      if (!name) {
        setTitleError('Give the group a name.');
        document.getElementById(`${uid}-group-title`)?.focus();
        return false;
      }
      const text = infoToSend(info);
      request = {
        kind: 'group',
        participants: [...members],
        title: name,
        ...(look.icon ? { icon: look.icon } : {}),
        ...(look.color ? { color: look.color } : {}),
        ...(text ? { info: text } : {}),
      };
    } else {
      if (!to) return false;
      request = { kind: 'direct', participants: [to.id] };
    }
    setBusy(true);
    try {
      const out = await messengerApi.create(request);
      void queryClient.invalidateQueries({ queryKey: messengerKeys.list });
      if (!alive.current) return false;
      onCreated(out.conversation.id, line ? { ...line, clientMsgId: newClientMsgId() } : null);
      // Still busy: the form is leaving for the chat, and a second send
      // while the address moves must not start another create.
      return true;
    } catch (err) {
      setBusy(false);
      toast.error(
        err instanceof Error
          ? err.message
          : grouping
            ? 'Could not create the group'
            : 'Could not start the chat',
      );
      return false;
    }
  };

  const pickRow = (e: MessengerDirectoryEntry) => {
    if (e.kind === 'agent') {
      const text = draft.current.trim();
      if (text && e.slug) {
        try {
          const key = draftStorageKey(e.slug);
          if (!sessionStorage.getItem(key)) sessionStorage.setItem(key, text);
        } catch {
          /* no storage: the line stays unsent, as typing it there would */
        }
      }
      onOpen(rowAddress({ kind: 'agent', id: e.id }));
      return;
    }
    setTo((cur) => (cur?.id === e.id ? null : e));
    requestAnimationFrame(() => document.getElementById(`${uid}-chat-text`)?.focus());
  };

  const entryRow = (e: MessengerDirectoryEntry) => {
    const chosen = to?.id === e.id;
    return (
      <li key={`${e.kind}:${e.id}`}>
        <RowButton
          onClick={() => pickRow(e)}
          aria-pressed={e.kind === 'agent' ? undefined : chosen}
          className={cn(
            'flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors',
            chosen ? 'bg-accent text-accent-foreground' : 'hover:bg-foreground/[0.06]',
          )}
        >
          <ChatAvatar
            name={e.name}
            kind={e.kind === 'agent' ? 'agent' : 'person'}
            face={face(e)}
            online={e.kind === 'login' && e.online}
            size="sm"
          />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{e.name}</span>
            {(boxOf(e) ?? e.description) ? (
              <span className="block truncate text-xs text-muted-foreground">
                {boxOf(e) ?? e.description}
              </span>
            ) : null}
          </span>
          {chosen ? (
            <Check className="size-4 shrink-0" aria-hidden />
          ) : e.kind === 'login' && e.online ? (
            <span className="text-xs text-success-ink">Online</span>
          ) : e.kind === 'agent' ? (
            <span className="text-xs text-muted-foreground">Assistant</span>
          ) : null}
        </RowButton>
      </li>
    );
  };

  const addressRow = (a: AddressPick) => (
    <li key={`${a.kind}:${a.id}`}>
      <RowButton
        onClick={() => void openAddress(a)}
        disabled={busy}
        className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left transition-colors hover:bg-foreground/[0.06]"
        data-testid="address-row"
      >
        <span
          className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
          aria-hidden
        >
          <AtSign className="size-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium">@{a.name}</span>
          <span className="block truncate text-xs text-muted-foreground">{a.title}</span>
        </span>
        <span className="text-xs text-muted-foreground">
          {a.kind === 'desk' ? 'IT desk' : 'Handle'}
        </span>
      </RowButton>
    </li>
  );

  const section = (label: string, entries: MessengerDirectoryEntry[]) =>
    entries.length > 0 ? (
      <section aria-label={label} className="space-y-1">
        {filter === 'all' ? (
          <h3 className="px-2 pt-2 text-xs font-medium text-muted-foreground">{label}</h3>
        ) : null}
        <ul className="space-y-px">{entries.map(entryRow)}</ul>
      </section>
    ) : null;

  const pickList =
    directory === null ? (
      directoryError ? (
        <p className="p-6 text-center text-sm text-muted-foreground">
          Could not load who you can chat with.
        </p>
      ) : (
        <div className="flex justify-center p-6">
          <Spinner />
        </div>
      )
    ) : (
      <>
        {filter === 'all' && !q ? (
          <RowButton
            onClick={() => setFilter('groups')}
            className="flex w-full items-center gap-3 rounded-md px-2 py-2 text-left hover:bg-foreground/[0.06]"
          >
            <ChatAvatar name="New group" kind="group" size="sm" />
            <span className="text-sm font-medium">New group</span>
          </RowButton>
        ) : null}
        {filter !== 'people' ? section('Agents', shownAgents) : null}
        {filter !== 'agents' ? section('People', shownPeople) : null}
        {filter !== 'agents' ? section('People on other boxes', shownRemote) : null}
        {filter === 'all' && shownAddresses.length > 0 ? (
          <section aria-label="Handles and IT desks" className="space-y-1">
            <h3 className="px-2 pt-2 text-xs font-medium text-muted-foreground">
              Handles and IT desks
            </h3>
            <ul className="space-y-px">{shownAddresses.map(addressRow)}</ul>
          </section>
        ) : null}
        {(filter === 'agents'
          ? shownAgents
          : filter === 'people'
            ? [...shownPeople, ...shownRemote]
            : [...shownAgents, ...shownPeople, ...shownRemote, ...shownAddresses]
        ).length === 0 ? (
          <p className="px-2 py-6 text-center text-sm text-muted-foreground">
            {q
              ? 'Nobody matches'
              : filter === 'agents'
                ? 'No assistants to chat with.'
                : 'Nobody to chat with yet.'}
          </p>
        ) : null}
      </>
    );

  const groupForm = (
    <div className="space-y-4 px-2 py-2">
      <Field data-invalid={!!titleError || undefined}>
        <FieldLabel htmlFor={`${uid}-group-title`}>Group name</FieldLabel>
        <div className="flex items-center gap-2">
          {/* The icon and colour, picked as a new folder's (the tree's own
              look popup). */}
          <AppLookPicker
            icon={look.icon}
            color={look.color}
            kind="group"
            label={title.trim() || 'New group'}
            onChange={(l) =>
              setLook((cur) => ({
                icon: l.icon !== undefined ? l.icon || null : cur.icon,
                color: l.color !== undefined ? (l.color ?? null) : cur.color,
              }))
            }
            trigger={
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="rounded-full p-0"
                aria-label="Choose the group's icon and colour"
                title="Choose the group's icon and colour"
              >
                <ChatAvatar name={title || 'New group'} kind="group" look={look} />
              </Button>
            }
          />
          <Input
            id={`${uid}-group-title`}
            value={title}
            maxLength={200}
            onChange={(e) => {
              setTitle(e.target.value);
              setTitleError(null);
            }}
            aria-invalid={!!titleError || undefined}
            aria-describedby={titleError ? `${uid}-group-title-error` : undefined}
            placeholder="Design crew"
          />
        </div>
        <FieldError id={`${uid}-group-title-error`}>{titleError}</FieldError>
      </Field>
      {/* What the group is for and its rules: everyone in it reads it in
          Details, an agent in it reads it too. */}
      <GroupInfoField id={`${uid}-group-info`} value={info} onChange={setInfo} />
      <section aria-labelledby={`${uid}-group-members`} className="space-y-1">
        <h3 id={`${uid}-group-members`} className="text-sm font-medium">
          Members
          <span className="ml-2 font-normal text-muted-foreground">
            {members.size === 0 ? 'Just you for now' : `${members.size} and you`}
          </span>
        </h3>
        {directory === null ? (
          <div className="flex justify-center p-6">
            <Spinner />
          </div>
        ) : shownPeople.length === 0 ? (
          <p className="py-4 text-sm text-muted-foreground">
            {q ? 'Nobody matches' : 'Nobody else to add yet.'}
          </p>
        ) : (
          <ul className="space-y-px">
            {shownPeople.map((p) => (
              <li key={p.id}>
                <label className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-foreground/[0.06]">
                  <Checkbox
                    checked={members.has(p.id)}
                    onCheckedChange={(on) =>
                      setMembers((cur) => {
                        const next = new Set(cur);
                        if (on) next.add(p.id);
                        else next.delete(p.id);
                        return next;
                      })
                    }
                  />
                  <ChatAvatar name={p.name} face={face(p)} online={p.online} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{p.name}</span>
                    {p.description ? (
                      <span className="block truncate text-xs text-muted-foreground">
                        {p.description}
                      </span>
                    ) : null}
                  </span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );

  // A group waits while its info is past the cap (the counter says so).
  const infoOver = grouping && infoCounter(info).over;
  const ready = grouping ? !!title.trim() && !infoOver : !!to;

  return (
    <div className="flex h-full min-h-0 flex-col" data-testid="new-chat">
      <ItemHeader
        sticky
        section={windowBack ? undefined : 'Chats'}
        focus={!windowBack}
        lead={windowBack}
        visual={<SquarePen className="size-4" aria-hidden />}
        title="New message"
        tools={[{ key: 'cancel', label: 'Cancel', icon: <X />, onSelect: onCancel }]}
      />
      <div className="flex items-center gap-1.5 border-b border-border px-6 py-3">
        <ColumnSearch
          value={query}
          onChange={setQuery}
          placeholder={grouping ? 'Search people to add…' : 'Search people and agents…'}
          label={grouping ? 'Search people to add' : 'Search people and agents'}
          autoFocus
        />
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="outline"
              size="sm"
              aria-label={`Show: ${current.label}`}
              title="Who to show"
            >
              <current.Icon className="size-4" aria-hidden />
              <span>{current.label}</span>
              <ChevronDown className="opacity-60" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuLabel>Show</DropdownMenuLabel>
            <DropdownMenuRadioGroup value={filter} onValueChange={(v) => setFilter(v as Filter)}>
              {FILTERS.map((f) => (
                <DropdownMenuRadioItem key={f.id} value={f.id} className="gap-2">
                  <f.Icon className="size-4 text-muted-foreground" aria-hidden />
                  {f.label}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin px-4 py-2">
        {grouping ? groupForm : pickList}
      </div>
      <div className="space-y-2 px-6 pb-4 pt-2">
        <div className="flex min-h-8 items-center gap-2 text-sm">
          {grouping ? (
            <>
              <span className="text-muted-foreground">To</span>
              <span className="inline-flex min-w-0 items-center gap-1.5 font-medium">
                <ChatAvatar name={title || 'New group'} kind="group" look={look} size="xs" />
                <span className="truncate">{title.trim() || 'The new group'}</span>
              </span>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                disabled={busy || infoOver}
                onClick={() => void create(null)}
              >
                Create group
              </Button>
            </>
          ) : to ? (
            <>
              <span className="text-muted-foreground">To</span>
              <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full border border-border py-0.5 pl-0.5 pr-1 font-medium">
                <ChatAvatar name={to.name} face={face(to)} size="xs" />
                <span className="truncate">{to.name}</span>
                {boxOf(to) ? (
                  <span className="truncate font-normal text-muted-foreground">{boxOf(to)}</span>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon-2xs"
                  aria-label={`Remove ${to.name}`}
                  onClick={() => setTo(null)}
                >
                  <X aria-hidden />
                </Button>
              </span>
              <Button
                variant="outline"
                size="sm"
                className="ml-auto"
                disabled={busy}
                onClick={() => void create(null)}
              >
                Open chat
              </Button>
            </>
          ) : (
            <span className="text-muted-foreground">Pick who to message.</span>
          )}
        </div>
        <ChatComposer
          id={`${uid}-chat-text`}
          canSend={ready && !busy}
          placeholder={
            grouping
              ? 'The group’s first message…'
              : to
                ? `Message ${to.name}…`
                : 'Type the first message…'
          }
          onSend={(body, mentions) => create({ body, mentions })}
          onTextChange={(t) => {
            draft.current = t;
          }}
        />
      </div>
    </div>
  );
}
