import { describe, expect, it } from 'vitest';
import {
  BADGE_LEGEND,
  derivedHref,
  derivedNoun,
  detailsView,
  pipelineReadRow,
  problemOf,
  readByRow,
  readHow,
  reasonWords,
  reindexUrgent,
  STALE_LINE,
  statusBadge,
  statusBadgeKind,
  type FileProcessing,
  type FileStatus,
} from './file-status';

describe('statusBadgeKind: which corner badge a file shows', () => {
  const cases: [FileStatus | undefined, ReturnType<typeof statusBadgeKind>][] = [
    // A row with no status (an upload answer): no badge.
    [undefined, null],
    // Kept to its name, or nothing to read: no badge.
    [{ ingest: 'none' }, null],
    [{ ingest: 'none', db: 'no-rows' }, null],
    [{ ingest: 'none', db: 'too-large' }, null],
    [{ ingest: 'done' }, 'done'],
    [{ ingest: 'done', db: 'ready' }, 'pipeline'],
    [{ ingest: 'none', db: 'ready' }, 'pipeline'],
    [{ ingest: 'partial' }, 'partial'],
    [{ ingest: 'partial', db: 'ready' }, 'partial'],
    [{ ingest: 'waiting' }, 'waiting'],
    [{ ingest: 'done', db: 'not-built' }, 'waiting'],
    [{ ingest: 'done', job: 'queued' }, 'waiting'],
    // A job held by the AI provider's "not now" (brain v0.709) is a wait.
    [{ ingest: 'waiting', job: 'waiting' }, 'waiting'],
    [{ ingest: 'done', job: 'waiting' }, 'waiting'],
    [{ ingest: 'failed', job: 'waiting' }, 'failed'],
    [{ ingest: 'waiting', job: 'running' }, 'running'],
    [{ ingest: 'partial', job: 'running' }, 'running'],
    // Failed beats everything, also a job in the queue.
    [{ ingest: 'failed', job: 'queued' }, 'failed'],
    [{ ingest: 'done', db: 'unreadable', job: 'running' }, 'failed'],
    // Stale (reserved for P5) sits below partial, above database ready.
    [{ ingest: 'done', db: 'ready', stale: true }, 'stale'],
    [{ ingest: 'partial', stale: true }, 'partial'],
  ];
  it.each(cases)('%j -> %s', (status, kind) => {
    expect(statusBadgeKind(status)).toBe(kind);
  });

  it('the legend names every badge kind once', () => {
    const kinds = BADGE_LEGEND.map((b) => b.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds).toEqual(['failed', 'running', 'waiting', 'partial', 'stale', 'pipeline', 'done']);
  });
});

describe('statusBadge: the tooltip words', () => {
  it('says pages read of total for a partial read, and the hint', () => {
    const b = statusBadge(
      { ingest: 'partial' },
      { state: 'partial', pages: { read: 40, total: 120 }, hint: 'Read the rest from Details.' },
    );
    expect(b?.title).toBe('Read in part');
    expect(b?.lines).toEqual(['Read in part: 40 of 120 pages', 'Read the rest from Details.']);
  });

  it('lists the read, the job and the database', () => {
    const b = statusBadge({ ingest: 'done', job: 'queued', db: 'ready' });
    expect(b?.kind).toBe('waiting');
    expect(b?.lines).toEqual([
      'Read into the memory core',
      'In the queue to be read',
      'Database ready, built by a pipeline',
    ]);
  });

  it('says a waiting job waits for the provider, or the day cap when Details knows it', () => {
    expect(statusBadge({ ingest: 'waiting', job: 'waiting' })?.lines).toEqual([
      'Not read yet',
      'Waiting for the AI provider or the day cap, will try again',
    ]);
    const wait = { for: 'provider', until: '2026-11-20T12:00:00Z', hint: 'Busy.' } as const;
    expect(statusBadge({ ingest: 'waiting', job: 'waiting' }, undefined, wait)?.lines[1]).toBe(
      'Waiting for the AI provider, will try again',
    );
    expect(
      statusBadge({ ingest: 'waiting', job: 'waiting' }, undefined, { ...wait, for: 'day_cap' })
        ?.lines[1],
    ).toBe('Waiting for room in the day cap of paid AI asks, will try again');
  });

  it('names the reason of a failed read in plain words, never the code', () => {
    const b = statusBadge({ ingest: 'failed' }, { state: 'failed', reason: 'document_unreadable' });
    expect(b?.lines[0]).toBe('Could not be read: the reader could not open it');
    const odd = statusBadge(
      { ingest: 'failed' },
      { state: 'failed', reason: 'some_new_code', hint: 'Try again later.' },
    );
    expect(odd?.lines).toEqual(['Could not be read', 'Try again later.']);
  });

  it('is null with no status', () => {
    expect(statusBadge(undefined)).toBeNull();
    expect(statusBadge({ ingest: 'none' }, { state: 'name_only' })).toBeNull();
  });
});

