# Chats: the messenger window

The Chats screen (`/chats`) is the web and desktop window of the memory core's
messenger: direct chats and groups between the logins of one memory core, with the
login's assistant threads in the same list. It is Messenger V1 Phase 2. The
memory core side (the store, the API, the stream, the MCP tools) is Phase 1 and is
documented in the mantle repo's `docs/messenger.md`; this page covers the
client.

## What the screen does

One screen, two panes (the `MasterDetail` scaffold, `detailFills`), the
contacts pattern: `app/(app)/chats/layout.tsx` renders `ChatsClient`, and a
chat opens at its own address, `/chats/<conversation id>`, with the list
still mounted. An assistant thread opens at `/chats/agent:<agent id>`.

- **The list** (`chats-client.tsx`, `chat-row.tsx`): the item tree's column
  (Files, Notes, Contacts): the dim column surface edge to edge, no card and
  no title (the nav says Chats), the search and New (+) on one row at the
  top, then the rows (`ListCard`s, as on the Peers screen: the open one has
  a soft accent tint under normal text, with the primary ring and border;
  no rule between them). Each row's text is no taller than its 44 px avatar at the
  default interface size (see Avatars; a green dot while the other person
  is online): the name, up to two lines of the last message (in rem, so it
  scales with the interface size), and at the right the time with the marks and the unread pill under
  it. The time reads "10 minutes", "Yesterday" or
  "13 days"; the last message carries a tick when it is mine (one sent, two
  read) and "You:" in a group; the marks are a pin, a mute (the grey pill
  says it instead while there is unread) and a mention (while a mention of
  me is unread); the pill is green, grey when muted,
  99+ at most (`rowBadge`), and an assistant row shows its unread replies
  the same way. The memory core orders the list: pinned first, then the newest.
- **No chat open**: a centred empty state with Start new chat.
- **New message** (`new-chat-pane.tsx`): New (+) and Start new chat open it
  in the chat pane, where the transcript goes. There is no dialog. At the
  top one row: the search, and beside it the filter (a menu: All, People,
  Agents, Groups; the pick shows on its button, All by default). Then the
  pick list, then the composer, so the first message is written and sent in
  one go:
  - A person becomes the recipient ("To", with a remove button). Send makes
    our direct chat (the brain answers an existing one), the pane turns
    into the transcript, and the room sends the line through its outbox
    once its first page is in (it shows with that page: the clock, Retry
    with the same `clientMsgId`). Until it goes out the screen keeps it by
    chat, in order with any later one, so a chat left before its first page
    still sends it when opened again while Chats stays open; leaving Chats
    or reloading before then drops it. Open chat goes there
    without a message. The people are the logins that share a workspace
    with me, online first. Under each name is the person's description (who
    they are to the team: a job title, a role), and the search matches it
    too. A login sets its own on the Profile screen; an admin sets anyone's
    on the Users screen.
  - An agent opens its thread at once: it is the assistant's own thread,
    not a messenger chat. A line typed here becomes that composer's draft
    (when it has none of its own), sent from there.
  - Groups (or New group under All): the group's icon and colour (the
    round button beside the name opens the folders' own look popup,
    `AppLookPicker`), a name and the members. Send creates it with the
    line, Create group without one. I am its first admin; a
    group of one ("message yourself") is allowed.
  - Cancel in the header (the focus goes back to New), or opening any
    chat, closes it. A create still in flight then opens nothing and sends
    nothing.
- **A chat open** (`chat-room.tsx`): the standard `ItemHeader` (avatar,
  name, "Online" or "Offline", or a group's head count; Details as a tool;
  Mute and Pin in More), the transcript and the composer. The pane has no
  surface, border or rounded edge of its own: it sits flat on the shell's
  background, as Pages and Files do.
- **The transcript**: the last 20 messages on open; scrolling to the top
  loads 20 older ones and keeps the reader's place. Stamps between groups of
  messages, mine on the right in the primary fill, theirs on the left on the
  muted surface with the author's name and avatar in a group (beside the
  first bubble of a run), time and ticks under each
  bubble, "edited", "This message was deleted" in italics, reaction chips
  (a chip toggles mine), system lines centred. A jump-to-latest button shows
  while scrolled up.
