import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';

const RUNNER = fileURLToPath(new URL('./test.ts', import.meta.url));
const ONE = `import { it } from 'vitest';\nit('runs', () => {});\n`;
const NONE = `import { it } from 'vitest';\nfor (const name of []) it(name, () => {});\n`;

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

function run(files: Record<string, string>, ...args: string[]) {
  const cwd = mkdtempSync(join(tmpdir(), 'mantle-client-runner-'));
  dirs.push(cwd);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(cwd, name), text);
  const out = spawnSync(process.execPath, ['--no-env-file', RUNNER, ...args], {
    cwd,
    encoding: 'utf8',
  });
  return { status: out.status, text: out.stdout + out.stderr };
}

describe('the test runner', () => {
  it('passes files that each hold a test', () => {
    expect(run({ 'a.test.ts': ONE, 'b.test.ts': ONE }).status).toBe(0);
  });

  it('fails a file that holds no test, by name', () => {
    const { status, text } = run({ 'a.test.ts': ONE, 'b.test.ts': NONE });
    expect(status).toBe(1);
    expect(text).toContain('No test found in: b.test.ts');
  });

  it('fails such a file beside a flag too, and leaves it alone for -t', () => {
    const files = { 'a.test.ts': ONE, 'b.test.ts': NONE };
    expect(run(files, '--bail').status).toBe(1);
    expect(run(files, '-t', 'runs').status).toBe(0);
  });

  it('fails a test that fails, and a path that matches no file', () => {
    const files = { 'a.test.ts': ONE.replace('() => {}', '() => { throw new Error() }') };
    expect(run(files).status).toBe(1);
    expect(run(files, 'no-such-path').status).toBe(1);
  });
});
