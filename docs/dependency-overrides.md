# Dependency overrides

Why the root `package.json` pins or patches a package. JSON holds no comments,
so the reasons are here. Change both together. Drop a line when its reason is
gone, then run `bun install` and check `bun why <package>`.

## Overrides

- **`@mantle/*`**: the wire contract, under the names the code imports. The
  published packages are `@crossworks/*`. Each package's own `package.json`
  states the same version.
- **`@excalidraw/mermaid-to-excalidraw`**: Mermaid is not supported
  (`stubs/mermaid-to-excalidraw/README.md`). Excalidraw reaches its Mermaid
  feature through a dynamic `import()`, so the UI prop alone would leave the
  real package installed and its chunk of about 640 KB emitted. The override
  points it at a local stub. That subtree was also the only source of mermaid,
  lodash-es and nanoid 4. Write it as `file:`, not `link:`.
- **`nanoid@3`**: rides in under `@excalidraw/excalidraw` 0.18.1, the latest
  release, with a known advisory.
- **`source-map-js`**: under vite's postcss, at development time.
- **`@tailwindcss/typography>postcss-selector-parser`**: typography 0.5.20 pins
  6.0.10. 7.x only made insertions during iteration safe, and the plugin's CSS
  was compared: byte for byte the same.
- **`cross-spawn`, `minimatch`, `semver`** (`package@<range>`): floors under
  eslint, typescript-eslint and Babel, for lint and build tools only. Each
  parent's own range allows the fixed version, but `bun.lock` came from pnpm's
  lock and names each dependency of a package by its exact version, so
  `bun audit fix` can not move it (2026-12-31). Delete a line once the tree
  resolves past it.
- **`zod@<4.6.6`**: rides in under `eslint-plugin-react-hooks`, for lint only.
  Below 4.6.6 it has a memory exhaustion bug. The value is a range, not a pin,
  so later 4.x fixes still resolve (2026-10-30).

## Exact pins

- **`@dicebear/core`** (`packages/web-ui`): 10.7.0 exactly. 10.7.2 refuses a
  style definition without a `canvas` field, and `@dicebear/styles` 10.6.0, the
  last 10.x, has none: every backdrop throws
  (`packages/web-ui/src/backdrop.test.ts`). It moves with DiceBear 11, core and
  styles together (2026-12-31).

## Patches

`patchedDependencies` applies the files in `patches/`. Bun says nothing when a
patched version is not in the tree, so `scripts/patches.test.ts` checks it.

- **`@excalidraw/excalidraw`**: drops upstream's esm.sh font source once
  `EXCALIDRAW_ASSET_PATH` is set
  (`client/web/components/draw/excalidraw-canvas.tsx`). Upstream lists it after
  the self-hosted source for every font face, and Chromium checks every source
  against the CSP up front, so our `font-src` logged a violation per face (about
  230 a session) although the self-hosted copy loaded. The change is one
  condition in each build; the patch is about 440 KB only because the production
  chunk is one minified line. Check it again on every bump of the package:
  `e2e/specs/draw-fonts.spec.ts` fails without it.
- **`katex`**: the patch of the mantle repo's canvas runtime.

## Install scripts

Bun runs the install script of a package only if `trustedDependencies` names
it: `esbuild`, `sharp` and `unrs-resolver`. `@parcel/watcher` is left out on
purpose.

## Age of a release

`bunfig.toml` refuses a version younger than one day when Bun picks a version.
A version that `bun.lock` already names installs as it is. The `@crossworks/*`
packages are exempt: a client release takes the version our own release workflow
published that day. The risk is small. Each one is pinned to an exact version in
a reviewed commit, the lock file holds its integrity, and npm never lets a
published version be replaced (Jason, 2026-11-25).
