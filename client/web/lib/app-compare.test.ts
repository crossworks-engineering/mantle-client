import { describe, expect, it } from 'vitest';
import { comparePath, diffLines, entryBefore } from './app-compare';

describe('comparing two versions of an app', () => {
  it('starts with the entry before, whatever the order, and has none for the first', () => {
    expect(entryBefore([8, 7, 4, 3], 7)).toBe('v4');
    expect(entryBefore([3, 8], 3)).toBeNull();
    expect(comparePath('a1', 'v4', 'draft')).toBe('/api/apps/a1/diff?from=v4&to=draft');
  });

  it('draws the hunks, without the two file lines', () => {
    const diff = '--- a/App.tsx\n+++ b/App.tsx\n@@ -1,2 +1,2 @@\n same\n-old\n+new\n';
    expect(diffLines(diff).map((l) => l.kind)).toEqual(['hunk', 'same', 'del', 'add']);
    // A line of code that itself starts with dashes is a removed line.
    expect(diffLines('@@ -1 +0,0 @@\n--- x').map((l) => l.kind)).toEqual(['hunk', 'del']);
  });
});
