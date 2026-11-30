/**
 * One login's call, free of React (calls plan page 886126b4 sections 5 and
 * 10): the state machine idle -> ringing -> joining -> live -> ending, and
 * the session that drives it against the brain's routes and a LiveKit room
 * behind a small port (room.ts). The app mounts one session per tab
 * (components/calls/call-store.tsx); the dock, the ring card and the chat
 * header read it through `subscribe`/`snapshot`. Pinned by session.test.ts.
 *
 * A login is in one call at a time across its tabs and devices (the brain
 * swaps the device on a second join), so this holds at most one room. The
 * brain is the truth for who is in a call: this shows the room as LiveKit
 * reports it and leaves by courtesy (POST call/leave); the webhook and the
 * reconciler close what a dropped tab could not.
 */
import type { MessengerCallJoinResponse } from '@/lib/messenger/dto';
import { connectOptionsFor } from './ice';
import { dropOfConnectError, type RoomFactory, type RoomPerson, type RoomPort } from './room';

export type CallPhase = 'idle' | 'ringing' | 'joining' | 'live' | 'ending';

/** How long an incoming call rings before it stops by itself (plan section 5). */
export const RING_MS = 45_000;
/** A fresh token is fetched this long before the current one runs out. */
export const TOKEN_REFRESH_AHEAD_MS = 5 * 60_000;
/** Never sooner than this after a join (a clock skew guard). */
export const TOKEN_REFRESH_MIN_MS = 30_000;
/** The ended call ids remembered (a start line handled late never rings). */
const ENDED_KEEP = 100;

/** The call ids this login started that are remembered as its own. */
const MINE_KEEP = 50;

/** What one tab of a login tells its other tabs (tabs.ts carries it):
 *  the ring for a call stopped here (answered, declined); a call this
 *  login started or joined here (so no tab rings for it); a start in
 *  flight for a chat here (its line may land before the call is named). */
export type CallPeerEvent =
  | { kind: 'ring_stop'; callId: string }
  | { kind: 'mine'; callId: string }
  | { kind: 'pending'; conversationId: string; on: boolean };

export type CallRing = {
  conversationId: string;
  callId: string;
  /** The "call started" line's seq: rings once per line. */
  seq: number;
  /** Who started it, as the line names them. */
  callerName: string;
  /** The chat's title, for a group ("Ann in Design"); null for a direct chat. */
  groupTitle: string | null;
  since: number;
};

export type CallState = {
  phase: CallPhase;
  /** The chat whose call this is (while joining, live or ending). */
  conversationId: string | null;
  callId: string | null;
  /** The chat's title, for the dock. */
  title: string;
  ring: CallRing | null;
  /** Everyone in the room, me first. */
  people: RoomPerson[];
  muted: boolean;
  /** The microphone could not be published: in the call, listening only. */
  micBlocked: boolean;
  /** Playback is held by the browser's autoplay rule until a tap. */
  audioBlocked: boolean;
  /** When this tab joined (ms since the epoch), for the duration. */
  liveSince: number | null;
  /** Why the last call ended or did not start; cleared by the next join. */
  notice: string | null;
  /** A line to say at once, whatever the phase (a refused end, a brain not
   *  reached); cleared once said. */
  trouble: { text: string; level: 'info' | 'error' } | null;
  /** My rights in this chat's call: end it (a group's admin, either person
   *  of a direct chat) and, in a group only, drop people from it. */
  admin: boolean;
  /** A group chat's call (Remove exists); a direct chat's otherwise. */
  group: boolean;
};

export const IDLE: CallState = {
  phase: 'idle',
  conversationId: null,
  callId: null,
  title: '',
  ring: null,
  people: [],
  muted: false,
  micBlocked: false,
  audioBlocked: false,
  liveSince: null,
  notice: null,
  trouble: null,
  admin: false,
  group: false,
};

