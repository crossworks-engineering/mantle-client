/** Runs in every test file (bunfig.toml, preload). */
import { RuleTester } from 'eslint';
import { afterAll } from 'vitest';

// Work a file's last test left running may still throw: wait a moment, or
// `bun test` ends the file and the error is lost. The timer is taken here, before
// a test can fake it.
const realSetTimeout = setTimeout;
afterAll(() => new Promise<void>((resolve) => realSetTimeout(resolve, 20)));

// ESLint's RuleTester makes a describe and an it of its own per case. Our rule
// tests call it inside an it, where `bun test` lets no describe start: run the
// case there and then.
Object.assign(RuleTester, {
  describe: (_: string, run: () => void) => run(),
  it: (_: string, run: () => void) => run(),
  itOnly: (_: string, run: () => void) => run(),
});
