# Static UI: the host contract

The owner UI (`client/web`) builds to static files: `bun run --cwd client/web build`
writes `client/web/out/`. No server renders it. A **host** serves those files
and does the few jobs a server used to do.

Hosts:

- the desktop shell, per memory core window: the Tauri shell (`client/tauri`)
  serves the export on its own scheme, `mantle-ui://localhost`, with a Rust
  port of this contract (`client/tauri/src/host.rs`). That works because the
  UI keeps no cookies (ui-prefs, below). The Electron shell, which served it
  from `client/host/src/static-host.ts` on `http://mantle-ui.localhost` by
  intercepting http, was removed on 2026-11-25 (last at commit 680c78fa).
- the box: the client image (`Dockerfile`) holds `out/` and one bundled
  server, `client/host/dist/server.mjs` (built from `static-host.ts`), run by `bun server.mjs` on the `oven/bun` image. It keeps the box contract: port 3000, the
  same env (`MANTLE_SERVER_ORIGIN`, `MANTLE_TURN_STREAMING`, `MANTLE_TOUR`;
  optional `MANTLE_APPEARANCE_ORIGIN`, an internal address such as
  `http://web:3000` for the appearance fetch, so a box need not reach its own
  public address; optional `MANTLE_SERVER_ORIGIN_ALIASES`, the box's other
  names, section 4),
  and `/env.js` answering 200 for the compose healthcheck. About 13 MB on Bun (measured), where
  `next start` took about 170 MB.
- e2e: `next dev` plays the host there (`app/env.js/route.ts` answers per
  request in dev), and specs answer `/env.js` themselves to stand in for a
  window's host. Only `next build` exports; `next dev` stays an ordinary dev
  server, because an export refuses every id it did not export.

The build hands every host what it needs in `out/_mantle/`, so no host keeps
its own copy of the policy, the routes or the theme tables:

| File                      | What it is                                                                                                                                                  |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `out/_mantle/boot.js`     | The first-paint script. The UI loads it itself; a host only serves it.                                                                                      |
| `out/_mantle/csp.txt`     | The full Content-Security-Policy, with `{brain}` and `{brain_ws}` to fill. Generated from `lib/csp.ts`.                                                     |
| `out/_mantle/routes.json` | The dynamic routes (`/notes/[id]`), the placeholder value (`_`), and the no-referrer prefixes (`noReferrer`). Generated from `app/` and `lib/link-code.ts`. |

## 1. Serve the files, with the placeholder fallback

For a request path `P`, without its query:

1. Serve the first file that exists: `out/P`, `out/P.html`, `out/P/index.html`.
2. Else, if `P` matches a route in `routes.json`, put the placeholder in each
   dynamic segment and try step 1 again. A catch-all (`[...slug]`) takes the
   rest of the path as one `_`. Prefer the longest matching route.
   `/notes/abc123` serves `out/notes/_.html`.
3. Next's data files follow the same rule. Match on the path without the
   suffix, then put the suffix back:
   - `/notes/abc123.txt` serves `out/notes/_.txt`
   - `/notes/abc123/__next.<anything>.txt` serves `out/notes/_/__next.<anything>.txt`
4. Else serve `out/404.html` with status 404.

Never redirect to the placeholder: the address bar must keep the real path.
The page reads its params from it (`lib/route-params.ts`).

## 2. Serve `/env.js` yourself

Serve `/env.js` in front of `out/env.js`. The file in `out/` is the safe
default (same-origin, no appearance). Yours:

```js
window.__MANTLE_ENV__ = {
  apiBase: 'https://brain.example', // the brain's origin, '' for same-origin
  serverOrigin: 'https://brain.example', // same, for links to the brain
  turnStreaming: '', // MANTLE_TURN_STREAMING
  tour: '', // MANTLE_TOUR
  appearance: {/* GET <brain>/api/appearance, raw, or null */},
};
```

On a box with more than one name, `apiBase` and `serverOrigin` are the name
the page is on, when that name is listed (section 4).

- `Cache-Control: no-store`.
- `appearance` is the memory core's public `GET /api/appearance` body, unchanged.
  `boot.js` maps it onto `<html>` before the first paint. On a fetch failure
  send `null`: the page then wears the fresh-install look, and the providers
  still correct it after mount. Never block or fail the page on it.
- Cache the appearance for a short time (30 s when it worked, 5 s when it
  failed), per memory core.
- Fetch it from the configured origin only: follow no redirect, send no
  cookie, and take only a JSON object of at most 64 KB (`appearanceCache` in
  `static-host.ts`, the one place both hosts fetch it). The host hands the
  body to every visitor, so it must never be something a redirect found.

## 3. Headers