export type CallAction =
  | { type: 'incoming'; ring: CallRing }
  | { type: 'ring_stop'; reason: 'declined' | 'timeout' | 'ended' | 'answered' }
  | { type: 'join'; conversationId: string; title: string; admin: boolean; group: boolean }
  | { type: 'joined'; callId: string | null; at: number }
  | { type: 'join_failed'; notice: string }
  | { type: 'leave'; notice: string | null }
  | { type: 'left' }
  | { type: 'people'; people: RoomPerson[] }
  | { type: 'muted'; muted: boolean }
  | { type: 'mic_blocked' }
  | { type: 'audio_blocked'; blocked: boolean }
  | { type: 'admin'; admin: boolean; group: boolean }
  /** Something to say while idle (a ring that found its call ended). */
  | { type: 'notice'; notice: string }
  | { type: 'trouble'; trouble: CallState['trouble'] }
  | { type: 'clear_notice' };

/** Joining or in the room: the phases a room event may change. */
const inRoom = (s: CallState) => s.phase === 'joining' || s.phase === 'live';

/**
 * The machine. Every arrow a user or the brain can cause is here; an action
 * that does not fit the phase changes nothing (a late event, a double tap,
 * a room event after the tab left).
 */
export function reduce(s: CallState, a: CallAction): CallState {
  switch (a.type) {
    case 'incoming':
      // One ring at a time, and never while in a call (the badge shows it).
      return s.phase === 'idle' ? { ...s, phase: 'ringing', ring: a.ring, notice: null } : s;
    case 'ring_stop':
      return s.phase === 'ringing' ? { ...s, phase: 'idle', ring: null } : s;
    case 'join':
      if (s.phase !== 'idle' && s.phase !== 'ringing') return s;
      return {
        ...IDLE,
        phase: 'joining',
        conversationId: a.conversationId,
        title: a.title,
        admin: a.admin,
        group: a.group,
      };
    case 'joined':
      return s.phase === 'joining'
        ? { ...s, phase: 'live', callId: a.callId, liveSince: a.at, notice: null }
        : s;
    case 'join_failed':
      return s.phase === 'joining' ? { ...IDLE, notice: a.notice } : s;
    case 'leave':
      return s.phase === 'joining' || s.phase === 'live'
        ? { ...s, phase: 'ending', notice: a.notice }
        : s;
    case 'left':
      return s.phase === 'ending' ? { ...IDLE, notice: s.notice } : s;
    case 'people':
      return inRoom(s) ? { ...s, people: a.people } : s;
    case 'muted':
      return inRoom(s) ? { ...s, muted: a.muted } : s;
    case 'mic_blocked':
      return inRoom(s) ? { ...s, micBlocked: true, muted: true } : s;
    case 'audio_blocked':
      return inRoom(s) ? { ...s, audioBlocked: a.blocked } : s;
    case 'admin':
      return inRoom(s) && (s.admin !== a.admin || s.group !== a.group)
        ? { ...s, admin: a.admin, group: a.group }
        : s;
    case 'notice':
      return s.phase === 'idle' ? { ...s, notice: a.notice } : s;
    case 'trouble':
      return s.trouble?.text === a.trouble?.text && s.trouble?.level === a.trouble?.level
        ? s
        : { ...s, trouble: a.trouble };
    case 'clear_notice':
      return s.notice === null ? s : { ...s, notice: null };
  }
}

/** The brain's routes the session needs (lib/calls/api.ts in the app). */
export type CallApi = {
  start: (conversationId: string, device: string) => Promise<MessengerCallJoinResponse>;
  /** The chat's open call (its id), or null when none is open now; a
   *  rejection means the brain could not say. */
  openCall: (conversationId: string) => Promise<string | null>;
  token: (conversationId: string) => Promise<MessengerCallJoinResponse>;
  leave: (conversationId: string) => Promise<unknown>;
  end: (conversationId: string) => Promise<unknown>;
  removeParticipant: (conversationId: string, loginId: string) => Promise<unknown>;
};

