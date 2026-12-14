# mantle-client: repo guidance

## Runtime: Bun runs the client, Node runs the tools

Settled by Jason on 2026-12-14 (dev brain task aaa7a4db). The brain went Bun
only on 2026-11-07; this repo has no Node fallback left to review.

- What ships runs on Bun or in a browser, never on Node. The box image runs
  the static UI with `bun server.mjs` (`Dockerfile`, final stage;
  `client/host`). `client/web` is browser code. The Tauri shell
  (`client/tauri`, Rust, its own README) has no JS runtime. The Electron app
  was removed on 2026-11-25 (last at commit 680c78fa).
- The developer tools run on Node: pnpm, `pnpm dev`, the image build stages,
  the Playwright runner and the required gate (`pnpm verify`, `verify.yml`).
  Do not move one of them to Bun without Jason's word.
- `client/host` must work on Bun. Check a change there with
  `pnpm verify:bun` and `pnpm build:bun`.
- The `:bun` tool commands and the Bun lane (`.github/workflows/bun-lane.yml`)
  stay, as an optional lane that keeps the tools able to run on Bun
  (`docs/bun-tooling.md`). A red Bun lane is a finding to look at, not a
  merge gate.

## Commits

This repo is public. Never add a `Co-Authored-By` or "Generated with" line
to a commit; no client names, host names or IPs in commits or docs.
