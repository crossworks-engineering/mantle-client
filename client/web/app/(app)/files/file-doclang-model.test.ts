import { describe, expect, it } from 'vitest';
import {
  TABLE_MAX_PX,
  fieldGroups,
  pageIndex,
  readDoclangView,
  tableDoc,
  tableHeight,
  tablePages,
  withDoclangView,
  type DoclangPage,
} from './file-doclang-model';
import { readDbView, withDbView } from './file-data-model';

const q = (s: string) => new URLSearchParams(s);

describe('the DocLang view in the URL', () => {
  it('reads off, on at page 1, and on at a page', () => {
    expect(readDoclangView(q('file=x'))).toEqual({ on: false });
    expect(readDoclangView(q('view=data'))).toEqual({ on: false });
    expect(readDoclangView(q('view=doclang'))).toEqual({ on: true, page: 1 });
    expect(readDoclangView(q('view=doclang&dlpage=7'))).toEqual({ on: true, page: 7 });
    expect(readDoclangView(q('view=doclang&dlpage=0'))).toEqual({ on: true, page: 1 });
    expect(readDoclangView(q('view=doclang&dlpage=x'))).toEqual({ on: true, page: 1 });
  });

  it('sets and clears it, and leaves the rest of the query', () => {
    expect(withDoclangView(q('file=x&view=data&dbtab=T'), { on: true, page: 3 })).toBe(
      'file=x&view=doclang&dlpage=3',
    );
    expect(withDoclangView(q('file=x&view=doclang&dlpage=3'), { on: true, page: 1 })).toBe(
      'file=x&view=doclang',
    );
    expect(withDoclangView(q('file=x&view=doclang&dlpage=3'), { on: false })).toBe('file=x');
    // Off leaves another view as it is.
    expect(withDoclangView(q('file=x&view=data'), { on: false })).toBe('file=x&view=data');
  });

  it('the Data view drops the DocLang page', () => {
    const next = withDbView(q('file=x&view=doclang&dlpage=3'), {
      on: true,
      query: false,
      tab: null,
    });
    expect(next).toBe('file=x&view=data');
    expect(readDbView(q(next))).toEqual({ on: true, query: false, tab: null });
  });
});

describe('the page shown', () => {
  const pages: DoclangPage[] = [1, 2, 3].map((page) => ({ page, blocks: [] }));
  it('is the one asked for, else the nearest end', () => {
    expect(pageIndex(pages, 2)).toBe(1);
    expect(pageIndex(pages, 99)).toBe(2);
    expect(pageIndex(pages, 0)).toBe(0);
    expect(pageIndex([], 2)).toBe(0);
  });
});

describe('a table', () => {
  const table = {
    el: 'table' as const,
    id: 'p1t1',
    caption: 'Pumps',
    columns: ['Tag', 'Power kW'],
    rows: [
      ['P-101', '45'],
      ['P-102', ''],
    ],
    pages: [1, 2],
  };

  it('is the grid document of its columns and rows, empty cells empty', () => {
    const doc = tableDoc(table);
    expect(doc.columns.map((c) => c.name)).toEqual(['Tag', 'Power kW']);
    expect(doc.rows).toHaveLength(2);
    expect(doc.rows[1]!.cells).toEqual({ c0: 'P-102', c1: '' });
  });

  it('is as tall as its rows, up to a cap', () => {
    expect(tableHeight(0)).toBe(tableHeight(1));
    expect(tableHeight(2)).toBeGreaterThan(tableHeight(1));
    expect(tableHeight(5000)).toBe(TABLE_MAX_PX);
  });

  it('names the pages it runs on', () => {
    expect(tablePages([1])).toBeNull();
    expect(tablePages([3, 4, 5])).toBe('Runs on pages 3 to 5');
  });
});

describe('the form fields', () => {
  it('group by section where it changes', () => {
    const f = (section: string | null, label: string) => ({ section, label });
    expect(fieldGroups([f('A', '1'), f('A', '2'), f(null, '3'), f('A', '4')])).toEqual([
      { section: 'A', fields: [f('A', '1'), f('A', '2')] },
      { section: null, fields: [f(null, '3')] },
      { section: 'A', fields: [f('A', '4')] },
    ]);
  });
});