- **The composer** (`chat-composer.tsx`): the boxed composer surface (style
  guide 6c). Enter sends, Shift+Enter starts a new line, an input method's
  Enter never sends. An emoji button, an @ button and Send. Typing "@" opens
  the mention picker (arrows, Enter or Tab, Escape); a send carries the
  mentions still written in it. A send shows at once with a clock, and a
  refused one (the 60 a minute limit, offline) offers Retry with the same
  `clientMsgId`, so a retry never doubles a message.
- **Message actions**: React (the emoji picker, chat set first), and on my
  own messages Edit in place and Delete; a group admin may delete any
  message. Delete confirms.
- **The inspector** (`chat-inspector.tsx`, the "detail pane with an
  inspector" pattern): a resizable column beside the transcript, its width
  and open state remembered. In a room narrower than 680 px it lies over the
  transcript instead, opens only from Details (taking the focus) and closes
  on Escape or when the room widens. The group's face (an admin clicks it
  for the look popup: icon and colour), the title (an admin renames a group), the
  people with admin marks and their descriptions (an admin adds them inline, no dialog, and
  removes them), Mute and Pin,
  Clear for me, Leave group, Delete history (admins). Every destructive one
  confirms.
- **Assistant rows** open the login's own thread with that assistant: the
  dock's `AssistantThreadClient` in its `embedded` shape (no window
  controls, read while it shows), behind a dynamic import so the editor
  bundle does not ride onto every route. The memory core lists an assistant once
  its thread has a message or it is pinned; New message offers all of them.

## Lines from an agent

Every message carries `via` (Messenger V1 Phase 1, `MessengerMessage.via`):
the name of the credential it was sent through, set by the memory core from the
call itself and never by the client. An OAuth client such as a coding agent
("Claude Code"), an API key or a peer gives its name; a browser session
gives null. The memory core also keeps `via_ref` for `messenger_wait`; the client
never sees it.

- **The transcript** (`chat-message.tsx`, `viaChip` in
  `lib/messenger/format.ts`): a line whose `via` is set shows the author's
  name, then "via <label>" in the muted style with a small bot icon. The
  chip's tooltip reads "Sent through <label>, an external agent or key on
  <name>’s account" (the same words sit in the chip for a screen reader).
  The name line shows for it even inside a run of bubbles, in a direct
  chat, and on my own lines (so a person sees what their agent said on
  their account). The screen reader's announcement of a new line reads
  the same way.
- **The list row** (`previewLine`): "Ann via Claude Code: <first line>",
  "You via <label>: ..." for mine; in a direct chat too, where the preview
  otherwise names nobody. This needs `via` on the row's preview
  (`MessengerPreview`), a client-side addition to the DTO copy the memory core
  does not send yet: until it does, the row reads as it did.
- **The notices** (`noticeText` in `lib/messenger/notify.ts`): the toast
  and the desktop's OS notice read "Ann via Claude Code: <first line>"
  ("Ann via Claude Code in Design crew: ..." for a group).
- **Nothing is shown when `via` is null**, and a system line (someone
  added, a rename, a call line) never shows it.

## Group info

A group carries `info` (mantle migration 0343, `MessengerConversation.info`,
plan section 24): free text, at most 2000 characters, that says what the
group is for and its rules. The memory core stores and shows it and never runs
it; an agent in the group reads it from `messenger_open` as the group's
rules. Only a group has it; a direct chat never does.

- **The form** (`components/messenger/group-info-field.tsx`): on the New
  message form's group shape and in a group's details, a textarea under the
  group's name, labelled "Info", with the placeholder "What this group is
  for and its rules" and a counter against the 2000 (spoken only near the
  cap). The text goes out trimmed: the create leaves an empty one out,
  Details sends null to clear. On the New message form it rides on the
  create. In Details an admin (still in the group) gets Add or Edit beside
  the Info heading; the form saves on Save info, Escape or Cancel drops
  it, a save that changes nothing just closes, and a change another admin
  made while the form was open is said once before a second Save writes
  over it. Everyone else reads it.
