import { describe, expect, it } from 'vitest';
import { DOCUMENT_TEST_MAX_BYTES, documentTestSizeProblem } from './document-test-limit';

/** The body the test sends for a PDF of `bytes` bytes: the file as base64
 *  in its JSON. */
const bodyBytesOf = (bytes: number) =>
  JSON.stringify({ pdfBase64: 'A'.repeat(4 * Math.ceil(bytes / 3)) }).length;

describe('the size limit of a document test', () => {
  it('a PDF at the limit fits under the 8 MB body ceiling of the route', () => {
    expect(bodyBytesOf(DOCUMENT_TEST_MAX_BYTES)).toBeLessThanOrEqual(8 * 1024 * 1024);
    // The limit is not far under the ceiling: 6 MB of PDF.
    expect(DOCUMENT_TEST_MAX_BYTES).toBeGreaterThan(5.9 * 1024 * 1024);
  });

  it('a file at the limit has no problem', () => {
    expect(documentTestSizeProblem({ name: 'scan.pdf', size: DOCUMENT_TEST_MAX_BYTES })).toBeNull();
    expect(documentTestSizeProblem({ name: 'scan.pdf', size: 0 })).toBeNull();
  });

  it('a file past the limit is refused with its size and the limit', () => {
    expect(
      documentTestSizeProblem({ name: 'scan.pdf', size: DOCUMENT_TEST_MAX_BYTES + 1 }),
    ).not.toBeNull();
    expect(documentTestSizeProblem({ name: 'book.pdf', size: 260 * 1024 * 1024 })).toBe(
      'book.pdf is 260 MB. The test takes a PDF of up to 6.0 MB.',
    );
  });
});