export type SessionClock = {
  now: () => number;
  setTimeout: (fn: () => void, ms: number) => unknown;
  clearTimeout: (h: unknown) => void;
};

const realClock: SessionClock = {
  now: () => Date.now(),
  setTimeout: (fn, ms) => setTimeout(fn, ms),
  clearTimeout: (h) => clearTimeout(h as ReturnType<typeof setTimeout>),
};

/** The one line a failed join shows, from the brain's status. */
export function joinFailureNotice(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  switch (status) {
    case 404:
      return 'Calls are off on this memory core.';
    case 403:
      return 'You are not in this chat any more.';
    case 409:
      return 'The call is full.';
    case 429:
      return 'Too many tries. Wait a minute.';
    case 503:
      return 'The call service is not reachable.';
    default:
      return 'The call could not be started.';
  }
}

/**
 * The words for a room that dropped (the port's reason). "removed" is what
 * an admin's drop AND a join from another device look like here (the brain
 * swaps the device by removing this one), so it says neither.
 */
export function disconnectNotice(reason: string | null): string | null {
  switch (reason) {
    case 'removed':
      return 'You are no longer in this call here.';
    case 'room_deleted':
      return 'The call ended.';
    case 'duplicate':
      return 'You joined this call from another device.';
    case 'left':
      return null;
    default:
      return 'The call was cut off.';
  }
}

/**
 * Whether this tab still owes the brain a leave after the room dropped:
 * only when the drop was nobody's doing (the network). A removal, a swap
 * to another device and a closed room are the brain's own acts; a leave
 * for them would close the stay the OTHER device just opened.
 */
export function leaveAfterDrop(reason: string | null): boolean {
  return reason === 'other' || reason === null;
}

/** The line for a brain that could not be asked (a blip): nothing is decided. */
export const NOT_REACHED = 'The memory core could not be reached. Try again.';

/** The one line the token refresh shows when the brain refuses it. */
export function refreshFailureNotice(err: unknown): string {
  const status = (err as { status?: unknown } | null)?.status;
  // 404 here is "no call is open" or "the call has ended", not calls off.
  return status === 404 ? 'The call ended.' : joinFailureNotice(err);
}

/** When the next token fetch runs, from the brain's expiresAt. */
export function tokenRefreshDelay(expiresAt: string, now: number): number {
  const at = new Date(expiresAt).getTime();
  if (!Number.isFinite(at)) return TOKEN_REFRESH_MIN_MS;
  return Math.max(TOKEN_REFRESH_MIN_MS, at - TOKEN_REFRESH_AHEAD_MS - now);
}

export class CallSession {
  private state: CallState = IDLE;
  private readonly listeners = new Set<() => void>();
  private room: RoomPort | null = null;
  private offRoom: (() => void) | null = null;
  private ringTimer: unknown = null;
  private tokenTimer: unknown = null;
  /** The join in flight, so a leave during it waits for the room. */
  private joining: Promise<void> | null = null;
  /** The leave in flight: a second Leave joins it, sends no second one. */
  private leaving: Promise<void> | null = null;
  /** Calls the brain said ended, so a start line handled late never rings. */
  private readonly ended = new Set<string>();
  /** Calls this login started or joined (this tab, or another tab over
   *  the tabs channel): its own "call started" line never rings, even when
   *  the join fell over right after. Keyed by the call, so a call-back in
   *  the same chat rings as it should. */
  private readonly mine = new Set<string>();
  /** The chats whose start request is in flight, here or in another tab:
   *  the line may land before the brain's answer names the call. */
  private readonly startPending = new Set<string>();
  private readonly peerPending = new Set<string>();
  /** When the ring runs out (ms since the epoch), to re-arm it. */
  private ringDeadline = 0;
  /** Whether the leave in flight owes the brain its POST (not after a
   *  removal, a swap or a closed room). */
  private leaveOwed = false;
  /** Why the held room dropped, for a connect that fails right after. */
  private droppedReason: string | null = null;
  /** Other tabs of this login (tabs.ts): answered or declined there stops
   *  the ring here, and a call started there is mine here. */
  private readonly peers = new Set<(e: CallPeerEvent) => void>();
  private readonly clock: SessionClock;

