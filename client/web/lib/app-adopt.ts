/**
 * Adopt an app of a shared workspace (mantle docs/federation.md, "Adopt an
 * app"; brain task f06dfc45, phase 3): a copy of its published code becomes
 * an app here. No DOM.
 *
 *  - GET  /api/shared/:box/apps/:id?from=<ws there>   what it is and needs
 *  - POST /api/shared/:box/apps/:id?ws=<ws here>      { from, title } adopts it
 *  - POST /api/apps/:id/source-update                 its newest version, into the draft
 *
 * The shapes are local until the contract pin moves past them.
 */
import { ApiError, apiFetch, apiSend, apiUrl, withAuth } from '@mantle/web-ui/api-fetch';
import type { AppTint } from '@mantle/client-types/app-nav';
import type { ShellWorkspace } from '@/lib/workspaces';
import type { GalleryListRow, GalleryTreeRow } from '@/lib/apps-gallery';
import { sharedFilePath, type SharedRef } from '@/lib/shared-boxes';

/** Where an adopted app came from. */
export type AppAdoptedFrom = {
  peerId: string;
  /** The box's name when the app was adopted. */
  box: string;
  appId: string;
  ws?: string;
  version: number;
  at: string;
};

/** What an app's detail carries about it. Absent from an older brain. */
export type WithAdopted = {
  adoptedFrom?: AppAdoptedFrom | null;
  /** The source's version that waits in the draft. */
  adoptedNextVersion?: number | null;
  guide?: AppGuide | null;
};

/** The Page or the Present that explains an app. It opens by its own access. */
export type AppGuide = { id: string; kind: 'page' | 'present'; title: string };

export type SharedAppPreview = {
  id: string;
  title: string;
  description: string | null;
  icon: string | null;
  color: AppTint | null;
  tags: string[];
  coverAt: string | null;
  /** The picture an older brain keeps apart from the header. */
  previewAt?: string | null;
  /** Absent from an older brain. */
  guide?: AppGuide | null;
  published: boolean;
  version: number;
  hasData: boolean;
  tools: { here: string[]; missing: string[] };
};

/** The code is in the app's draft: it runs for no one until a publish. */
export type AdoptAppResponse = {
  id: string;
  title: string;
  buildOk: boolean | null;
  /** The tools the app has already, which the new code runs with. */
  heldToolSlugs: string[];
  requestedToolSlugs: string[];
  droppedToolSlugs: string[];
};

/** An app on a linked box, and the shared workspace it is read from. */
export type SharedAppRef = { peerId: string; appId: string; ws?: string };

const sharedAppPath = ({ peerId, appId }: SharedAppRef) =>
  `/api/shared/${peerId}/apps/${encodeURIComponent(appId)}`;

/** The app as its box has it now. A box that does not answer costs its time
 *  out, so the person asks again, not the query. */
export const sharedAppQuery = (ref: SharedAppRef) => ({
  queryKey: ['shared', ref.peerId, ref.ws ?? null, 'app', ref.appId],
  queryFn: () =>
    apiFetch<SharedAppPreview>(
      `${sharedAppPath(ref)}${ref.ws ? `?from=${encodeURIComponent(ref.ws)}` : ''}`,
    ),
  retry: false as const,
});

/** The app's picture on its box. The time is in the path, so a new picture
 *  shows at once. */
export function sharedAppPicture(
  at: SharedRef,
  id: string,
  part: 'cover' | 'preview',
  set?: string | null,
): string | null {
  return set ? `${sharedFilePath(at, id, part)}&at=${encodeURIComponent(set)}` : null;
}

/** What a preview shows: the data on the app's own box, read only, or none. */
export type SharedAppData = 'source' | 'empty';

/**
 * The `apiBase` and `fetcher` of an AppSandbox that runs a shared app before
 * anyone installs it (mantle docs/federation.md, "Preview it first"). It has
 * no tools: such a call is answered here. `onTicket`: what the preview shows,
 * or why it did not start.
 */
