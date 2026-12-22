# mantle-client: repo guidance

## Runtime: Bun runs the client, Node runs the tools

Settled by Jason on 2026-12-14 (dev brain task aaa7a4db). The brain went Bun
only on 2026-11-07; this repo has no Node fallback left to review.

- What ships runs on Bun or in a browser, never on Node. The box image runs
  the static UI with `bun server.mjs` (`Dockerfile`, final stage;
  `client/host`). `client/web` is browser code. The Tauri shell
  (`client/tauri`, Rust, its own README) has no JS runtime. The Electron app
  was removed on 2026-11-25 (last at commit 680c78fa).
- The tests run on Bun, on `bun test` (Jason, 2026-12-22; vitest is gone):
  `bun run test [path]`. Test files still import from `'vitest'`: that name is a
  module inside Bun. You need Bun on your path at the version in
  `.bun-version`.
- Bun is the package manager too (`bun install`, `bun.lock`; Jason,
  2026-12-22). pnpm is gone: `packageManager` names Bun, so an old `pnpm`
  command stops with a message. `docs/dependency-overrides.md` says why each
  override and patch is there.
- The type check, the lint and the format are Bun's too (Jason, 2026-12-22):
  `bun check`, `bun lint` on `eslint.config.mjs` and `eslint-rules/`, `bun fmt`
  on `.prettierrc.json`. Start them with `bun run typecheck`, `bun run lint` and
  `bun run format`.
- The other developer tools run on Node: `bun run dev`, the image build
  stages and the Playwright runner.
  Do not move one of them to Bun without Jason's word.
- `client/host` must work on Bun. Check a change there with
  `bun run verify:bun` and `bun run build:bun`.
- The `:bun` tool commands and the Bun lane (`.github/workflows/bun-lane.yml`)
  stay, as an optional lane that keeps the tools able to run on Bun
  (`docs/bun-tooling.md`). A red Bun lane is a finding to look at, not a
  merge gate.

## Commits

This repo is public. Never add a `Co-Authored-By` or "Generated with" line
to a commit; no client names, host names or IPs in commits or docs.