  constructor(
    private readonly deps: {
      api: CallApi;
      room: RoomFactory;
      /** "web" or "desktop": the brain records it on the stay. */
      device: string;
      clock?: SessionClock;
    },
  ) {
    this.clock = deps.clock ?? realClock;
  }

  subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  snapshot = (): CallState => this.state;

  private dispatch(a: CallAction): void {
    const next = reduce(this.state, a);
    if (next === this.state) return;
    this.state = next;
    for (const fn of this.listeners) fn();
  }

  // ── Incoming ────────────────────────────────────────────────────────────

  /** This login started that call (here or in another tab), or is starting
   *  one in that chat right now: its line is not a ring. */
  isMine(conversationId: string, callId: string): boolean {
    return this.mine.has(callId) || this.isPending(conversationId);
  }

  /** A start for that chat is in flight, here or in another tab. */
  isPending(conversationId: string): boolean {
    return this.startPending.has(conversationId) || this.peerPending.has(conversationId);
  }

  /** The brain already said this call ended. */
  hasEnded(callId: string): boolean {
    return this.ended.has(callId);
  }

  /** A "call started" line that should ring (lib/calls/ring.ts decided). */
  incoming(ring: CallRing): void {
    if (this.ended.has(ring.callId) || this.isMine(ring.conversationId, ring.callId)) return;
    const before = this.state.phase;
    this.dispatch({ type: 'incoming', ring });
    if (before === 'idle' && this.state.phase === 'ringing') {
      this.ringDeadline = this.clock.now() + RING_MS;
      this.armRingTimer();
    }
  }

  private armRingTimer(): void {
    this.clearRingTimer();
    const left = Math.max(0, this.ringDeadline - this.clock.now());
    this.ringTimer = this.clock.setTimeout(
      () => this.dispatch({ type: 'ring_stop', reason: 'timeout' }),
      left,
    );
  }

  decline(): void {
    // Nothing is sent: a decline is not a fact other people need (plan
    // section 5). The ring just stops, in every tab of this login.
    const callId = this.state.ring?.callId;
    this.clearRingTimer();
    this.dispatch({ type: 'ring_stop', reason: 'declined' });
    if (callId) this.tellPeers({ kind: 'ring_stop', callId });
  }

  /** The brain says the call ended (a call_ended or call_cap line). */
  remoteEnded(conversationId: string, callId: string | null): void {
    if (callId) this.rememberEnded(callId);
    const s = this.state;
    if (s.phase === 'ringing' && s.ring?.conversationId === conversationId) {
      if (callId === null || s.ring.callId === callId) {
        this.clearRingTimer();
        this.dispatch({ type: 'ring_stop', reason: 'ended' });
      }
      return;
    }
    if ((s.phase === 'live' || s.phase === 'joining') && s.conversationId === conversationId) {
      // While joining, the call's id is not known yet: an end line then is
      // most likely the previous call's (a re-call right after a drop).
      // The room says so itself if this join's call is the one that ended.
      if (s.callId === null || (callId !== null && s.callId !== callId)) return;
      void this.leave('The call ended.', { tellBrain: false });
    }
  }

  private rememberEnded(callId: string): void {
    this.ended.add(callId);
    if (this.ended.size > ENDED_KEEP) this.ended.delete(this.ended.values().next().value!);
  }

  private rememberMine(callId: string): void {
    this.mine.add(callId);
    if (this.mine.size > MINE_KEEP) this.mine.delete(this.mine.values().next().value!);
  }

  // ── Other tabs of this login ────────────────────────────────────────────

