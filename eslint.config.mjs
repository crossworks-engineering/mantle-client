// Flat ESLint config for the whole monorepo; `bun lint` reads it and runs it.
// Formatting is `bun fmt`'s job (.prettierrc.json); the lint is purely for *code*
// correctness — dead code, unsafe patterns, real bugs — never style.
//
// Scope is deliberately syntactic (typescript-eslint `recommended`, not the
// type-checked `recommendedTypeChecked`): it needs no per-file type program, so
// the lint stays fast enough for a pre-commit / CI gate. The type-aware rules
// (no-floating-promises, no-misused-promises) and ratcheting the `warn` rules
// below up to `error` are documented follow-ups once the base gate has settled.
import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import nextPlugin from '@next/eslint-plugin-next';
import mantlePlugin from './eslint-rules/pair-fill-foreground.mjs';
import housePlugin from './eslint-rules/house-style.mjs';

/**
 * The jackdaw split boundary for the client tier (the blocks below): the
 * client may import ONLY the split-safe packages, not even `import type` from
 * a server package, because after the repo cut those types no longer exist on
 * this side. Wire shapes live in @mantle/client-types; browser-safe logic in
 * content-core / voice-client. `extra` widens it for one part of the client.
 */
function clientTierImports(extra = []) {
  const allowed = [
    '@mantle/client-types',
    '@mantle/content-core',
    '@mantle/voice-client',
    '@mantle/share-ui',
    '@mantle/web-ui',
    ...extra,
  ];
  const names = allowed.map((a) => a.replace('@mantle/', '')).join(',');
  return [
    'error',
    {
      // The UI is a static export: each dynamic route is ONE placeholder page,
      // so Next's own params read `_` there. Read them from the path.
      paths: [
        {
          name: 'next/navigation',
          importNames: ['useParams', 'useSelectedLayoutSegment', 'useSelectedLayoutSegments'],
          message:
            'static export: route params read the placeholder here; use useRouteParams (client/web/lib/route-params.ts)',
        },
      ],
      patterns: [
        {
          group: ['@mantle/*', ...allowed.flatMap((a) => [`!${a}`, `!${a}/*`])],
          message: `jackdaw split boundary — the client tier may import only @mantle/{${names}}`,
        },
        {
          // Gone since the P0 follow-up: the tsconfig alias itself was
          // removed, so this is a tripwire against reintroducing it.
          group: ['@server/*'],
          message:
            '@server/* no longer exists — wire types live in @mantle/client-types (or content-core)',
        },
      ],
    },
  ];
}

const COOKIE_MESSAGE = 'Keep UI state in @mantle/web-ui/ui-prefs, not in cookies.';

/**
 * The selectors for every way the UI could reach its origin's cookies. No
 * client code but ui-prefs.ts touches a `cookie` property, so the rule asks
 * nothing of the object: whatever it is (`document`, `doc`, a cast, a
 * non-null assertion, an alias, `window['document']`), reading or writing its
 * `cookie` is refused, and so is the property named to Reflect or to
 * Object.getOwnPropertyDescriptor (the getter off Document.prototype).
 */
function cookieReaches() {
  const cookieKey = [
    "[computed=false][property.name='cookie']",
    "[computed=true][property.value='cookie']",
    "[computed=true][property.quasis.length=1][property.quasis.0.value.cooked='cookie']",
  ];
  const members = cookieKey.map((k) => `MemberExpression${k}`);
  // The same key, its name in a string or a one-part template literal.
  const named = [
    "Literal[value='cookie']",
    "TemplateLiteral[quasis.length=1][quasis.0.value.cooked='cookie']",
  ];
  const calls = [
    // Reflect.get(document, 'cookie'), Reflect.getOwnPropertyDescriptor(...)
    "CallExpression[callee.type='MemberExpression'][callee.object.name='Reflect']",
    // Object.getOwnPropertyDescriptor(Document.prototype, 'cookie')
    "CallExpression[callee.type='MemberExpression'][callee.object.name='Object'][callee.property.name='getOwnPropertyDescriptor']",
    // document.__lookupGetter__('cookie')
    'CallExpression[callee.property.name=/^__lookup[GS]etter__$/]',
  ].flatMap((call) => named.map((n) => `${call} > ${n}`));
  // const { cookie } = document, ({ cookie } = d), const { document: { cookie } } = window
  const destructured = ["ObjectPattern > Property[key.name='cookie']"];
  // window.cookieStore, globalThis.cookieStore (the bare global is
  // no-restricted-globals' job).
  const store = ["MemberExpression[property.name='cookieStore']"];
  return [...members, ...calls, ...destructured, ...store].map((selector) => ({
    selector,
    message: COOKIE_MESSAGE,
  }));
}

