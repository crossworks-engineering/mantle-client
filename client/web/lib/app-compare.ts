/**
 * Two versions of an app compared (GET /api/apps/:id/diff, brain task
 * f06dfc45, phase 2). Pure helpers, tested without a DOM.
 */

/** A side of the compare: `draft`, `live`, or a history entry, `v3`. */
export type CompareRef = string;

/** What the brain answers. Local until the contract pin moves. */
export type AppCompare = {
  changed: number;
  unchanged: number;
  files: Array<{
    path: string;
    change: 'added' | 'removed' | 'modified';
    diff?: string;
    /** Changed, and past the answer's limit. */
    diff_omitted?: true;
  }>;
};

export const comparePath = (appId: string, from: CompareRef, to: CompareRef): string =>
  `/api/apps/${appId}/diff?${new URLSearchParams({ from, to })}`;

/** What an entry is first compared with: the entry before it, or null for
 *  the first one. `seqs` in any order. */
export function entryBefore(seqs: number[], seq: number): CompareRef | null {
  const before = seqs.filter((s) => s < seq);
  return before.length > 0 ? `v${Math.max(...before)}` : null;
}

export type DiffLine = { kind: 'add' | 'del' | 'hunk' | 'same'; text: string };

/** A unified diff as lines to draw. The two file lines at its top go: the
 *  screen names the file itself. */
export function diffLines(diff: string): DiffLine[] {
  const lines = diff.replace(/\n$/, '').split('\n');
  const start = lines.findIndex((l) => l.startsWith('@@'));
  return lines.slice(Math.max(start, 0)).map((text) => ({
    kind: text.startsWith('@@')
      ? 'hunk'
      : text.startsWith('+')
        ? 'add'
        : text.startsWith('-')
          ? 'del'
          : 'same',
    text,
  }));
}