  /** Hear the other tabs (the caller wires tabs.ts); returns the unsubscribe. */
  onPeer(fn: (e: CallPeerEvent) => void): () => void {
    this.peers.add(fn);
    return () => {
      this.peers.delete(fn);
    };
  }

  private tellPeers(e: CallPeerEvent): void {
    for (const fn of this.peers) fn(e);
  }

  /** What another tab of this login did. */
  fromPeer(e: CallPeerEvent): void {
    switch (e.kind) {
      case 'ring_stop':
        if (this.state.phase === 'ringing' && this.state.ring?.callId === e.callId) {
          this.clearRingTimer();
          this.dispatch({ type: 'ring_stop', reason: 'answered' });
        }
        return;
      case 'mine':
        this.rememberMine(e.callId);
        if (this.state.phase === 'ringing' && this.state.ring?.callId === e.callId) {
          this.clearRingTimer();
          this.dispatch({ type: 'ring_stop', reason: 'answered' });
        }
        return;
      case 'pending':
        if (e.on) this.peerPending.add(e.conversationId);
        else this.peerPending.delete(e.conversationId);
        if (
          e.on &&
          this.state.phase === 'ringing' &&
          this.state.ring?.conversationId === e.conversationId
        ) {
          this.clearRingTimer();
          this.dispatch({ type: 'ring_stop', reason: 'answered' });
        }
        return;
    }
  }

  // ── Joining ─────────────────────────────────────────────────────────────

  /**
   * Answer the ring: join that chat's call, if it is still open (the
   * brain's start-or-join route would otherwise START one; a ring that
   * outlived its call must not call everyone back). Every other tab of
   * this login stops ringing.
   */
  async answer(title: string, opts: { admin: boolean; group: boolean }): Promise<void> {
    const ring = this.state.ring;
    if (this.state.phase !== 'ringing' || !ring) return;
    // The tap holds the ring while the brain is asked (a timer that fired
    // mid-check would close the card with no answer and no word).
    this.clearRingTimer();
    const open = await this.openCallOf(ring.conversationId);
    // The ring went on meanwhile (an end line, another tab).
    if (this.state.phase !== 'ringing' || this.state.ring !== ring) return;
    if (open === 'unknown') {
      // Nothing is decided: the ring stays, for the time it had left.
      this.dispatch({ type: 'trouble', trouble: { text: NOT_REACHED, level: 'error' } });
      this.armRingTimer();
      return;
    }
    this.tellPeers({ kind: 'ring_stop', callId: ring.callId });
    if (open === null) {
      this.rememberEnded(ring.callId);
      this.dispatch({ type: 'ring_stop', reason: 'ended' });
      this.dispatch({ type: 'notice', notice: 'The call ended.' });
      return;
    }
    // The rung call, or a newer one open in the chat (its own line passed
    // while this one rang): join what is open.
    if (open !== ring.callId) this.rememberEnded(ring.callId);
    await this.startOrJoin(ring.conversationId, { title, ...opts });
  }

  /**
   * Join the chat's call only if one is open now (Join on a start line
   * the window may hold long after the call closed). True when joined (or
   * joining); false, with the notice, when there was none to join or the
   * brain could not say.
   */
  async joinOpen(
    conversationId: string,
    opts: { title: string; admin: boolean; group: boolean },
  ): Promise<boolean> {
    const open = await this.openCallOf(conversationId);
    if (open === 'unknown') {
      this.dispatch({ type: 'trouble', trouble: { text: NOT_REACHED, level: 'error' } });
      return false;
    }
    if (open === null) {
      if (this.state.phase === 'idle') this.dispatch({ type: 'notice', notice: 'The call ended.' });
      else this.dispatch({ type: 'trouble', trouble: { text: 'The call ended.', level: 'info' } });
      return false;
    }
    await this.startOrJoin(conversationId, opts);
    return true;
  }

