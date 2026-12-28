'use client';

/**
 * One bubble card (Project Bubble Chat, phases 1 to 3): the face, the words,
 * and what the person can do from it. Every action is one existing route, as
 * this login, for the chat the card came from: the X reads, Close all does that
 * for every card that waits, Reply sends with the chat's own send (or the
 * window's own turn, for an assistant), the thumbs up reacts, and an item opens
 * as a click in the chat would.
 */
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type RefObject,
} from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { ExternalLink, Pin, PinOff, Reply, SendHorizontal, ThumbsUp, X } from 'lucide-react';
import { apiSend } from '@mantle/web-ui/api-fetch';
import { uuid } from '@mantle/web-ui/lib/secure-context-fallbacks';
import { AreaBackdrop } from '@mantle/web-ui/area-backdrop';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { useDockActions, useDockSession } from '@/components/assistant/assistant-dock';
import { CONVERSATIONS_KEY } from '@/components/assistant/use-assistant-unread';
import { useChatFaces } from '@/components/messenger/chat-faces';
import { READ_PATH, readBody } from '@/lib/assistant-unread';
import { cursorMayMove, type BubbleCard } from '@/lib/bubbles/cards';
import { TALK_MS } from '@/lib/bubbles/mouths';
import { NO_WORDS } from '@/lib/bubbles/person-text';
import { isBubblePinned, isBubbleUnread, popBubble, togglePinBubble } from '@/lib/bubbles/store';
import { messengerApi, messengerKeys } from '@/lib/messenger/api';
import { newClientMsgId } from '@/lib/messenger/transcript';
import { TalkingAvatar } from './talking-avatar';

/** A control is seen on hover, on keyboard focus, and always on a touch screen. */
export const REVEAL =
  'opacity-0 transition-opacity group-hover/bubble:opacity-100 group-has-[:focus-visible]/bubble:opacity-100 [@media(hover:none)]:opacity-100';

/** The card's surface: nearly solid with a blur, solid where the person asks.
 *  `isolate` holds CardDecor between the fill and the words. */
export const CARD_SURFACE =
  'relative isolate rounded-2xl border bg-card/90 text-card-foreground shadow-xl backdrop-blur data-[unread]:shadow-[0_6px_28px_-2px_color-mix(in_oklab,var(--primary)_45%,transparent)] [@media(prefers-reduced-transparency:reduce)]:bg-card';

/** The strength of the artwork on a card. The Chat area draws at 0.1 over a
 *  whole panel; on a card this small that cannot be seen. Not higher: at 0.4
 *  the words fail contrast on a third of the themes with waves. */
const DECOR_OPACITY = 0.25;

/** The small lines of a card. Not `text-muted-foreground`: it is measured
 *  against the plain card, and falls too low over the artwork. */
export const CARD_NOTE = 'text-xs text-card-foreground/80';

/** What makes the card stand out: the background chosen for Chat (Settings >
 *  Appearance; nothing when it is off), and the shiny border while the line is
 *  unread. A read card has the plain border of CARD_SURFACE. */
export function CardDecor({ unread }: { unread: boolean }) {
  return (
    <>
      <AreaBackdrop area="chat" opacity={DECOR_OPACITY} className="-z-10 rounded-2xl" />
      {unread ? (
        <span aria-hidden data-testid="bubble-shine" className="mantle-bubble-shine" />
      ) : null}
    </>
  );
}

/** The longest quick reply. A longer answer belongs in the chat. */
export const REPLY_MAX = 2000;

/** The X: the cards are seen. Shared by the X, Close all, the thumbs up and a
 *  reply. */
function useBubbleClose() {
  const queryClient = useQueryClient();

  const moveCursors = async (reads: readonly { card: BubbleCard; to: number }[]) => {
    // By the list as it is now, not as this tab last heard it.
    const rows = await queryClient.fetchQuery({
      queryKey: messengerKeys.list,
      queryFn: messengerApi.list,
      staleTime: 0,
    });
    const due = reads.filter(({ card }) => cursorMayMove(rows.find((r) => r.id === card.chat)));
    if (due.length === 0) return;
    // One chat's failed read does not hold back the others.
    await Promise.allSettled(
      due.map(({ card, to }) =>
        card.agentSlug
          ? // A thread has no seq: its order is the reply's time in ms. The row's
            // own time has more digits than that, so step past it.
            apiSend(READ_PATH, 'POST', readBody(card.agentSlug, new Date(to + 1).toISOString()))
          : messengerApi.read(card.chat, to),
      ),
    );
    void queryClient.invalidateQueries({ queryKey: messengerKeys.list });
    void queryClient.invalidateQueries({ queryKey: messengerKeys.unread });
    void queryClient.invalidateQueries({ queryKey: CONVERSATIONS_KEY });
  };

  /** Close the cards: they are seen. The last card of a chat moves its cursor. */
  return (cards: readonly BubbleCard[]) => {
    const reads = cards.flatMap((card) => {
      const to = popBubble(card);
      return to === null ? [] : [{ card, to }];
    });
    // The next card takes the place of this one, and a keyboard stays with it.
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>('[data-testid="bubble-pop"]')?.focus(),
    );
    // A failed read leaves it unread, and the popped key keeps the card from
    // coming back. A pinned card's close reads nothing (popBubble).
    if (reads.length > 0) void moveCursors(reads).catch(() => {});
  };
}

