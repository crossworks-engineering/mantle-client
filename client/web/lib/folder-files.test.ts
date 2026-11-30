import { describe, expect, it } from 'vitest';
import {
  findInFolder,
  folderFilesUrl,
  nextFolderCursor,
  type FolderFilesPage,
} from './folder-files';

type Row = { filename: string };

/** A folder served in pages; the URLs it was asked for. */
function pages(list: FolderFilesPage<Row>[]) {
  const asked: string[] = [];
  const fetchPage = async (url: string) => {
    asked.push(url);
    const cursor = new URL(url, 'http://x').searchParams.get('cursor');
    return list[cursor ? Number(cursor) : 0]!;
  };
  return { asked, fetchPage };
}

describe('folder file list in pages (T4)', () => {
  it('the URL carries the folder, the limit and the cursor', () => {
    expect(folderFilesUrl('files.a b', 500)).toBe('/api/files/files?parent=files.a+b&limit=500');
    expect(folderFilesUrl('files', 200, 'xyz')).toBe(
      '/api/files/files?parent=files&limit=200&cursor=xyz',
    );
  });

  it('a null or a missing nextCursor is the last page', () => {
    expect(nextFolderCursor({ files: [], nextCursor: null })).toBeUndefined();
    expect(nextFolderCursor({ files: [] })).toBeUndefined();
    expect(nextFolderCursor({ files: [], nextCursor: 'c' })).toBe('c');
  });

  it('the name check reads page 2 when the name is not on page 1', async () => {
    const { asked, fetchPage } = pages([
      { files: [{ filename: 'a.txt' }], nextCursor: '1' },
      { files: [{ filename: 'b.txt' }], nextCursor: null },
    ]);
    const hit = await findInFolder<Row>('files', (f) => f.filename === 'b.txt', 1000, fetchPage);
    expect(hit).toEqual({ filename: 'b.txt' });
    expect(asked).toEqual([
      '/api/files/files?parent=files&limit=1000',
      '/api/files/files?parent=files&limit=1000&cursor=1',
    ]);
  });

  it('it stops at the first page that holds the name', async () => {
    const { asked, fetchPage } = pages([
      { files: [{ filename: 'a.txt' }], nextCursor: '1' },
      { files: [{ filename: 'b.txt' }], nextCursor: null },
    ]);
    await findInFolder<Row>('files', (f) => f.filename === 'a.txt', 1000, fetchPage);
    expect(asked).toHaveLength(1);
  });

  it('null when no page holds the name; one answer with no nextCursor is the whole folder', async () => {
    const { asked, fetchPage } = pages([{ files: [{ filename: 'a.txt' }] }]);
    expect(await findInFolder<Row>('files', (f) => f.filename === 'z', 1000, fetchPage)).toBeNull();
    expect(asked).toHaveLength(1);
  });
});