- **The panel** (`chat-inspector.tsx`): the Info section sits at the top of
  Details, under the title and the head count, as plain text with its line
  breaks kept. Nothing in it is rendered as markdown and no link is made
  clickable.
- **The memory core's answer is the truth.** The form shows what was typed until
  the memory core answers; the chat it sends back replaces the one held, so the
  panel shows what the memory core kept. A memory core before 0343 drops the field: the
  New message form says so once the group is created (as it does for the
  look), and Details turns the "nothing to change" refusal of an info-only
  patch into the same message. Nothing is kept on the client.
- The pure rules (`lib/messenger/group-info.ts`): the limit, the trim, the
  counter, who edits, what shows, whether the memory core keeps it.

## Avatars

Every face in Chats (the rows, the header, the inspector's people, the
transcript's authors in a group, the mention picker, the New message list)
is the avatar its owner chose in Appearance, drawn by `ChatAvatar` from
`useChatFaces()` (`components/messenger/chat-faces.ts`, the rules in
`lib/messenger/faces.ts`), with the rail's precedence:

- **Me**: my uploaded photo (`/api/profile/photo` for a login with the
  settings area, the route's owner; else the messenger's photo route), then
  my generated avatar, then initials.
- **An agent**: its chosen avatar from the agents list (`/api/agents`, read
  only by a login with the assistants area), else one drawn from its slug,
  the app's own default for an agent. Never initials.
- **Another person**: the photo when the participant or the directory entry
  carries `photoVersion` (`GET /api/messenger/photo/:loginId?v=`), else the
  generated `avatar` it carries, else initials. A photo that fails to load
  steps down to the next rung.
- **A group**: its icon tinted by its colour on a round tile (`AppTile`,
  a folder's look), else the group glyph. It shows on the row, the header,
  Details, the New message form and beside a group's system lines.

## Calls

A chat's voice call (the Call button in the header, the ring, the call
dock, the call lines in the transcript) is its own page: `docs/messenger-calls.md`.

## Chats with other boxes

On a box of a company's network (the memory core's `docs/switchboard.md`,
Enterprise Edition), a direct chat may be with a person on another box:

- **New message** adds the section "People on other boxes". It asks the
  memory core as the reader types (after 250 ms), so an email typed in full
  finds its person; the memory core never sends an address.
- The box's name stands beside the person's name: on the list row, the head
  of the chat and in Details.
- My own line shows how far it got (`lib/messenger/remote.ts`): a clock
  (sending), one tick (sent), two ticks (delivered), or "Not delivered" with
  the reason.
- Such a chat has no reactions, mentions, handles, typing or calls, and its
  person shows no "online".
- **The switches.** Admin > Fleet > Overview has the company switch and each
  box's place (`admin/fleet/switchboard.tsx`), on the Control Center. Settings >
  Services has this box's own ("Chats with other boxes",
  `services/switchboard-card.tsx`). Both show only while the box's edition
  switch `switchboard` is on.
- The shapes are kept here (`lib/switchboard.ts`, `lib/messenger/remote.ts`)
  until the contract pin moves past them.

## Outside the screen

`components/messenger/messenger-shell.tsx`, mounted once by the shell:

- **The rail count**: `GET /api/messenger/unread`, the memory core's one sum of
  people chats, groups and assistant replies, on the Chats nav entry.
- **No messenger, no entry**: a memory core before Phase 1 answers that route 404;
  the Chats entry hides (`lib/messenger/nav.ts`) and nothing else runs. Any
  other failure leaves the entry and the live parts as they are.
- **Toasts**: a new message in a chat that is not on screen pops a toast
  with its author and first line; Open goes to the chat. Never for my own
  message, a system line, a muted chat (it still counts) or the chat the
  reader is looking at, and never for a chat the (fresh) list does not
  know. A notice decides on a list fetched again after the event, so a mute
  set anywhere is seen. While the stream is deaf (the gap, the polling
  fallback) the list itself says which chats moved, and those pop.
