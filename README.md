# MantleOS Desktop

<img src="client/web/public/brand/mantleos-logo.svg" alt="MantleOS" height="48">

**MantleOS. The operations system, from one person to a whole enterprise.**
This repo is MantleOS Desktop: the web + desktop interface for MantleOS
brains (the server lives in
[crossworks-engineering/mantle](https://github.com/crossworks-engineering/mantle)).

> **One brand.** Until 2026-10-17 this app was called Jackdaw and the engine
> Mantle. Both are now MantleOS: what you see and click, on the web and the
> desktop, is MantleOS Desktop; the memory, the agents and the API underneath
> are the MantleOS brain. Engine-level names keep the word `mantle`
> (`MANTLE_*` variables, `@mantle/*` and `@crossworks/*` packages, `mantle_*`
> containers). The repo was renamed from `jackdaw` to `mantle-client` on
> 2026-10-21; the old GitHub address redirects here.

MantleOS Desktop is a zero-secret client: it holds no database, no session secret, and
no server code. Every byte of data comes from a MantleOS brain's HTTP API
(bearer + CORS), configured by a single value, the server origin. One running
MantleOS Desktop can connect to any brain. The Tauri desktop preview keeps a list of
brains, each in its own window with its own data store; the web client is
single-origin, and a brain switcher there is roadmap.

## Run the web client next to your brain

You normally do not install this by hand. The MantleOS installer brings the web
client up beside the server stack as a second compose project, `mantle-client`,
from `docker-compose.client.yml` in the mantle deploy bundle (the same file is
at the root of this repo). It is one container, the image
`titanwest/mantle-client:<tag>`, which joins the server stack's network
(`mantle_default`) so the server's Caddy can front it. The only configuration
it takes is the server's public origin, `MANTLE_SERVER_ORIGIN`, read from the
stack's `.env`. The container runs no Next server: it serves the owner UI as
static files from one small host (`client/host`) on Bun, which fills in the
brain's origin and appearance (`docs/static-ui-host.md`).

A box that answers on more than one site name lists the other names in
`MANTLE_SERVER_ORIGIN_ALIASES`, a comma list of bare origins:

```
MANTLE_SERVER_ORIGIN=https://brain.example.com
MANTLE_SERVER_ORIGIN_ALIASES=https://alias.example.com
```

A page opened on a listed name then talks to the brain on that same name, so
sign-in works there. A second name is a second door: the links the brain
builds itself (in emails and messages, the MCP connector address, the company
sign-in return address, calls) keep the main name. The rule and its limits
are in `docs/static-ui-host.md`, "More than one name".

```sh
# from the mantle stack directory, next to the server's .env
docker compose -f docker-compose.client.yml up -d

# on a separate box, with its own Caddy front door
docker compose -f docker-compose.client.yml --profile standalone up -d
```

Which tag runs is decided by the server. Each mantle release records the
mantle-client tag it was tested with in `client-pair.tag` at the root of the mantle
repo, and the updater rolls the client to that tag when it rolls the server,
recording what it set in `data/update-signal/client-tag.auto`. To pin a tag by
hand, set `MANTLE_CLIENT_IMAGE_TAG` in the stack `.env`; a value the updater
did not write is treated as your pin and left alone. Note that rolling the
server stack with a bare `docker compose up -d` never loads this file, so the
client does not move with it.

## Desktop

There is no desktop installer now. MantleOS runs in the browser (the web
client above) and on the phone (MantleOS mobile). The Electron desktop app was
removed on 2026-11-25: an app that is already installed keeps its version (the
last published desktop release is v0.7.0) and gets no newer one.

The desktop shell built on Tauri (`client/tauri`) is a preview that you build
from source; its README says how. It has no installers, no updates, no signing
and no Windows build, and it lacks downloads, notifications and the dock badge,
the tray and the microphone, so calls (`client/tauri/README.md`, "What T1
leaves for T2").

**Version pairing.** Client and server release on separate streams (mantle-client
v0.9.x, mantle v0.500.x). Which client goes with which server is recorded on
the mantle side: `client-pair.tag` names the mantle-client tag that mantle release
was tested with (for example mantle v0.500.0 pairs with v0.9.0). Run the web
image at that tag.
What changed in each client release is in `CHANGELOG.md`.

## Develop it

Node 26 or newer and pnpm 11.29.0 (`packageManager` in `package.json`). The
client has no brain of its own, so development means pointing it at a deployed
one:

```sh
pnpm install
pnpm dev:fe       # owner UI on :3000 against MANTLE_REMOTE
pnpm verify       # typecheck + lint + format + tests
```

`pnpm dev:fe` reads one line from `client/web/.env.detached.local`
(git-ignored) and exports it as `MANTLE_SERVER_ORIGIN`:

```
MANTLE_REMOTE=https://brain.example.com
```

The brain must list your dev origin in `MANTLE_API_CORS_ORIGINS` (for example
`http://localhost:3000`); the wildcard is refused on `/api/auth/**`, so the
explicit origin is required. Setup and troubleshooting: `docs/db-less-dev.md`.

`pnpm dev` on its own is bare `next dev` with no brain configured: the shell
renders and every data fetch fails. The Tauri shell builds on its own, see
`client/tauri/README.md`.

The tools also run on Bun, beside Node: `pnpm dev:bun`, `pnpm build:bun`,
`pnpm verify:bun` and others. Node stays the default; `docs/bun-tooling.md`
has the commands, what stays on Node and why, and the numbers.

## Layout

- `client/web`: the owner UI (Next.js, built as a static export). `pnpm dev:fe`
  runs it against the brain named by `MANTLE_REMOTE` (see `docs/db-less-dev.md`).
- `client/host`: the host that serves the static UI on the box
  (`docs/static-ui-host.md`).
- `client/tauri`: the Tauri desktop shell (Rust), a preview built from source.
- `packages/web-ui`: the UI kit (components, providers, hooks).
- `e2e`: the UI end-to-end suite (drives a running brain).

The wire contract is consumed from npm, published by the mantle repo on every
release: `@crossworks/{client-types,content-core,voice-client,share-ui}`.
Workspace imports keep the `@mantle/*` names; pnpm overrides map them to the
published packages. Those overrides live in `pnpm-workspace.yaml`, not in
`package.json#pnpm`: pnpm 11 reads its settings from the workspace file and
silently ignores that field.

History note: this repo was extracted from the mantle monorepo on 2026-08-13
(`git filter-repo`), preserving the full commit history of every file it
carries. The split plan lives in mantle's `docs/plans/jackdaw-repo-split.md`.
