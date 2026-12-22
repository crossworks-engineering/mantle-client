import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import config from '../eslint.config.mjs';

/**
 * The gate runs our own rules in `bun lint`; the other tests here run them in
 * ESLint's RuleTester. This one plants a line for each rule and lints it as the
 * gate does, so a rule that a new Bun no longer runs turns this red.
 */
const ROOT = join(import.meta.dirname, '..');

/** Rule > a line it refuses. */
const PLANTED: Record<string, string> = {
  'house/no-palette-literal': 'use(<div className="bg-emerald-600" />);',
  'house/no-raw-form-control': 'use(<button onClick={go}>Save</button>);',
  'house/require-noopener': 'use(<a href="/x" target="_blank">x</a>);',
  'house/require-thin-scrollbar': 'use(<div className="flex-1 overflow-y-auto" />);',
  'mantle/pair-fill-foreground': "cn('bg-primary text-muted-foreground');",
  'mantle/use-ink-for-text': "cn('text-primary');",
};

/** Our own rules in the config: each rule that no package brings. */
const own = config
  .flatMap((block) => Object.keys(block.rules ?? {}))
  .filter((id) => id.includes('/') && !/^(@typescript-eslint|react-hooks|@next\/next)\//.test(id));

describe('our own rules in `bun lint`', () => {
  it('has a planted line for each of them', () => {
    expect(Object.keys(PLANTED).sort()).toEqual([...new Set(own)].sort());
  });

  it('refuses each planted line', () => {
    // The file need not exist.
    const flags =
      'lint --no-script -c eslint.config.mjs --stdin --stdin-filename client/web/components/planted.tsx --format json';
    const run = spawnSync(process.execPath, flags.split(' '), {
      cwd: ROOT,
      input: Object.values(PLANTED).join('\n'),
      encoding: 'utf8',
    });
    expect(run.status, run.stderr).toBe(1);
    const [file] = JSON.parse(run.stdout) as [
      { messages: { ruleId: string | null; severity: number }[] },
    ];
    const errors = new Set(file.messages.filter((m) => m.severity === 2).map((m) => m.ruleId));
    expect(Object.keys(PLANTED).filter((rule) => !errors.has(rule))).toEqual([]);
  });
});