function processing(over: Partial<FileProcessing> = {}): FileProcessing {
  return {
    file: {
      id: 'f1',
      filename: 'report.pdf',
      extension: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: 2048,
      sha256: null,
      parentPath: 'files.work',
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-11-02T10:00:00.000Z',
    },
    status: { ingest: 'done' },
    extraction: { state: 'indexed' },
    readAt: '2026-11-02T10:05:00.000Z',
    readMode: 'full',
    pages: 12,
    textChars: 12345,
    summarized: true,
    embedded: true,
    chunks: 1,
    facts: 7,
    mentions: 0,
    database: null,
    job: null,
    stale: null,
    readBy: null,
    pipelineRead: null,
    error: null,
    images: null,
    derived: { items: [], truncated: false },
    ...over,
  };
}

const value = (rows: { label: string; value: string }[], label: string) =>
  rows.find((r) => r.label === label)?.value;

describe('detailsView: the Details panel in plain words', () => {
  it('a PDF book: how its pages were read, unread a warning, and why with no Scan reader', () => {
    const v = detailsView(
      processing({
        bookPages: {
          text: 40,
          ocr: 0,
          blank: 2,
          scanReader: 12,
          vision: 1,
          unread: 3,
          noScanReader: true,
        },
      }),
    );
    const row = v.file.find((r) => r.label === 'Pages read');
    expect(row).toEqual({
      label: 'Pages read',
      value: '40 text, 12 Scan reader, 1 vision, 2 blank, 3 unread',
      tone: 'warning',
    });
    // The reader's model may be of any provider: the text names no one key.
    expect(value(v.file, 'Unread')).toBe(
      'No Scan reader: add a Scan reader worker and a key for its provider',
    );
  });

  it('a book read whole has no warning; any other file no Pages read row', () => {
    const book = detailsView(
      processing({
        bookPages: { text: 5, ocr: 0, blank: 0, scanReader: 0, vision: 0, unread: 0 },
      }),
    );
    expect(book.file.find((r) => r.label === 'Pages read')?.tone).toBeUndefined();
    expect(value(book.file, 'Unread')).toBeUndefined();
    expect(value(detailsView(processing()).file, 'Pages read')).toBeUndefined();
  });

  it('a job waiting on the provider: the badge, the Read line and a Waiting row', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'waiting', job: 'waiting' },
        extraction: { state: 'pending' },
        readAt: null,
        job: 'waiting',
        wait: {
          for: 'provider',
          reason: 'rate_limit',
          until: '2026-11-20T12:00:00.000Z',
          hint: 'The AI provider asked for a pause.',
        },
      }),
    );
    expect(v.badge?.kind).toBe('waiting');
    expect(v.badge?.lines).toContain('Waiting for the AI provider, will try again');
    expect(value(v.brain, 'Read')).toBe('Waiting to try again');
    expect(value(v.brain, 'Waiting')).toMatch(/^The AI provider asked for a pause\. Tries again /);
    // No wait in the answer (the queue could not be read): no Waiting row.
    const bare = detailsView(
      processing({ status: { ingest: 'waiting', job: 'waiting' }, readAt: null, job: 'waiting' }),
    );
    expect(value(bare.brain, 'Waiting')).toBeUndefined();
  });

  it('a whole read: size, pages, embedded and the counts', () => {
    const v = detailsView(processing());
    expect(v.badge?.kind).toBe('done');
    expect(value(v.file, 'Size')).toBe('2.0 KB');
    expect(value(v.file, 'Pages')).toBe('12');
    expect(value(v.brain, 'Embedded')).toBe('Yes: found by meaning in search');
    expect(value(v.brain, 'Text')).toBe('12,345 characters');
    expect(value(v.brain, 'Chunks')).toBe('1 chunk');
    expect(value(v.brain, 'Facts')).toBe('7 facts');
    expect(value(v.brain, 'Mentions')).toBe('0 mentions');
    expect(value(v.brain, 'Summary')).toBe('Written');
    expect(value(v.brain, 'Read')).toMatch(/^Read whole, /);
    expect(v.pipeline).toBeNull();
    expect(v.problem).toBeNull();
  });

  it('a partial read: pages read of total and pictures kept of found', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'partial' },
        extraction: { state: 'partial', pages: { read: 40, total: 120 } },
        pages: 120,
        images: { kept: 50, found: 64 },
      }),
    );
    expect(v.badge?.kind).toBe('partial');
    expect(v.file.find((r) => r.label === 'Pages')).toEqual({
      label: 'Pages',
      value: '40 of 120 read',
      tone: 'warning',
    });
    expect(v.brain.find((r) => r.label === 'Pictures')).toEqual({
      label: 'Pictures',
      value: '50 of 64 kept (14 left)',
      tone: 'warning',
    });
  });

  it('a partial read says Read in part and when; the counts stay in Status and Pages', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'partial' },
        extraction: { state: 'partial', pages: { read: 2, total: 5 } },
        readMode: 'full',
      }),
    );
    const read = v.brain.find((r) => r.label === 'Read');
    expect(read?.value).toMatch(/^Read in part, /);
    expect(read?.value).not.toContain('2 of 5');
    expect(read?.tone).toBe('warning');
    expect(value(v.brain, 'Status')).toBe('Read in part: 2 of 5 pages');
    expect(value(v.file, 'Pages')).toBe('2 of 5 read');
  });

  it('every picture kept is no warning', () => {
    const v = detailsView(processing({ images: { kept: 3, found: 3 } }));
    expect(v.brain.find((r) => r.label === 'Pictures')).toEqual({
      label: 'Pictures',
      value: '3 pictures kept',
      tone: undefined,
    });
  });

  it('the pipeline section: database state, who read it, its tables', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'done', db: 'ready' },
        database: {
          state: 'ready',
          bytes: 4096,
          readBy: { pipeline: 'pdf-tables', version: '3' },
          tables: [
            { name: 'lines', rows: 1200 },
            { name: 'totals', rows: 1 },
          ],
        },
      }),
    );
    expect(v.badge?.kind).toBe('pipeline');
    expect(v.pipeline?.rows).toEqual([
      { label: 'Database', value: 'Database ready, built by a pipeline', tone: 'ok' },
      { label: 'Pipeline', value: 'pdf-tables, version 3' },
      { label: 'Size', value: '4.0 KB' },
    ]);
    expect(v.pipeline?.tables).toEqual([
      { name: 'lines', rows: '1,200 rows' },
      { name: 'totals', rows: '1 row' },
    ]);
  });

  it('a database not read by a pipeline yet, with no tables field', () => {
    const v = detailsView(
      processing({ database: { state: 'not-built', bytes: null, readBy: null } }),
    );
    expect(v.pipeline?.rows).toEqual([
      { label: 'Database', value: 'Database not built yet', tone: 'muted' },
    ]);
    expect(v.pipeline?.tables).toEqual([]);
  });

  it('a failed read says why once: in the badge card, plain words and the hint', () => {
    const hint = 'The parser could not read this file. Only its name is in search.';
    const v = detailsView(
      processing({
        status: { ingest: 'failed' },
        extraction: { state: 'failed', reason: 'document_unreadable', hint },
        readAt: null,
        readMode: null,
        error: { reason: 'document_unreadable', hint },
      }),
    );
    expect(v.badge?.kind).toBe('failed');
    expect(v.badge?.lines).toEqual(['Could not be read: the reader could not open it', hint]);
    // No second block with the same words, and no raw code anywhere.
    expect(v.problem).toBeNull();
    expect(value(v.brain, 'Status')).toBe('Could not be read');
    expect(JSON.stringify(v)).not.toContain('document_unreadable');
    expect(value(v.brain, 'Read')).toBe('Not read yet');
  });

  it('a failed read with the hint on the error only keeps it in the card', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'failed' },
        extraction: { state: 'failed', reason: 'encrypted_pdf' },
        error: { reason: 'encrypted_pdf', hint: 'Add its password.' },
      }),
    );
    expect(v.badge?.lines).toEqual([
      'Could not be read: the PDF is password-protected',
      'Add its password.',
    ]);
    expect(value(v.brain, 'Read')).toMatch(/^Last tried, /);
  });

  it('a skip shows its reason once, in plain words', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'none' },
        extraction: { state: 'skipped', reason: 'no_parser' },
        error: { reason: 'no_parser', hint: 'Only its name is in search.' },
      }),
    );
    expect(v.badge).toBeNull();
    expect(v.problem).toEqual({
      reason: 'No reader takes this file type',
      hint: 'Only its name is in search.',
      tone: 'muted',
    });
  });

  it('a skip with a code this client does not know is a neutral Not read, never red', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'none' },
        extraction: { state: 'skipped', reason: 'brand_new_skip' },
        error: { reason: 'brand_new_skip', hint: null },
      }),
    );
    expect(v.problem).toEqual({ reason: 'Not read', hint: null, tone: 'muted' });
    expect(JSON.stringify(v)).not.toContain('Could not be read');
    expect(JSON.stringify(v)).not.toContain('brand_new_skip');
  });

  it('a snapshot copy says it is a copy, muted', () => {
    const v = detailsView(
      processing({
        status: { ingest: 'none' },
        extraction: { state: 'skipped', reason: 'snapshot_copy' },
        error: { reason: 'snapshot_copy', hint: null },
      }),
    );
    expect(v.problem).toEqual({
      reason: 'A read-only copy; it is not read again',
      hint: null,
      tone: 'muted',
    });
    expect(value(v.brain, 'Read')).toMatch(/^Last tried, /);
  });

  it('a job in the queue or running says so on the Read line', () => {
    expect(
      value(
        detailsView(processing({ readAt: null, status: { ingest: 'waiting', job: 'queued' } }))
          .brain,
        'Read',
      ),
    ).toBe('In the queue');
    expect(
      value(detailsView(processing({ status: { ingest: 'done', job: 'running' } })).brain, 'Read'),
    ).toBe('Being read now');
  });

  it('read on the box with no model', () => {
    const v = detailsView(processing({ readMode: 'local', summarized: false }));
    expect(value(v.brain, 'Read')).toMatch(/^Read on this box, no model, /);
    expect(value(v.brain, 'Summary')).toBe('None');
  });

  it('where it went: the items and "and more" when truncated', () => {
    const items = [
      { id: 'p1', kind: 'page', title: 'Story', path: 'pages.work' },
      { id: 'i1', kind: 'file', title: 'img-1.png', path: 'files.work.report_images' },
    ];
    const v = detailsView(processing({ derived: { items, truncated: true } }));
    expect(v.derived).toEqual({ items, more: true });
  });
});