  /** The open call's id, null for none, 'unknown' when the brain could not say. */
  private openCallOf(conversationId: string): Promise<string | null | 'unknown'> {
    return this.deps.api.openCall(conversationId).catch((): 'unknown' => 'unknown');
  }

  /**
   * Start the chat's call, or join the open one (the brain tells them
   * apart). In another chat's call already: that one is left first (the
   * header does not offer this; the dock's Leave comes first).
   */
  async startOrJoin(
    conversationId: string,
    opts: { title: string; admin: boolean; group: boolean },
  ): Promise<void> {
    const s = this.state;
    if ((s.phase === 'live' || s.phase === 'joining') && s.conversationId === conversationId) {
      return;
    }
    if (s.phase === 'live' || s.phase === 'joining' || s.phase === 'ending') {
      await this.leave(null);
    }
    // Joining from a ring (Answer, or Join on a line while another chat
    // rings): that ring is over in every tab.
    if (this.state.phase === 'ringing' && this.state.ring) {
      this.tellPeers({ kind: 'ring_stop', callId: this.state.ring.callId });
    }
    this.clearRingTimer();
    this.dispatch({
      type: 'join',
      conversationId,
      title: opts.title,
      admin: opts.admin,
      group: opts.group,
    });
    // Two taps queued behind one leave: the second's join was a no-op for
    // the first's chat, so it must not call the brain for its own.
    if (!this.stillJoining(conversationId)) return;
    const run = this.connect(conversationId);
    this.joining = run;
    try {
      await run;
    } finally {
      if (this.joining === run) this.joining = null;
    }
  }

  /** Still joining this chat (a leave meanwhile ends that). */
  private stillJoining(conversationId: string): boolean {
    return this.state.phase === 'joining' && this.state.conversationId === conversationId;
  }

  private async connect(conversationId: string): Promise<void> {
    let room: RoomPort | null = null;
    let started = false;
    this.droppedReason = null;
    // Mine: the line the brain writes for a new call must not ring this
    // login's own tabs (its own line names it, but a name is not an id).
    // The chat is "pending" until the answer names the call, then the call
    // is remembered as mine, here and in the other tabs.
    this.startPending.add(conversationId);
    this.tellPeers({ kind: 'pending', conversationId, on: true });
    try {
      const join = await this.deps.api.start(conversationId, this.deps.device);
      started = true;
      if (join.callId) {
        this.rememberMine(join.callId);
        this.tellPeers({ kind: 'mine', callId: join.callId });
      }
      // Left while the brain was answering: nothing to connect. The leave
      // in flight sends the brain its POST once this settles; a tab that
      // went (unloadNow) has no leave in flight, so this sends it.
      if (!this.stillJoining(conversationId)) {
        if (!this.leaving) await this.deps.api.leave(conversationId).catch(() => {});
        return;
      }
      room = await this.deps.room();
      if (!this.stillJoining(conversationId)) {
        await room.disconnect().catch(() => {});
        return;
      }
      this.room = room;
      this.offRoom = room.on({
        people: () => this.dispatch({ type: 'people', people: room!.people() }),
        disconnected: (reason) => this.onRoomDropped(room!, reason),
        audioBlocked: (blocked) => this.dispatch({ type: 'audio_blocked', blocked }),
      });
      // THE ICE RULE: the brain's override as rtcConfig.iceServers and
      // nothing else; LiveKit's own list when it sent none (lib/calls/ice.ts).
      // A leave meanwhile disconnects the room, which rejects this connect.
      await room.connect(join.url, join.token, connectOptionsFor(join.ice));
      if (!this.stillJoining(conversationId)) {
        await this.teardownRoom(room);
        return;
      }
      this.dispatch({ type: 'joined', callId: join.callId, at: this.clock.now() });
      this.dispatch({ type: 'people', people: room.people() });
      this.scheduleTokenRefresh(conversationId, join.expiresAt);
      // The microphone waits on the browser's prompt: outside the join, so
      // a Leave is not held by it.
      void this.publishMicrophone(room);
    } catch (err) {
      // This join's own failure, or a leave's disconnect (then the leave
      // sends the brain its POST, not this).
      const own = this.stillJoining(conversationId);
      if (room) await this.teardownRoom(room);
      if (own) this.dispatch({ type: 'join_failed', notice: joinFailureNotice(err) });
      // The brain had opened my stay: close it, unless the connect was
      // refused by the brain's own act (a swap to another device
      // mid-handshake: the rejection names it, or the room said so first).
      const drop = dropOfConnectError(err) ?? this.droppedReason;
      if (own && started && leaveAfterDrop(drop)) {
        await this.deps.api.leave(conversationId).catch(() => {});
      }
    } finally {
      this.startPending.delete(conversationId);
      this.tellPeers({ kind: 'pending', conversationId, on: false });
    }
  }