| Header                                               | Where                                                                                                     | Value                                                                                                                                            |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Content-Security-Policy`                            | every HTML response                                                                                       | `csp.txt`, with `{brain}` = the memory core's origin and `{brain_ws}` = the same with `wss://` (or `ws://`). For same-origin, both become empty. |
| `Referrer-Policy: no-referrer`                       | the prefixes in `routes.json` `noReferrer` (`/auth/oidc`, `/client-signin`, `/invite`) and anything below |                                                                                                                                                  |
| `Cache-Control: public, max-age=31536000, immutable` | `/_next/static/*`                                                                                         | content-hashed                                                                                                                                   |
| `Cache-Control: no-cache`                            | HTML, `/_mantle/*`                                                                                        | so a new build shows at once                                                                                                                     |
| `ETag`, and `304` for that tag                       | a font outside `/_next/static` (`/fonts/library/*`)                                                       | its URL has no version: the tag is the hash of its bytes. Box host only: the desktop host reads its own files                                    |
| `X-Content-Type-Options: nosniff`                    | every response                                                                                            | a file is only the type the host names                                                                                                           |

The CSP is a header, not a meta tag, so `frame-ancestors` works.
The memory core origin goes into the CSP as written, so the box host refuses to
start when `MANTLE_SERVER_ORIGIN`, `MANTLE_APPEARANCE_ORIGIN` or an entry of
`MANTLE_SERVER_ORIGIN_ALIASES` is anything but a bare http(s) origin: no path,
no space, and a host of only letters, digits, dots and dashes (or bracketed
IPv6), so no `*` or `;` (`bareOrigin`, `plainHost`). The desktop shell refuses
such an address the same way.

## 4. More than one name (the box host only)

A box can answer on several site names: the front door routes and certifies
every name in `MANTLE_SITE_ADDRESS`. The host hands a page one brain origin,
so a page opened on a second name would call the brain on the main name. That
is cross-origin: the browser sends no session cookie, and sign-in fails.

List the other names on the client container, as bare origins in a comma
list:

```
MANTLE_SERVER_ORIGIN=https://brain.example.com
MANTLE_SERVER_ORIGIN_ALIASES=https://alias.example.com
```

- A request that came on a listed name gets that origin as `apiBase` and
  `serverOrigin` in `/env.js`, and as `{brain}` in the CSP. The page is then
  same-origin on that name, with its own session cookie there.
- A request on any other host gets `MANTLE_SERVER_ORIGIN`, as before. With no
  list, nothing changes.
- The name a request came on is read from `X-Forwarded-Host`, else `Host`,
  the first value: the rule of the brain's `requestOrigin`, so both agree. It
  is only looked up in the list. No origin is ever built from a header: a
  visitor can send any host, and an origin goes into the CSP as written.
- One bad entry stops the server, as a bad `MANTLE_SERVER_ORIGIN` does.
- List each host once. A name is matched by its host and port, so of two
  entries for one host with different schemes, the last one is used.
- The appearance fetch does not change: the host reads it from
  `MANTLE_APPEARANCE_ORIGIN` (or the main origin) for every name.

A second name is a second door, not a second address of the box. The links
the brain builds itself keep the one main name in `MANTLE_PUBLIC_URL`: the
links in emails and messages, the MCP connector address, the return address
of the company sign-in, and calls. So a company sign-in started on a second
name comes back on the main name. A link a person copies in the UI on a
second name carries that second name, and the box answers it there.

Each name has its own browser storage and its own session: a person signed
in on one name signs in again on the other. The desktop shell names one
memory core per window and has no such list.

## What the UI does itself

- **First paint.** `/env.js` and `/_mantle/boot.js` are blocking scripts at
  the top of `<head>`. `boot.js` writes the theme, fonts, avatar style and
  backgrounds onto `<html>`, and keeps the memory core's name in the tab title.
- **The login gate and retired pages.** `boot.js` runs `lib/route-guard.ts`
  before anything paints: no session goes to `/login?next=…`, an old path such
  as `/team` goes to its new home. This was the Next middleware.
- **Its own small state.** The presence flag the route guard reads, the rail
  widths and collapsed state, the spend range, the assistant pick and panel
  layouts live in localStorage through one module,
  `packages/web-ui/src/ui-prefs.ts`, never in cookies (a lint rule refuses
  `document.cookie` elsewhere). A value an older build left in a cookie moves
  over on first read.
- **The token vault of a desktop shell** answers synchronously, in the
  `tokenVault` shape of `DesktopShellApi` (`packages/web-ui/src/desktop-shell.ts`).
- **Values only the host knows** (the memory core's origin, its branding) are read
  after hydration (`lib/use-hydrated.ts`). The login and invite cards stay
  invisible until then, so a wrong brand never shows.