describe('derived links', () => {
  it('a picture opens in its folder in Files; other kinds through /n', () => {
    expect(derivedHref({ id: 'i1', kind: 'file', path: 'files.work.imgs' })).toBe(
      '/files?path=files.work.imgs&file=i1',
    );
    expect(derivedHref({ id: 'p1', kind: 'page', path: 'pages' })).toBe('/n/p1');
    expect(derivedHref({ id: 't1', kind: 'table', path: 'tables' })).toBe('/n/t1');
  });

  it('names each kind', () => {
    expect(['file', 'table', 'page', 'note', 'draw'].map(derivedNoun)).toEqual([
      'Picture',
      'Table',
      'Page',
      'Note',
      'Draw',
    ]);
  });
});

describe('P5: the stale mark and the pipeline name', () => {
  const cases: [FileStatus, ReturnType<typeof statusBadgeKind>][] = [
    // failed > running > waiting > partial > stale > database ready > done
    [{ ingest: 'failed', stale: true }, 'failed'],
    [{ ingest: 'done', job: 'running', stale: true }, 'running'],
    [{ ingest: 'done', job: 'queued', stale: true }, 'waiting'],
    [{ ingest: 'partial', stale: true }, 'partial'],
    [{ ingest: 'done', stale: true }, 'stale'],
    [{ ingest: 'done', db: 'ready', pipeline: 'Sheets', stale: true }, 'stale'],
    [{ ingest: 'done', db: 'ready', pipeline: 'Sheets' }, 'pipeline'],
    [{ ingest: 'done', stale: false }, 'done'],
  ];
  it.each(cases)('%j -> %s', (status, kind) => {
    expect(statusBadgeKind(status)).toBe(kind);
  });

  it('no stale and no pipeline (a database built before the stamps): the plain lines', () => {
    expect(statusBadge({ ingest: 'done', db: 'ready' })?.lines).toEqual([
      'Read into the memory core',
      'Database ready, built by a pipeline',
    ]);
  });

  it('the stale tooltip says what to do', () => {
    const b = statusBadge({ ingest: 'done', stale: true });
    expect(b?.title).toBe('Older read');
    expect(b?.lines).toContain(STALE_LINE);
    expect(STALE_LINE).toBe('Read by an older reader. Reindex to read it again');
  });

  it('the pipe tooltip names the pipeline that built the database', () => {
    const b = statusBadge({ ingest: 'done', db: 'ready', pipeline: 'Line list reader' });
    expect(b?.kind).toBe('pipeline');
    expect(b?.lines).toContain('Database built by Line list reader');
  });

  it('the legend shows the stale mark', () => {
    expect(BADGE_LEGEND.find((b) => b.kind === 'stale')?.meaning).toMatch(/Reindex/);
  });

  it('Reindex stands out for failed, read in part and an older read only', () => {
    expect(reindexUrgent({ ingest: 'failed' })).toBe(true);
    expect(reindexUrgent({ ingest: 'partial' })).toBe(true);
    expect(reindexUrgent({ ingest: 'done', stale: true })).toBe(true);
    expect(reindexUrgent({ ingest: 'done' })).toBe(false);
    expect(reindexUrgent({ ingest: 'done', job: 'queued', stale: true })).toBe(false);
    expect(reindexUrgent(undefined)).toBe(false);
  });
});