  private async publishMicrophone(room: RoomPort): Promise<void> {
    try {
      await room.setMicrophoneEnabled(true);
    } catch {
      // No microphone, or no permission: in the call, listening only. Only
      // for the room still held (a late answer after a leave is nothing).
      if (this.room === room) this.dispatch({ type: 'mic_blocked' });
    }
  }

  private scheduleTokenRefresh(conversationId: string, expiresAt: string): void {
    this.clearTokenTimer();
    this.tokenTimer = this.clock.setTimeout(
      () => {
        this.tokenTimer = null;
        if (this.state.phase !== 'live' || this.state.conversationId !== conversationId) return;
        this.deps.api
          .token(conversationId)
          .then((fresh) => {
            if (this.state.phase !== 'live' || this.state.conversationId !== conversationId) return;
            // LiveKit refreshes the token of a live connection itself over
            // the signal channel; the brain's fresh one is the participation
            // check (dropped from the chat: 403; the call closed: 404).
            this.scheduleTokenRefresh(conversationId, fresh.expiresAt);
          })
          .catch((err: unknown) => {
            const status = (err as { status?: unknown } | null)?.status;
            // Dropped from the chat, or the call closed: leave. Anything else
            // (a blip) tries again later.
            if (status === 403 || status === 404) {
              void this.leave(refreshFailureNotice(err), { tellBrain: false });
            } else {
              this.scheduleTokenRefresh(
                conversationId,
                new Date(
                  this.clock.now() + TOKEN_REFRESH_AHEAD_MS + TOKEN_REFRESH_MIN_MS,
                ).toISOString(),
              );
            }
          });
      },
      tokenRefreshDelay(expiresAt, this.clock.now()),
    );
  }

  // ── Leaving ─────────────────────────────────────────────────────────────

  /** Leave the call (Leave in the dock, the call ending, this tab going). */
  leave(notice: string | null, opts: { tellBrain?: boolean } = {}): Promise<void> {
    const s = this.state;
    if (s.phase !== 'live' && s.phase !== 'joining' && s.phase !== 'ending') {
      return Promise.resolve();
    }
    // Already on its way out: the same leave, not a second one.
    if (s.phase === 'ending' && this.leaving) return this.leaving;
    const run = this.leaveNow(notice, opts).finally(() => {
      if (this.leaving === run) this.leaving = null;
    });
    this.leaving = run;
    return run;
  }

  private async leaveNow(notice: string | null, opts: { tellBrain?: boolean }): Promise<void> {
    const s = this.state;
    const conversationId = s.conversationId;
    this.leaveOwed = opts.tellBrain !== false;
    this.dispatch({ type: 'leave', notice });
    this.clearTokenTimer();
    // The room first: a connect still pending is rejected by its
    // disconnect, so a slow join does not hold the leave.
    const room = this.room;
    if (room) await this.teardownRoom(room);
    if (this.joining) await this.joining.catch(() => {});
    if (opts.tellBrain !== false && conversationId) {
      await this.deps.api.leave(conversationId).catch(() => {
        /* a courtesy: the brain's reconciler is the truth */
      });
    }
    this.dispatch({ type: 'left' });
  }

