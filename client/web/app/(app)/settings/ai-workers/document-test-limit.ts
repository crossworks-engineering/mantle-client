/**
 * The size limit of the PDF a document or Scan reader test may send.
 *
 * The test sends the file as base64 in one JSON body
 * (POST /api/ai-workers/:id/test/document). The brain refuses a body past
 * the JSON ceiling of that route with a 413 (mantle,
 * server/web/lib/body-limit.ts, JSON_BODY_CEILING_BYTES: 8 MB). A browser
 * can go on sending a refused body for minutes, so a file that cannot fit
 * is refused here, before it is read.
 */
import { formatBytes } from '@/lib/upload-progress';

/** The brain's ceiling for the body of the test route. */
const TEST_BODY_CEILING_BYTES = 8 * 1024 * 1024;

/** The room kept for the JSON around the base64 text. */
const JSON_FRAMING_BYTES = 1024;

/** The largest PDF the test can send: base64 takes 4 bytes for each 3. */
export const DOCUMENT_TEST_MAX_BYTES =
  Math.floor((TEST_BODY_CEILING_BYTES - JSON_FRAMING_BYTES) / 4) * 3;

/** What to tell the operator about a picked file the test cannot send, or
 *  null when the file fits. */
export function documentTestSizeProblem(file: { name: string; size: number }): string | null {
  if (file.size <= DOCUMENT_TEST_MAX_BYTES) return null;
  return `${file.name} is ${formatBytes(file.size)}. The test takes a PDF under ${Math.ceil(DOCUMENT_TEST_MAX_BYTES / (1024 * 1024))} MB.`;
}