describe('P5: Read by and Pipeline in Details', () => {
  it('the reader and its version, and the current one when newer', () => {
    expect(readByRow({ reader: 'pdf-parse', version: 1, current: 2 })).toEqual({
      label: 'Read by',
      value: 'pdf-parse v1, current: v2',
      tone: 'warning',
    });
    expect(readByRow({ reader: 'pdf-parse', version: 2, current: 2 }).value).toBe(
      'pdf-parse v2, current',
    );
    expect(readByRow({ reader: 'old', version: 1, current: null }).value).toBe(
      'old v1, no longer a reader here',
    );
  });

  it('the pipeline, its version, and the installed one when it differs', () => {
    const r = { id: 'p1', name: 'Sheets', version: '1.0.0' };
    expect(pipelineReadRow({ ...r, current: '1.1.0' })).toEqual({
      label: 'Pipeline',
      value: 'Sheets, version 1.0.0, current: 1.1.0',
      tone: 'warning',
    });
    expect(pipelineReadRow({ ...r, current: '1.0.0' }).tone).toBe('ok');
    expect(pipelineReadRow({ ...r, current: null }).value).toBe(
      'Sheets, version 1.0.0, not installed now',
    );
  });

  it('detailsView puts Read by in the brain rows and Pipeline in its section', () => {
    const v = detailsView(
      processing({
        stale: true,
        readBy: { reader: 'exceljs', version: 1, current: 2 },
        pipelineRead: { id: 'p1', name: 'Sheets', version: '2', current: '2' },
      }),
    );
    expect(v.brain.find((r) => r.label === 'Read by')?.value).toBe('exceljs v1, current: v2');
    // A pipeline stamp with no database (text with no tabs) still shows its section.
    expect(v.pipeline?.rows.find((r) => r.label === 'Pipeline')?.value).toBe(
      'Sheets, version 2, current',
    );
  });

  it('no read stamp shows no Read by row', () => {
    const v = detailsView(processing());
    expect(v.brain.some((r) => r.label === 'Read by')).toBe(false);
  });
});