  /** End the call for everyone (a group's admin; either person of a direct
   *  chat). A refusal (rights lost, the call gone) is thrown to the caller:
   *  the call here stays as it is. */
  async end(): Promise<void> {
    const s = this.state;
    if (s.phase !== 'live' || !s.conversationId) return;
    await this.deps.api.end(s.conversationId);
    await this.leave(null, { tellBrain: false });
  }

  /** Drop a person from the call (a group's admin). */
  removeParticipant(loginId: string): Promise<unknown> {
    const s = this.state;
    if (s.phase !== 'live' || !s.conversationId) return Promise.resolve();
    return this.deps.api.removeParticipant(s.conversationId, loginId);
  }

  async setMuted(muted: boolean): Promise<void> {
    if (this.state.phase !== 'live' || !this.room || this.state.micBlocked) return;
    this.dispatch({ type: 'muted', muted });
    try {
      await this.room.setMicrophoneEnabled(!muted);
    } catch {
      this.dispatch({ type: 'mic_blocked' });
    }
  }

  /** The tap that lets held-back audio play. */
  async resumeAudio(): Promise<void> {
    if (!this.room) return;
    try {
      await this.room.startAudio();
      this.dispatch({ type: 'audio_blocked', blocked: false });
    } catch {
      /* still held: the port reports it */
    }
  }

  /** The chat says what I may do in its call (an admin, a group). */
  setRights(rights: { admin: boolean; group: boolean }): void {
    this.dispatch({ type: 'admin', admin: rights.admin, group: rights.group });
  }

  clearNotice(): void {
    this.dispatch({ type: 'clear_notice' });
  }

  clearTrouble(): void {
    this.dispatch({ type: 'trouble', trouble: null });
  }

  /**
   * The tab is going (pagehide): drop the room now and tell the brain with
   * what a leaving page may still send. Best effort; the reconciler closes
   * the stay if this never lands.
   */
  unloadNow(send: (conversationId: string) => void): void {
    const s = this.state;
    // A leave still in flight (ending) sends the keepalive too, when it
    // owes the brain one: its own request may not survive the page.
    if (s.phase !== 'live' && s.phase !== 'joining' && s.phase !== 'ending') return;
    const owed = s.phase !== 'ending' || this.leaveOwed;
    this.clearTokenTimer();
    const room = this.room;
    this.room = null;
    this.offRoom?.();
    this.offRoom = null;
    void room?.disconnect().catch(() => {});
    if (s.conversationId && owed) send(s.conversationId);
    this.dispatch({ type: 'leave', notice: null });
    this.dispatch({ type: 'left' });
  }

  // ── The room ────────────────────────────────────────────────────────────

  private onRoomDropped(room: RoomPort, reason: string | null): void {
    if (this.room !== room) return;
    this.droppedReason = reason;
    // LiveKit tried its own reconnects before this: the call is over for
    // this tab. The brain hears a leave only for a drop that was nobody's
    // act (leaveAfterDrop): after a swap to another device, a leave from
    // here would close the stay that device just opened.
    void this.leave(disconnectNotice(reason), { tellBrain: leaveAfterDrop(reason) });
  }

  private async teardownRoom(room: RoomPort): Promise<void> {
    if (this.room === room) {
      this.room = null;
      this.offRoom?.();
      this.offRoom = null;
    }
    await room.disconnect().catch(() => {});
  }

  private clearRingTimer(): void {
    if (this.ringTimer !== null) {
      this.clock.clearTimeout(this.ringTimer);
      this.ringTimer = null;
    }
  }

  private clearTokenTimer(): void {
    if (this.tokenTimer !== null) {
      this.clock.clearTimeout(this.tokenTimer);
      this.tokenTimer = null;
    }
  }
}
