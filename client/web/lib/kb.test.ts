import { describe, expect, it } from 'vitest';
import {
  kbChangeOf,
  kbFormOf,
  kbProblem,
  moved,
  type KbSettings,
  countLabel,
  kbForButton,
  kbHref,
  kbPlaceOf,
  kbToOpen,
  kindLabel,
  neighbours,
  sectionChoices,
  shownGroups,
  type KbEntry,
  type KbGroup,
  type KbItem,
  type KbKind,
} from './kb';

const item = (id: string, kind: KbKind = 'page'): KbItem => ({
  id,
  kind,
  title: `Title ${id}`,
  icon: null,
  mime: null,
  size: null,
  updatedAt: '2026-12-01T00:00:00Z',
  summary: null,
  section: null,
});
const items = (n: number, from = 0) => Array.from({ length: n }, (_, i) => item(`${from + i}`));
const kb = (id: string, on: boolean): KbEntry => ({ id, name: id, title: '', on, moderator: !on });

describe('the addresses of a knowledge base', () => {
  it('says the same place back', () => {
    const place = {
      section: 's1',
      item: { kind: 'file' as const, id: 'f1' },
      q: 'a & b',
      edit: false,
    };
    const url = new URL(kbHref('w1', place), 'https://x.example');
    expect(url.pathname).toBe('/pages');
    expect(kbPlaceOf(url.searchParams)).toEqual({ workspace: 'w1', ...place });
  });

  it('is no knowledge base without a workspace', () => {
    expect(kbPlaceOf(new URLSearchParams('view=folders&page=2'))).toBeNull();
  });
});

describe('what Pages opens on', () => {
  const kbs = [kb('a', false), kb('b', true), kb('c', true)];
  it('is the knowledge base of the workspace in view', () => {
    expect(kbToOpen(kbs, 'c')?.id).toBe('c');
    expect(kbToOpen(kbs, null)?.id).toBe('b');
  });
  it('is the folders where it has none, or one that is off', () => {
    expect(kbToOpen(kbs, 'a')).toBeUndefined();
    expect(kbToOpen(kbs, 'z')).toBeUndefined();
    expect(kbToOpen([], null)).toBeUndefined();
  });
  it('the button also opens one a Moderator can still make', () => {
    const open = (current: string | null, own = '') =>
      kbForButton([kb('a', false)], current, (id) => id === own)?.id;
    expect(kbForButton(kbs, 'z', () => false)?.id).toBe('b');
    expect(open('a')).toBe('a');
    expect(open(null)).toBe('a');
    // A person's own workspace: only while it is in view.
    expect(open(null, 'a')).toBeUndefined();
    expect(open('a', 'a')).toBe('a');
  });
});

describe('the words', () => {
  it('counts by kind', () => {
    expect(countLabel(1, ['page'])).toBe('1 page');
    expect(countLabel(1200, ['file'])).toBe('1,200 files');
    expect(countLabel(9, ['page', 'file'])).toBe('9 items');
  });
  it('names a kind', () => {
    const say = (mime: string, size: number | null) =>
      kindLabel({ kind: 'file', mime, size }, (n) => `${n} B`);
    expect(say('application/pdf', 24)).toBe('PDF, 24 B');
    expect(say('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null)).toBe(
      'Sheet',
    );
    expect(say('application/zip', null)).toBe('File');
    expect(kindLabel({ kind: 'present', mime: null, size: null }, String)).toBe('Present');
  });
});

describe('a section', () => {
  const groups: KbGroup[] = [
    { name: null, items: items(2) },
    { name: 'Piping', items: [...items(5, 2), item('7', 'file')] },
  ];
  it('offers its folders when it holds many', () => {
    expect(sectionChoices(groups).map((c) => [c.label, c.count])).toEqual([
      ['General', 2],
      ['Piping', 6],
    ]);
    expect(sectionChoices([{ name: null, items: items(3) }, groups[0]!])).toEqual([]);
  });
  it('offers its kinds when it has one folder', () => {
    const one = [{ name: null, items: groups.flatMap((g) => g.items) }];
    expect(sectionChoices(one).map((c) => [c.label, c.count])).toEqual([
      ['Pages', 7],
      ['Files', 1],
    ]);
    expect(sectionChoices([{ name: null, items: items(9) }])).toEqual([]);
    expect(shownGroups(one, 'kind:file', '')[0]!.items.map((i) => i.id)).toEqual(['7']);
  });
  it('shows what a choice and the words leave', () => {
    expect(shownGroups(groups, 'group:1', '').map((g) => g.name)).toEqual(['Piping']);
    expect(shownGroups(groups, null, ' title 7 ')).toEqual([
      { name: 'Piping', items: [item('7', 'file')] },
    ]);
  });
  it('goes on from one folder to the next', () => {
    expect(neighbours(groups, '1')).toMatchObject({ previous: { id: '0' }, next: { id: '2' } });
    expect(neighbours(groups, '0').previous).toBeNull();
    expect(neighbours(groups, 'none')).toEqual({ previous: null, next: null });
  });
});

describe('the layout editor', () => {
  const settings: KbSettings = {
    on: true,
    title: '',
    intro: '',
    start: [],
    sections: [
      {
        id: 's1',
        title: 'Plan',
        description: '',
        icon: 'checklist',
        step: true,
        hidden: false,
        folder: 'f1',
        items: [],
      },
      {
        id: 's2',
        title: 'Lessons',
        description: '',
        icon: 'lamp',
        step: false,
        hidden: true,
        folder: null,
        items: ['p1', 'p2'],
      },
    ],
  };

  it('gives back the layout it was made from', () => {
    expect(kbChangeOf(kbFormOf(settings))).toEqual(settings);
  });

  it('sends only what the choice holds', () => {
    const form = kbFormOf(settings);
    form.sections[0]!.holds = 'items';
    form.sections[1]!.holds = 'folder';
    form.sections[1]!.folder = 'f2';
    const { sections } = kbChangeOf(form);
    expect(sections!.map((s) => [s.folder, s.items])).toEqual([
      [null, []],
      ['f2', []],
    ]);
  });

  it('names the section that is not ready', () => {
    const form = kbFormOf(settings);
    expect(kbProblem(form)).toBeNull();
    form.sections[1] = { ...form.sections[1]!, holds: 'folder' };
    expect(kbProblem(form)).toEqual({ key: 's2', text: 'Choose a folder for “Lessons”.' });
    form.sections[0] = { ...form.sections[0]!, title: ' ' };
    expect(kbProblem(form)?.key).toBe('s1');
  });

  it('moves an entry one place, and not past the ends', () => {
    expect(moved(['a', 'b', 'c'], 1, -1)).toEqual(['b', 'a', 'c']);
    expect(moved(['a', 'b', 'c'], 2, 1)).toEqual(['a', 'b', 'c']);
  });
});