describe('readHow: how the last read went, from extraction.state first', () => {
  const p = (
    extraction: FileProcessing['extraction'],
    readMode: FileProcessing['readMode'] = 'full',
    images: FileProcessing['images'] = null,
  ) => ({ extraction, readMode, images });

  it('a read in part says so whatever readMode says (the counts are in other rows)', () => {
    expect(readHow(p({ state: 'partial', pages: { read: 2, total: 5 } }))).toEqual({
      how: 'Read in part',
      tone: 'warning',
    });
    expect(readHow(p({ state: 'partial' }, 'full', { kept: 3, found: 9 })).how).toBe(
      'Read in part',
    );
    expect(readHow(p({ state: 'partial' }, 'local')).how).toBe('Read in part');
  });

  it('a whole read, a name only, a local read, a failure', () => {
    expect(readHow(p({ state: 'indexed' })).how).toBe('Read whole');
    expect(readHow(p({ state: 'indexed' }, 'local')).how).toBe('Read on this box, no model');
    expect(readHow(p({ state: 'name_only' }, null)).how).toBe('Name only');
    expect(readHow(p({ state: 'indexed' }, 'metadata')).how).toBe('Name only');
    expect(readHow(p({ state: 'failed', reason: 'pdf_too_large' })).how).toBe('Last tried');
    // A skip read nothing: Last tried and muted, as for a failure.
    expect(readHow(p({ state: 'skipped', reason: 'snapshot_copy' }, null))).toEqual({
      how: 'Last tried',
      tone: 'muted',
    });
    expect(readHow(p({ state: 'pending' }, null)).how).toBe('Read');
  });
});

