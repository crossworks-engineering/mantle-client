/**
 * Page history on the client (brain migration 0417, docs/pages.md
 * "History"): the shapes of the history routes, the sheet's rows, and what
 * each refusal says. Free of React so it can be unit-tested.
 *
 * A page keeps the doc each commit (Publish) replaced. Reading the list and
 * a version is for whoever reads the page; restore only when the brain says
 * `mayRestore` (whoever may edit the page). A restore puts the version in
 * the DRAFT: the author reviews it and publishes. The brain checks again.
 */
import { ApiError } from '@mantle/web-ui/api-fetch';
import { actorLabel } from './file-history';

/** One kept doc, newest first in a list. */
export type PageVersion = {
  id: string;
  /** v1, v2 ... per page, never reused. */
  seq: number;
  /** The page's version number while this doc was the published one. */
  pageVersion: number | null;
  /** When this doc stopped being the published one (ISO). */
  createdAt: string;
  /** Who published the doc that replaced it. */
  actor: string;
  actorLoginId: string | null;
};

export type PageHistoryResponse = { versions: PageVersion[]; mayRestore: boolean };
export type PageVersionResponse = {
  version: PageVersion;
  doc: Record<string, unknown>;
  text: string;
};
export type PageRestoreResponse = { restored: PageVersion; draftRev: number };

export const pageHistoryPath = (pageId: string) => `/api/pages/${pageId}/history`;
export const pageVersionPath = (pageId: string, versionId: string) =>
  `${pageHistoryPath(pageId)}/${versionId}`;
export const pageRestorePath = (pageId: string, versionId: string) =>
  `${pageVersionPath(pageId, versionId)}/restore`;

/** The history query's key, under the page's own ['pages', id] key, so a
 *  publish's refresh asks it again too. */
export const pageHistoryKey = (pageId: string) => ['pages', pageId, 'history'] as const;
export const pageVersionKey = (pageId: string, versionId: string) =>
  ['pages', pageId, 'history', versionId] as const;

/** One line of the sheet. */
export type PageHistoryRow = {
  key: string;
  /** "Live" or "v3". */
  label: string;
  /** The version, or null for the live page. */
  version: PageVersion | null;
  /** What happened, in words: "Replaced by you". */
  title: string;
  /** When (ISO), or null when not known. */
  at: string | null;
};

/** The sheet's rows: the live page first, then its versions newest first. */
export function pageHistoryRows(
  page: { updatedAt?: string | null },
  versions: readonly PageVersion[],
): PageHistoryRow[] {
  const live: PageHistoryRow = {
    key: 'live',
    label: 'Live',
    version: null,
    title: 'The published page',
    at: page.updatedAt ?? null,
  };
  const rows = [...versions]
    .sort((a, b) => b.seq - a.seq)
    .map<PageHistoryRow>((v) => ({
      key: v.id,
      label: `v${v.seq}`,
      version: v,
      title: `Replaced by ${actorLabel(v.actor)}`,
      at: v.createdAt,
    }));
  return [live, ...rows];
}

export const PAGE_HISTORY_EMPTY =
  'No earlier versions yet. Each time the page is published, the version it replaces is kept here.';
export const PAGE_HISTORY_GONE = 'This page is gone, or you cannot read it.';

/** Why the list or a version could not be read. */
export function pageHistoryLoadError(err: unknown): string {
  if (err instanceof ApiError && err.status === 404) return PAGE_HISTORY_GONE;
  return err instanceof Error && err.message ? err.message : 'Could not load the history.';
}

/** A restore refused because the page holds a draft (409 reason 'draft'). */
export function isDraftInTheWay(err: unknown): boolean {
  if (!(err instanceof ApiError) || err.status !== 409) return false;
  return err.body?.reason === 'draft';
}

/** Why a restore was refused, in the person's words. */
export function pageRestoreError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 403) return 'You can see this history but cannot edit the page.';
    if (err.status === 404) return 'That version is gone. The list is up to date now.';
    if (err.message) return err.message;
  }
  return 'Could not restore the version.';
}

/** The confirm of a restore over a draft. */
export function replaceDraftConfirm(seq: number): { title: string; body: string } {
  return {
    title: `Replace your draft with v${seq}?`,
    body: `The page has unpublished changes. Restoring v${seq} replaces them. The live page does not change until you publish.`,
  };
}

/** The toast after a restore. */
export function restoredLine(seq: number): string {
  return `v${seq} is in your draft. Review it, then Publish to make it live.`;
}