- **Bubbles** (Project Bubble Chat, phases 1 to 3; Settings > Profile, on by
  default since 2026-11-09, saved in this browser; a browser that turned them
  off keeps them off): the toast gives way to a card
  (`components/bubbles/`, the rules in `lib/bubbles/`). It stays until it is
  closed or the chat is read. Both chat systems take one path: the list
  changes, the sync reads that chat's new lines through the chat's own routes,
  and they become cards. A card lives while its row says `unread` is above 0
  and its key is not in the popped set (the browser keeps the keys, never the
  text). The stack runs newest to oldest and a cursor only moves forward, so a
  close moves the read cursor only when the chat's last card goes, and not when
  more is unread than a chat shows as cards (five): that would mark lines read
  that nobody saw. A chat's cards are what its last read returned. No card
  shows while a chat window is open (`/chats`, `/assistant`, the side window in
  any shape). A row with a line waiting is highlighted instead (`rowHighlighted`,
  with bubbles on or off), and with bubbles on no toast pops: the Chats
  window has the list now. A click on a person's card opens that chat in
  the Chats window, beside the screen. The stack sits with the
  bottom-right dock until it is dragged; then its place is saved for the login
  in this browser, and kept on screen by the window's size. The edges under the
  card stand for the cards that wait: a click shows the next one, with no read
  and no close, and a new line comes back to the front. The pin holds a card
  through a read and a mute, and a reload brings it back by reading that one
  line again through the chat's own routes (the browser keeps the key). A pin
  goes with its close, its unpin, its line or its chat. A pinned card's close
  moves no read cursor: it may be a line read long ago, and the lines around it
  were not on screen. With two or more cards waiting, the front one has Close
  all (owner, 2026-12-28): it does what the X does for each of them, so each
  chat is read by the same rule, five lines included. Pinned cards and a live
  card stay, and it is not offered while a reply field is open.
- **The bubble's look** (owner, 2026-12-28). The card shows the background
  chosen for Chat (Settings > Appearance), and none when that is off. An
  unread line has a shiny border, a glint that runs around the ring; a read
  one, which only a pinned card can be, has the plain border (`cardUnread`).
  The face bounces while it talks. Under reduced motion the glint and the face
  stand still, and the ring stays.
- **Bubbles as a quick working surface** (phase 3). An assistant's card shows
  the reply's lead paragraph (the memory core's `writing_style` skill asks a long
  reply to open with one sentence that says what was done and names the
  thing), the turn's tool tally from the reply row (`toolStats`: "Used 6
  tools, 1 failed"), and up to two buttons for the items the reply links (a
  `/n/<id>` link or a `page:<id>` card; nothing outside the app). Reply opens a
  one line field: a person's chat takes it by `POST /api/messenger/c/:id/messages`
  (the memory core moves the sender's read cursor, so the chat's cards go), an
  assistant by the dock's own `runTurn`, the window's turn. A person's line has
  a thumbs up: the reactions route, then the card closes. An assistant card has
  no one-click answer, so no click costs a turn by accident. A turn this tab
  sent (from the bubble or the window) shows as a live card while no chat
  window is open: the face talks, the step line is the turn's latest `status`,
  the text is the end of what it has written so far, and Stop is the window's
  cancel route. It reads the dock's transcript (`DockMsg.turnId`, `.step`), so
  it opens no stream. At the end it shows the finished reply until the reply's
  own card comes (at most 6 seconds); a failed turn stays until it is closed.
  A turn from another tab or channel shows when it is done, as before. The
  face talks for 3 seconds on a new card, with a bounce: only the mouth is
  redrawn, from the memory core's style (`lib/bubbles/mouths.ts`), and neither
  runs under reduced motion or in a hidden tab.
- **Desktop**: inside the desktop shell, while the window is hidden, the
  notice goes to the OS instead (`mantleDesktop.notify`, a click opens the
  chat), and the app badge follows the count (`mantleDesktop.setBadge`: the
  dock on macOS, the launcher on Linux); it clears when the window stops
  counting.
- **One stream slot per visible tab**: the memory core allows a login five
  messenger streams. A browser tab in the background gives its stream back
  and fetches the gap when it is shown again; the desktop window keeps its
  stream for the OS notices.
- **Assistant replies count for every login**: the dock and an assistant
  row in Chats mark the shown thread read for an Admin user too, and only
  while the tab is visible, so the count clears as replies are read and a
  reply that lands in a background tab still counts. The assistant's reply
  stream is closed in a background browser tab as well.