/** True for the first few seconds of a card on screen: its face talks. */
function useFresh(ms: number): boolean {
  const [fresh, setFresh] = useState(true);
  useEffect(() => {
    const t = window.setTimeout(() => setFresh(false), ms);
    return () => window.clearTimeout(t);
  }, [ms]);
  return fresh;
}

export function Bubble({
  card,
  more,
  waiting,
  dragged,
  draft,
  setDraft,
}: {
  card: BubbleCard;
  more: number;
  /** The cards Close all closes: every one that is not pinned. */
  waiting: readonly BubbleCard[];
  dragged: RefObject<boolean>;
  /** The reply field's words, or null while it is closed. The stack holds
   *  them, so the card keeps the front and the words outlive a remount. */
  draft: string | null;
  setDraft: (text: string | null) => void;
}) {
  const replying = draft !== null;
  const router = useRouter();
  const { openAssistant, openChat } = useDockActions();
  const faceOf = useChatFaces();
  const pinned = isBubblePinned(card.key);
  const unread = isBubbleUnread(card.key);
  const closeCards = useBubbleClose();
  const close = () => closeCards([card]);
  const fresh = useFresh(TALK_MS);
  const person = !card.agentSlug;

  const open = (e: ReactMouseEvent) => {
    // A keyboard click (detail 0) has no press of its own to be a drag.
    if (dragged.current && e.detail > 0) return;
    if (card.agentSlug) openAssistant(card.agentSlug);
    // The Chats window opens on that chat (plan R4), beside the screen.
    else openChat(card.chat);
  };

  const pop = (e: ReactMouseEvent) => {
    // The second click of a double click would close the card that came next,
    // unseen.
    if (e.detail > 1) return;
    close();
  };

  const [thanking, setThanking] = useState(false);
  const thumbsUp = (e: ReactMouseEvent) => {
    // The second click of a double click would thank the card that came
    // next, unseen.
    if (thanking || e.detail > 1) return;
    setThanking(true);
    // The route toggles: if a thumbs up was already there, it just went, so
    // put it back. The card closes with the thumbs up given.
    const give = () => messengerApi.react(card.chat, card.order, '👍') as Promise<{ on?: boolean }>;
    give()
      .then((r) => (r?.on === false ? give() : r))
      // A pinned card stays, as after a reply: the person pinned it to keep it.
      .then(() => (isBubblePinned(card.key) ? setThanking(false) : close()))
      // The card stays, and the person can try again or open the chat.
      .catch(() => setThanking(false));
  };

  return (
    <div
      data-testid="bubble-card"
      role="group"
      aria-label={`Message from ${card.title}`}
      data-unread={unread ? 'true' : undefined}
      className={CARD_SURFACE}
    >
      <CardDecor unread={unread} />
      <RowButton
        onClick={open}
        data-testid="bubble-open"
        className="block w-full rounded-2xl p-3"
        title="Open the chat"
      >
        {/* Past the avatar on its left, and clear of the controls on its right. */}
        <span className="block truncate pl-5 pr-20 text-sm font-medium">{card.title}</span>
        {card.note ? <span className={cn('block', CARD_NOTE)}>{card.note}</span> : null}
        <span className="line-clamp-7 whitespace-pre-line text-sm [overflow-wrap:anywhere]">
          {card.text || NO_WORDS}
        </span>
        {card.facts ? (
          <span data-testid="bubble-facts" className={cn('mt-1 block', CARD_NOTE)}>
            {card.facts}
          </span>
        ) : null}
        {card.cut ? <span className={cn('mt-1 block', CARD_NOTE)}>Open to read more</span> : null}
      </RowButton>
      {card.links?.length ? (
        <div className="-mt-1 flex flex-wrap gap-1.5 px-3 pb-3">
          {card.links.map((l) => (
            <Button
              key={l.href}
              variant="secondary"
              size="2xs"
              data-bubble-control
              data-testid="bubble-item"
              title={`Open ${l.label}`}
              onClick={() => router.push(l.href)}
              className="max-w-full"
            >
              <ExternalLink aria-hidden />
              <span className="truncate">{l.label}</span>
            </Button>
          ))}
        </div>
      ) : null}
      {draft !== null ? (
        <BubbleReply card={card} text={draft} setText={setDraft} close={close} />
      ) : null}
      {more > 0 ? (
        <div className="-mt-2 flex min-h-6 items-center justify-between pb-2 pl-3 pr-1.5">
          <span className={CARD_NOTE}>{more} more</span>
          {/* Not while a reply is open: its words would go with the card. */}
          {waiting.length > 1 && !replying ? (
            <Button
              variant="ghost"
              size="2xs"
              onClick={() => closeCards(waiting)}
              data-bubble-control
              data-testid="bubble-close-all"
              aria-label={`Close all ${waiting.length} messages`}
              title={`Close all ${waiting.length} messages`}
            >
              Close all
            </Button>
          ) : null}
        </div>
      ) : null}
      <TalkingAvatar
        talking={fresh}
        name={card.author.name}
        kind={card.author.kind === 'agent' ? 'agent' : 'person'}
        face={faceOf({
          kind: card.author.kind,
          id: card.author.id,
          slug: card.agentSlug,
          avatar: card.author.avatar,
          photoVersion: card.author.photoVersion,
        })}
        size="md"
        className="absolute -left-3 -top-3 rounded-full ring-2 ring-card"
      />
      <div className="absolute right-1.5 top-1.5 flex">
        {person && !card.box ? (
          <Button
            variant="ghost"
            size="icon-2xs"
            onClick={thumbsUp}
            disabled={thanking}
            data-bubble-control
            data-testid="bubble-thumbs"
            aria-label={`Thumbs up to ${card.title}, and close`}
            title="Thumbs up, and close"
            className={REVEAL}
          >
            <ThumbsUp aria-hidden />
          </Button>
        ) : null}
        <Button
          variant="ghost"
          size="icon-2xs"
          onClick={() => setDraft(replying ? null : '')}
          data-bubble-control
          data-testid="bubble-reply"
          aria-expanded={replying}
          aria-label={`Reply to ${card.title}`}
          title="Reply"
          className={cn(!replying && REVEAL)}
        >
          <Reply aria-hidden />
        </Button>
        <Button
          variant="ghost"
          size="icon-2xs"
          onClick={() => togglePinBubble(card.key)}
          data-bubble-control
          data-testid="bubble-pin"
          aria-pressed={pinned}
          aria-label={`Pin the message from ${card.title}`}
          title={pinned ? 'Unpin' : 'Pin'}
          className={cn(!pinned && REVEAL)}
        >
          {pinned ? <PinOff aria-hidden /> : <Pin aria-hidden />}
        </Button>
        <Button
          variant="ghost"
          size="icon-2xs"
          onClick={pop}
          data-bubble-control
          data-testid="bubble-pop"
          aria-label={`Close the message from ${card.title}`}
          title="Close"
          className={REVEAL}
        >
          <X aria-hidden />
        </Button>
      </div>
    </div>
  );
}