export function sharedAppSandboxProps(
  ref: SharedAppRef,
  onTicket: (told: { data: SharedAppData } | { error: string }) => void,
): { apiBase: string; fetcher: (input: string, init?: RequestInit) => Promise<Response> } {
  const apiBase = apiUrl(sharedAppPath(ref));
  return {
    apiBase,
    fetcher: async (input, init) => {
      if (input === `${apiBase}/tool-broker`) {
        return Response.json({ ok: false, error: 'Tools are off in a preview.' });
      }
      if (input !== `${apiBase}/frame-ticket`) return fetch(input, withAuth(init));
      const from = ref.ws ? `?from=${encodeURIComponent(ref.ws)}` : '';
      const res = await fetch(`${input}${from}`, withAuth(init));
      const body = (await res
        .clone()
        .json()
        .catch(() => ({}))) as { data?: unknown; error?: unknown };
      if (res.ok) onTicket({ data: body.data === 'source' ? 'source' : 'empty' });
      else {
        onTicket({
          error: typeof body.error === 'string' ? body.error : 'The preview did not start.',
        });
      }
      return res;
    },
  };
}

/** Make the copy. `ws`: the workspace here it lands in. */
export const adoptApp = (ref: SharedAppRef, title: string, ws: string | null) =>
  apiSend<AdoptAppResponse>(
    `${sharedAppPath(ref)}${ws ? `?ws=${encodeURIComponent(ws)}` : ''}`,
    'POST',
    { ...(ref.ws ? { from: ref.ws } : {}), ...(title.trim() ? { title: title.trim() } : {}) },
  );

/** The workspaces a copy may land in: those the login moderates. The first
 *  is the pick: the switcher's, else its own private one. */
export function adoptTargets(
  workspaces: readonly ShellWorkspace[],
  current: string | null,
): ShellWorkspace[] {
  const rank = (w: ShellWorkspace) => (w.id === current ? 0 : w.private ? 1 : 2);
  return workspaces
    .filter((w) => w.moderator || w.private)
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** What an update asks before it goes on. */
export type UpdateQuestion =
  { reason: 'draft' } | { reason: 'schema'; schema: { sql: string; hash: string } };
export type UpdateAnswers = { discardDraft?: boolean; schemaHash?: string };

/** Take the source's newest version into the draft; a question when the
 *  person must say yes to something first. */
export async function updateFromSource(
  id: string,
  answers: UpdateAnswers,
): Promise<{ done: AdoptAppResponse } | { ask: UpdateQuestion }> {
  try {
    return {
      done: await apiSend<AdoptAppResponse>(`/api/apps/${id}/source-update`, 'POST', answers),
    };
  } catch (err) {
    const ask = questionOf(err);
    if (ask) return { ask };
    throw err;
  }
}

function questionOf(err: unknown): UpdateQuestion | null {
  if (!(err instanceof ApiError) || err.status !== 409) return null;
  if (err.body?.reason === 'draft') return { reason: 'draft' };
  const schema = err.body?.schema as { sql?: unknown; hash?: unknown } | undefined;
  return err.body?.reason === 'schema' &&
    typeof schema?.sql === 'string' &&
    typeof schema.hash === 'string'
    ? { reason: 'schema', schema: { sql: schema.sql, hash: schema.hash } }
    : null;
}

/** Whether the source has a version that neither the live copy nor its draft
 *  holds. */
export const hasNewerVersion = (app: WithAdopted, source: { version: number }): boolean =>
  !!app.adoptedFrom && source.version !== (app.adoptedNextVersion ?? app.adoptedFrom.version);

/** A row of a linked box's `app_list`. */
export type SharedAppRow = {
  id: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  color?: AppTint | null;
  tags?: string[];
  /** Its folder there, from the top: 'Work / Reports'. */
  folder?: string | null;
  coverAt?: string | null;
  hasBuild?: boolean;
  updatedAt: string;
};

/** The published apps of a shared workspace, as the Gallery reads its own. */
export function sharedAppRows(apps: readonly SharedAppRow[]): {
  rows: GalleryTreeRow[];
  list: GalleryListRow[];
} {
  const live = apps.filter((a) => a.hasBuild !== false);
  return {
    rows: live.map((a) => ({
      id: a.id,
      title: a.name,
      icon: a.icon ?? null,
      color: a.color ?? null,
      updatedAt: a.updatedAt,
      crumbs: a.folder ? a.folder.split(' / ').map((name) => ({ id: a.folder!, name })) : [],
    })),
    list: live.map((a) => ({
      id: a.id,
      description: a.description ?? null,
      summary: null,
      tags: a.tags ?? [],
      coverAt: a.coverAt ?? null,
    })),
  };
}