## The Chats window

The dock's panel (⌘I, the Chats button in the rail) holds the messenger
beside any screen, like a phone (Project Bubble Chat phase 5, plan page
`e3d1b641` on the dev memory core). `components/assistant/window-chats.tsx`.

- **Two views.** The list (`chat-list.tsx`, the screen's own: people,
  groups and agents, search and New on top), then one chat with a back
  button. A person or a group opens `ChatRoom` with `inWindow`: the back
  button first, no Focus slot, Open in Chats and the window's shape and
  Minimise buttons as header tools. An agent opens its thread in the dock's
  shape; the row picks the dock's agent, so there is no agent picker. New
  chat fills the window. Nothing in the window reads or writes a chat by
  itself: it uses the screen's parts and their routes.
- **The back count.** Inside a chat, the back button shows the unread lines
  of every other chat (muted ones left out), with one short pulse when the
  count changes.
- **It stays open.** A route change steps aside only the full shape (and
  every shape below `lg`, where all are the overlay). The column and the
  movable window stay open while the person moves between screens.
- **What it keeps.** The dock holds the view (`windowView`: the list, the
  agent, or a chat id), saved per login in this browser (`mantle_window_view:
  <login>`, an id only). A reload opens the window again if it was open
  (`mantle_window_open:<login>` in this tab's session storage, so a new tab
  starts with it closed). The first open shows the list.
- **Minimised reads nothing.** A room shows only while the window is open,
  so a line that lands in a minimised window stays unread; the list and the
  directory stop polling until it opens again.
- **Escape.** It minimises the column or the movable window from inside
  it or with nothing focused, never from a part of the screen beside it,
  and never when a part inside took it first (the mention list, a search,
  an edit, the details overlay). The full shape minimises from anywhere.
- **Drafts.** A room's unsent text is kept in memory by chat
  (`lib/messenger/drafts.ts`, never browser storage), so back, another chat
  and Open in Chats lose nothing. The agent thread stays mounted once opened,
  hidden while another view shows, and is not marked read while hidden.
- **Notices.** The chat the open window shows counts as on screen, as
  `/chats/<id>` does: no toast, no card, no line sound for it.
- **An agent with no messages** has no list row (the memory core lists an agent
  thread once it has a line or is a favourite). While the list holds no
  agent row, an "Ask the assistant" button above it opens the dock's agent
  (or the memory core's default). New chat reaches any agent, and so do
  `/assistant` and every "open the assistant" action (`openAssistant`).
- **A memory core without the messenger** (its list answers 404): the window is
  the assistant's thread, with no back button, and the list stops polling.

## Live delivery

`GET /api/messenger/stream` sends ids and a seq, never text. The client reads
it through the shared realtime singleton
(`components/realtime/use-realtime.ts`, one connection per tab), and
`components/messenger/messenger-live.tsx` turns each event into what the
screen needs (`lib/messenger/live.ts`, `effectOf`):

| Event                                           | What happens                                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `message` new                                   | the list and the count refresh; the open chat fetches after its top seq; a notice may pop |
| `message` edit or delete, `reaction`            | the open chat refetches that one seq                                                      |
| `read`                                          | the receipt of that login moves (two ticks)                                               |
| `typing`                                        | "X is typing" for 5 seconds                                                               |
| `participants`, `history`, my own clear or mute | the open chat loads again                                                                 |

**Seq is the order.** The open chat holds a window of messages sorted by seq
(`lib/messenger/transcript.ts`). Seqs have no gaps inside what a login may
read, so the catch-up asks for what is above the top of the unbroken run
held (`contiguousTop`), not the highest seq: my own send can come back
before the message under it. A refetched seq merges only inside the window
(`refetchPlacement`). A catch-up page that starts above the next seq means
the seqs between are gone (a history delete, a stint out of a group): the
chat loads again (`seqsCutAbove`). Every page load bumps an epoch, and a
catch-up, an older page or a refetch that a page load overtook is dropped.

**The gap.** On every connect of the stream, on tab focus and when the tab
becomes visible, the list refreshes and the open chat catches up.

**The polling fallback.** The memory core writes a keep-alive comment every 25
seconds. A corporate proxy that buffers server-sent events swallows those and
every event with them, and the stream looks open but says nothing. The
reader reports every frame, keep-alives included (`eventStreamCore`'s
`onActivity`); `SilenceWatchdog` checks every 5 seconds, and once nothing was
heard for 35 seconds it refreshes the list and catches the open chat up every
5 seconds, until the stream speaks again.

**The read cursor** moves (`POST /c/:id/read`) only when the newest message
is on screen (the transcript at its bottom) and the tab is visible, at most
every 400 ms, never for my own newest message (a send moved my cursor
already), never before the first page or behind a failed first load.

**Typing** is sent at most once every 3 seconds while the composer has text.

**Receipts.** The memory core keeps no column of other logins' read cursors for me
to read (a receipt is a stream event by design). Two ticks come from the
`read` events heard while the tab is open, and from the transcript itself:
a send moves its author's cursor, so a person has read up to their own
newest message. After a reload, a message of mine reads as "sent" until one
of those says otherwise.

## Limits of this version

- There is no "last seen": the directory says online or not (the memory core's
  two-minute window).
- A group's `icon` and `color` (on a list row, the chat, the create and the
  patch) are client-side additions too, agreed with the memory core and not kept
  yet. The memory core sends both on every group, null when unset: the form tells
  a memory core that keeps them from one that does not by the keys on the created
  chat. A memory core before them drops them on create (the form then says so)
  and refuses a look-only patch with a 400, which Details turns into the same
  message. Details sends picks one after another, in order.