const DATE_MESSAGE =
  'Print dates and times with a helper from @mantle/web-ui/lib/format-datetime (one format, en-GB, 24 hour); add a named helper there for a new shape.';

/**
 * The selectors for a date or time printed outside the one format module: a
 * call of toLocaleDateString or toLocaleTimeString on anything. Not
 * toLocaleString: numbers use it too, so a date printed with it is caught in
 * review, not here.
 */
function localeDatePrints() {
  return ['toLocaleDateString', 'toLocaleTimeString'].map((name) => ({
    selector: `CallExpression[callee.property.name='${name}']`,
    message: DATE_MESSAGE,
  }));
}

export default tseslint.config(
  {
    // Build output, deps, generated/vendored — never linted.
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/dist/**',
      '**/out/**',
      '**/coverage/**',
      '**/*.tsbuildinfo',
      'packages/db/migrations/**',
      // Generated Next type shim + generated @host kit bundles (minified,
      // gitignored) — not ours to lint.
      '**/next-env.d.ts',
      'server/web/public/app-runtime/**',
      'client/web/public/app-runtime/**',
      // The static UI's generated boot script + CSP template (build-boot.mjs).
      'client/web/public/_mantle/**',
      // The box server bundle (client/host/scripts/build.mjs).
      'client/host/dist/**',
      // The Tauri shell's build output (cargo; the codegen writes the
      // embedded UI there as compressed blobs with .js names) and the files
      // tauri-build regenerates. All gitignored.
      'client/tauri/target/**',
      'client/tauri/gen/**',
      // Generated share-surface bundle + route manifest (gitignored).
      'server/web/public/share-runtime/**',
      'server/web/server/route-manifest.gen.ts',
      // Local Docker-stack runtime bind-mounts (gitignored; often root-owned
      // mode 700 — must be pruned so the lint doesn't die on EACCES).
      'data/**',
      // Sibling git worktrees live under .claude/ in the integrator clone
      // (gitignored). Each worktree lints itself; never lint them from here.
      '.claude/**',
      // The pre-v0.202 tree (apps/web, apps/api, apps/mcp, apps/agent) was
      // renamed to server/* + client/*. A leftover apps/ is untracked AND
      // ungitignored, so the lint walks it and parses its minified
      // app-runtime bundles as source — 752 errors from a directory that is
      // not part of the repo. That turned the pre-push gate into a wolf-cry
      // (v0.206.3 had to be pushed from a worktree). Deleted 2026-07-27; this
      // stays so a stale checkout can never re-break the gate.
      'apps/**',
      // Agent-tooling trees (.agents/, .codex/, .github/{agents,hooks,skills}).
      // Same wolf-cry as apps/** above: these carry minified vendor bundles that
      // the lint parses as source — 2,428 errors on main, 2026-08-04, entirely
      // from .agents/skills/impeccable + .github/skills/impeccable. Note these
      // are ALREADY gitignored and that is NOT sufficient: flat config does not
      // read .gitignore, so the ignore has to be repeated here.
      '.agents/**',
      '.codex/**',
      '.github/agents/**',
      '.github/hooks/**',
      '.github/skills/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      // noUnusedLocals is OFF in tsconfig, so the lint is the only thing catching
      // dead variables/imports. Allow intentional `_`-prefixed throwaways.
      // Backlog burned down (audit #4) — now `error` so CI blocks new dead code.
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' },
      ],
      // `any` is a smell; the few pragmatic untyped-boundary uses carry an
      // inline `eslint-disable` with a reason. Backlog burned down (audit #4) —
      // now `error` so new `any` must be justified explicitly.
      '@typescript-eslint/no-explicit-any': 'error',
      // The `cond ? a() : b()` / `cond && side()` statement idiom is used
      // deliberately for side effects across the UI — allow it while still
      // catching a genuinely dead bare expression.
      '@typescript-eslint/no-unused-expressions': [
        'error',
        { allowShortCircuit: true, allowTernary: true, allowTaggedTemplates: true },
      ],
    },
  },
  {
    // Plain-JS tooling (no TS to declare Node globals) — teach ESLint about
    // process/console/etc. so no-undef doesn't false-positive.
    files: ['**/*.mjs', '**/*.cjs', '**/*.js', 'scripts/**'],
    languageOptions: { globals: { ...globals.node } },
  },
  {
    // The Tauri shell's connect page: plain browser JS on its own scheme.
    files: ['client/tauri/connect/**/*.js'],
    languageOptions: { globals: { ...globals.browser } },
  },
  {
    // React/Next linting for the web app. These resolve the inline
    // `eslint-disable react-hooks/*` / `@next/next/*` directives left from the
    // old `next lint` setup, and add real value (hook-deps, next foot-guns).
    // exhaustive-deps backlog triaged + burned down (audit #4) — now `error`;
    // intentional omissions carry an inline `eslint-disable` with a reason.
    //
    // packages/web-ui IS included, and was the gap that proved it matters: the
    // shared components moved there over time while this glob still named only
    // the two apps, so ~30 hook-using components — every provider, the sandbox,
    // the share presenters — were silently unlinted. A missing `tint` dep in
    // the avatar component shipped a picker whose previews never repainted:
    // the state changed, the memo did not.
    files: [
      'server/web/**/*.{ts,tsx}',
      'client/web/**/*.{ts,tsx}',
      'packages/web-ui/**/*.{ts,tsx}',
      'packages/share-ui/**/*.{ts,tsx}',
    ],
    plugins: { 'react-hooks': reactHooks, '@next/next': nextPlugin },
    rules: {
      'react-hooks/rules-of-hooks': 'warn',
      'react-hooks/exhaustive-deps': 'error',
      '@next/next/no-img-element': 'warn',
    },
  },
  {
    // FILE SIZE, as a descending ceiling.
    //
    // Four screens sit between 2,100 and 2,500 lines with 14 to 30 `useState`
    // each and no tests, which is the audit's structure finding: a component
    // that long has no seam to assert against, so every change to it is
    // verified by clicking. The pass that fixes it is planned in
    // docs/handover-structure.md, and this is its phase zero — because the same
    // audit's central observation was that every lint-backed rule held and
    // every prose-only rule decayed. A structure pass with no gate behind it is
    // a prose rule.
    //
    // A CEILING, NOT A WARNING COUNT. `bun run lint` now runs `--max-warnings 0`
    // — the no-raw-form-control budget that used to occupy it went to zero in
    // v0.6.97 — so a size WARNING could never be emitted at all without failing
    // the build, and raising the cap to make room is what the house rule
    // forbids. A threshold ratchets the same way without needing a budget:
    // set to the worst file that exists, so nothing fails today and nothing may
    // grow past it, then lowered with each landing. It only ever goes down.
    // 2507 when it landed; 1866 after phase 1 moved the already-standalone
    // components out of the four oversized screens.
    //
    // Comments and blank lines COUNT. This repo comments heavily and on
    // purpose, and that is weight a reader carries too — so the number means
    // what `wc -l` says, and cannot be gamed by moving prose around.
    files: [
      'client/web/**/*.{ts,tsx}',
      'packages/web-ui/**/*.{ts,tsx}',
      'packages/share-ui/**/*.{ts,tsx}',
    ],
    rules: {
      'max-lines': ['error', { max: 1799, skipBlankLines: false, skipComments: false }],
    },
  },
  {
    // A themed fill must carry an ink that is legible on it. The style guide has
    // said so for months and it still shipped invisible text twice (v0.205.7,
    // v0.206.1) — found by a user, not CI. See eslint-rules/ for why the rule is
    // deliberately narrow: the common `text-muted-foreground hover:bg-accent
    // hover:text-accent-foreground` idiom is CORRECT and must not be flagged.
    files: [
      'client/web/**/*.{ts,tsx}',
      'server/web/**/*.{ts,tsx}',
      'packages/web-ui/**/*.{ts,tsx}',
      'packages/share-ui/**/*.{ts,tsx}',
    ],
    plugins: { mantle: mantlePlugin },
    rules: { 'mantle/pair-fill-foreground': 'error', 'mantle/use-ink-for-text': 'error' },
  },
  {
    // The three house rules that decayed while they were prose. The 2026-09-07
    // audit found the pattern exactly: every lint-backed rule was perfect,
    // every prose-only one had rotted — 359 palette literals, 166 raw buttons
    // (six with any focus style), 60 unthinned scrollers.
    //
    // They land as WARN, not error, because the backlog is real (465 warnings
    // the day they landed) and burning it down is its own piece of work. What
    // stops them being ignored is the ratchet: `bun run lint` runs with
    // `--max-warnings 188`, so the count can fall but never rise — a new raw
    // button fails CI today, while the existing ones wait their turn. Lower the
    // cap as it burns down, then promote the rule to `error`, the same path
    // `no-unused-vars`, `no-explicit-any` and `exhaustive-deps` each took (see
    // above), and the path the two rules below have now finished walking: their
    // backlog reached zero in the v0.6.55 pass, so a violation is an error and
    // the ratchet no longer has to hold them.
    files: [
      'client/web/**/*.{ts,tsx}',
      'packages/web-ui/**/*.{ts,tsx}',
      'server/web/**/*.{ts,tsx}',
      'packages/share-ui/**/*.{ts,tsx}',
    ],
    plugins: { house: housePlugin },
    rules: {
      'house/no-palette-literal': 'error',
      'house/require-thin-scrollbar': 'error',
      // Straight to `error`, no ratchet: the backlog was two sites, not a
      // hundred, and both are fixed in the commit that adds this.
      'house/require-noopener': 'error',
    },
  },
  {
    // Raw controls, everywhere EXCEPT the kit's own primitives — those files
    // are where the raw <button>/<input> is supposed to live, since wrapping
    // them is the whole point of the kit.
    files: ['client/web/**/*.{ts,tsx}', 'server/web/**/*.{ts,tsx}'],
    plugins: { house: housePlugin },
    // `error` since v0.6.97, the landing that cleared the last of the 188.
    // The remaining raw controls in these trees are each behind a deliberate
    // eslint-disable naming its reason — a field whose box belongs to the
    // wrapper around it, which the kit's boxed primitives cannot give up.
    rules: { 'house/no-raw-form-control': 'error' },
  },
  {
    // Tests + one-shot scripts: relax rules that only make sense for shipped code.
    files: ['**/*.test.ts', '**/*.test.tsx', 'scripts/**', '**/scripts/**'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
    },
  },
  {
    // ── The split boundary ──────────────────────────────────────────────────
    // client/web + packages/web-ui are the ZERO-SECRET tier: server packages
    // may be imported as TYPES only (erased at compile); values would drag
    // Postgres/node into the browser bundle. The content BARREL is banned as a
    // value even server-side of the fence — clients use its runtime-pure
    // subpaths. `@server/*` and `@/…`-fallback resolution exist for TYPE
    // reach-through only.
    files: ['client/**/*.{ts,tsx}', 'packages/web-ui/**/*.{ts,tsx}'],
    rules: { '@typescript-eslint/no-restricted-imports': clientTierImports() },
  },
  {
    // The UI keeps no cookies of its own: the desktop app's URL scheme
    // (mantle-ui://localhost) keeps none, so a value kept there was lost on
    // every load. Its small preferences go through ui-prefs (localStorage),
    // the one file that still reads document.cookie, to move an older
    // build's values over. Every spelling of the same reach is refused:
    // any object's `.cookie` or `['cookie']`, a destructured `{ cookie }`,
    // 'cookie' named to Reflect or Object.getOwnPropertyDescriptor, and the
    // Cookie Store API.
    //
    // The same rule carries the date ban, because a later block that set
    // `no-restricted-syntax` again would replace this one, not add to it.
    // A date or time is printed by @mantle/web-ui/lib/format-datetime only,
    // so 03/04 is the same day on every screen: toLocaleDateString and
    // toLocaleTimeString are refused in the client (the module prints with
    // Intl.DateTimeFormat). The block after this one gives the cookie file
    // the date ban.
    files: ['client/web/**/*.{ts,tsx}', 'packages/web-ui/**/*.{ts,tsx}'],
    ignores: ['packages/web-ui/src/ui-prefs.ts', '**/*.test.ts', '**/*.test.tsx'],
    rules: {
      'no-restricted-syntax': ['error', ...cookieReaches(), ...localeDatePrints()],
      'no-restricted-globals': ['error', { name: 'cookieStore', message: COOKIE_MESSAGE }],
    },
  },
  {
    // The cookie file is free of the cookie ban only, not of the date ban.
    files: ['packages/web-ui/src/ui-prefs.ts'],
    rules: { 'no-restricted-syntax': ['error', ...localeDatePrints()] },
  },
  {
    // The published contract/browser-safe packages are self-contained by
    // design: no @mantle sibling may leak in, or the repo split (and npm
    // publish) breaks. web-ui is deliberately NOT here — it may consume the
    // three packages below (enforced by the client-tier block above).
    files: [
      'packages/client-types/**/*.ts',
      'packages/content-core/**/*.ts',
      'packages/voice-client/**/*.ts',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@mantle/*'],
              message:
                'contract packages are zero-dep by design (jackdaw split P0) — move shared code here instead of importing it',
            },
          ],
        },
      ],
    },
  },
  {
    // share-ui sits one layer up: it may consume the zero-dep contract
    // packages but nothing else @mantle — in particular NOT web-ui, or the
    // published package would drag the whole UI kit into the server image.
    files: ['packages/share-ui/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@mantle/*',
                '!@mantle/client-types',
                '!@mantle/client-types/*',
                '!@mantle/content-core',
                '!@mantle/content-core/*',
              ],
              message:
                'share-ui may import only @mantle/{client-types,content-core} (jackdaw split boundary)',
            },
          ],
        },
      ],
    },
  },
  {
    // Server tier must never import the client app.
    files: ['server/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/client/web/**', '@mantle/client-web*'],
              message: 'server tier must not import the client app',
            },
          ],
        },
      ],
    },
  },
  {
    // The Lessons card is in the shell, so this file is in the first load of
    // each screen. The lesson model imports the YAML parser: it is loaded at
    // the first use of a lesson (a type import is erased and stays allowed).
    files: ['client/web/lib/lessons/source.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: './model',
              importNames: ['isLessonsFolder', 'lessonSource', 'parseLesson'],
              message:
                'A plain import of the lesson model puts the YAML parser in the first load of each screen; load it with lessonModel().',
            },
          ],
        },
      ],
    },
  },
  {
    // The shell frame is on each screen, so what it imports is in the first
    // load of each screen, and what it reads decides how often it renders.
    files: ['client/web/components/app-shell.tsx'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/components/uploads/upload-provider',
              importNames: ['useUploads'],
              message:
                'useUploads() changes on each upload progress tick and would render the shell frame again each time; read useUploadActions() here.',
            },
            {
              name: '@/components/search/search-palette',
              message:
                'The search palette loads at its first open (dynamic() in this file); a plain import puts it back in the first load of each screen.',
            },
          ],
        },
      ],
    },
  },
  {
    // A screen's first load holds its list, not its heavy panes (T6). These
    // panes load with dynamic() when an item opens; a plain import of one
    // puts its engine (TipTap, mathjs, KaTeX, xyflow, the code highlighter)
    // back in the screen's first load. A type import names no value and
    // stays allowed.
    files: [
      'client/web/app/(app)/pages/pages-client.tsx',
      'client/web/app/(app)/tables/tables-shell.tsx',
      'client/web/app/(app)/files/files-client.tsx',
      'client/web/app/(app)/formulas/formulas-client.tsx',
      'client/web/app/(app)/apps/apps-client.tsx',
      'client/web/app/(app)/recall/v2/map-workbench.tsx',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            ['./[id]/page-detail-client', 'PageDetailClient'],
            ['@/components/page-editor/page-view', 'PageView'],
            ['./[id]/table-detail-client', 'TableDetailClient'],
            ['./file-editor', 'FileEditor'],
            ['./formula-editor', 'FormulaEditor'],
            ['./formula-detail', 'FormulaDetail'],
            ['./[id]/app-detail-client', 'AppDetailClient'],
            ['../recall-graph', 'RecallGraph'],
            ['@/components/page-editor/page-editor', 'PageEditor'],
            ['@/components/page-editor/static-doc', 'StaticDoc'],
          ]
            .map(([name, value]) => ({
              name,
              importNames: [value],
              message: `${value} loads with dynamic() in this file; a plain import puts its engine back in the screen's first load.`,
            }))
            .concat({
              name: 'yaml',
              message:
                "The YAML parser loads at its first use (await import('yaml')); a plain import puts it in the screen's first load.",
            }),
        },
      ],
    },
  },
);