/**
 * The quick reply: one line, Enter sends, Esc closes. A person's chat takes it
 * by the chat's own send route; the brain then moves this login's read cursor
 * to the new line, so the chat's cards go at the next list read. An assistant
 * takes it as a turn of the window's own (the dock's runTurn): the live card
 * shows it while it runs. The card answered closes, as it is seen.
 */
function BubbleReply({
  card,
  text,
  setText,
  close,
}: {
  card: BubbleCard;
  /** The words, held by the stack. */
  text: string;
  /** New words; null closes the field. */
  setText: (text: string | null) => void;
  close: () => void;
}) {
  const onDone = () => setText(null);
  const queryClient = useQueryClient();
  const { runTurn } = useDockActions();
  const { busy } = useDockSession();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const waits = !!card.agentSlug && busy;

  useEffect(() => inputRef.current?.focus(), []);

  const send = async () => {
    const body = text.trim();
    if (!body || sending || waits) return;
    setSending(true);
    setError(null);
    try {
      if (card.agentSlug) {
        await runTurn({
          agentSlug: card.agentSlug,
          agentName: card.title,
          idempotencyKey: uuid(),
          displayText: body,
          body: JSON.stringify({ text: body, agentSlug: card.agentSlug }),
          isJson: true,
        });
      } else {
        await messengerApi.send(card.chat, { body, clientMsgId: newClientMsgId() });
        void queryClient.invalidateQueries({ queryKey: messengerKeys.list });
        void queryClient.invalidateQueries({ queryKey: messengerKeys.unread });
      }
      onDone();
      // A pinned card stays: the person pinned it to keep it.
      if (!isBubblePinned(card.key)) close();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Not sent');
      setSending(false);
    }
  };

  return (
    <form
      data-bubble-control
      data-testid="bubble-reply-form"
      className="px-3 pb-3"
      onSubmit={(e) => {
        e.preventDefault();
        void send();
      }}
    >
      <div className="flex items-center gap-1">
        <Input
          ref={inputRef}
          size="xs"
          data-testid="bubble-reply-input"
          aria-label={`Reply to ${card.title}`}
          value={text}
          maxLength={REPLY_MAX}
          disabled={sending}
          placeholder={waits ? 'Wait for the current reply' : `Reply to ${card.title}`}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              onDone();
            }
          }}
          className="min-w-0 flex-1 select-text rounded-lg bg-background/60 [@media(prefers-reduced-transparency:reduce)]:bg-background"
        />
        <Button
          type="submit"
          variant="ghost"
          size="icon-xs"
          disabled={!text.trim() || sending || waits}
          data-testid="bubble-reply-send"
          aria-label="Send"
          title="Send"
        >
          <SendHorizontal aria-hidden />
        </Button>
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-xs text-destructive-ink">
          Not sent: {error}
        </p>
      ) : null}
    </form>
  );
}