- `avatar` and `photoVersion` on a participant and a directory entry, and
  the messenger photo route, are client-side additions to the DTO copy,
  agreed with the memory core and not served yet: until the memory core ships them,
  other people show initials. Both fields are optional, so a memory core without
  them still works. A login without the assistants area sees an agent's
  slug avatar until the memory core sends the agent's `avatar` there too.
- The DTOs come from `@mantle/client-types` (`dto/messenger`, 0.400.14).
  `lib/messenger/dto.ts` re-exports them and keeps a local copy of only the
  fields the next brain releases add (a person's avatar and photo, a group's
  icon and colour, the patch body, the people gate's card, a group's info
  and the preview's `via`); that copy goes once client-types ships them.
- Out of scope here: attachments and voice notes (Phase 4), assistants
  answering in groups (Phase 3), the phone (Phase 5), calls.

## Testing

Unit tests, `bun run test` (pure functions, no DOM):

- `lib/messenger/transcript.test.ts`: the seq window, paging, the unbroken
  run, refetch placement, the cut detection, the outbox, the rows drawn, the
  read rules.
- `lib/messenger/live.test.ts`: stream frames to effects, the gap on every
  connect, and the polling fallback against a fake silent stream (it polls
  every 5 seconds once silent past the heartbeat, never while keep-alives
  arrive, and stops when the stream speaks).
- `components/assistant/window-view.test.ts` and `lib/messenger/drafts.test.ts`:
  the Chats window's saved view, which shapes step aside on a route change,
  and the draft keeper.
- `lib/messenger/format.test.ts`, `mentions.test.ts`, `notify.test.ts`,
  `nav.test.ts`, `faces.test.ts`, `group-info.test.ts`: the words and
  times (the via chip and the preview with it), mentions, when a notice
  pops, where and with which words, the rail count, the entry hiding on a
  404, whose avatar each face draws, a group's look, a group's info (the
  trim, the counter, who edits, what shows).
- `packages/web-ui/src/event-stream-core.test.ts` and
  `components/realtime/use-realtime.test.ts`: keep-alives count as activity,
  every reconnect is a connect, and the shared stream hands both to each
  subscriber.

By hand, two logins chatting live: run a throwaway memory core on the messenger
branch (never a real one for test data), point `bun run dev:fe --port <port>`
at it (`docs/db-less-dev.md`), and sign in a second login on a second origin
(a second port: a production `next start` of the same tree works, since the
two origins keep separate sessions). Check: a message moves the other side's
row and badge with no reload; opening it turns the sender's tick to two;
typing shows; scrolling up keeps the place; a muted chat counts but does
not pop; a history delete clears the open chat on both sides.