describe('reasonWords and problemOf: never a raw code', () => {
  it('maps the known codes, and only own keys', () => {
    expect(reasonWords('document_unreadable')).toBe('the reader could not open it');
    expect(reasonWords('bytes_unavailable')).toBe('its bytes are not on the server');
    expect(reasonWords('toString')).toBeNull();
    expect(reasonWords('brand_new_code')).toBeNull();
    expect(reasonWords(undefined)).toBeNull();
  });

  it('the skips the brain stamps on its own items have plain words', () => {
    for (const code of [
      'snapshot_copy',
      'conversation_digest',
      'chat_archive',
      'derived_mixed_unrefolded',
    ]) {
      const p = problemOf({
        error: { reason: code, hint: null },
        extraction: { state: 'skipped' },
      });
      expect(p?.tone).toBe('muted');
      expect(p?.reason).not.toMatch(/_|Could not be read|^Not read$/);
    }
  });

  it('an unknown code: "Could not be read" when it failed, a neutral "Not read" when skipped', () => {
    expect(
      problemOf({
        error: { reason: 'brand_new_code', hint: 'Ask an Admin.' },
        extraction: { state: 'failed' },
      }),
    ).toEqual({ reason: 'Could not be read', hint: 'Ask an Admin.', tone: 'error' });
    expect(
      problemOf({
        error: { reason: 'brand_new_code', hint: 'Ask an Admin.' },
        extraction: { state: 'skipped' },
      }),
    ).toEqual({ reason: 'Not read', hint: 'Ask an Admin.', tone: 'muted' });
    expect(problemOf({ error: null, extraction: { state: 'failed', reason: 'parked' } })).toEqual({
      reason: 'Its index could not be written',
      hint: null,
      tone: 'error',
    });
    expect(problemOf({ error: null, extraction: { state: 'indexed' } })).toBeNull();
  });
});
