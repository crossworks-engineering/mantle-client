/**
 * The apps Gallery (brain task f06dfc45, phase 1): every app the login
 * reads, as cards in one section per folder. Pure helpers, kept here so the
 * grouping is tested without a DOM.
 *
 * The cards come from two reads the screen already makes: the tree's A to Z
 * view (each app with the folder path it sits in, `crumbs`) and the app list
 * (each app's description, summary and tags).
 */
import type { AppTint } from '@mantle/client-types/app-nav';
import { oneOf } from '@/lib/use-persisted-state';

/** The two views of /apps. Everyone starts on the Gallery; the last one a
 *  person picks is kept for that login (Jason, 2026-12-22). */
export const APPS_VIEWS = ['gallery', 'folders'] as const;
export type AppsView = (typeof APPS_VIEWS)[number];
export const parseAppsView = oneOf(...APPS_VIEWS);

/** Per login: two people on one browser keep their own choice. */
export const appsViewKey = (loginId: string | null): string | null =>
  loginId ? `apps:view:${loginId}` : null;

/** A section shows this many cards, then "Show all N". */
export const GALLERY_SECTION_CARDS = 8;

/** What one card shows. */
export type GalleryCard = {
  id: string;
  title: string;
  icon: string | null;
  color: AppTint | null;
  /** The description, else the author's summary, else null. */
  blurb: string | null;
  tags: string[];
  updatedAt: string;
  /** The header picture's path, else null: the icon on its tint. */
  cover: string | null;
};

/** One section: a folder (its path, top-down) and its apps, by name. */
export type GallerySection = {
  /** Stable key: the folder id, or '' for apps at the top level. */
  key: string;
  /** Folder names, top-down; empty at the top level. */
  path: string[];
  cards: GalleryCard[];
};

/** A tree row as the A to Z view gives it (only what the Gallery reads). */
export type GalleryTreeRow = {
  id: string;
  title: string;
  icon: string | null;
  color: AppTint | null;
  updatedAt: string;
  crumbs: Array<{ id: string; name: string }>;
};

/** An app list row (only what the Gallery reads). */
export type GalleryListRow = {
  id: string;
  description: string | null;
  summary: string | null;
  tags: string[];
} & WithCover;

/** An app row as a brain with header pictures sends it: when the picture was
 *  set, or null. Absent from an older brain. Local until the contract pin
 *  moves. */
export type WithCover = { coverAt?: string | null };

/** The path of an app's header picture, or null when it has none. The time
 *  is in it, so a new picture shows at once. */
export const appCoverPath = (id: string, app: WithCover | undefined): string | null =>
  app?.coverAt ? `/api/apps/${id}/cover?v=${encodeURIComponent(app.coverAt)}` : null;

const byTitle = (a: { title: string }, b: { title: string }) =>
  a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });

/**
 * The sections: the top level first, then each folder by its path. A folder
 * with no app is not a section. `q` (any case) keeps the apps whose title,
 * blurb or a tag holds it; `tag` keeps the apps that carry it. `coverPath`:
 * where a header picture is read, for apps of another box.
 */
export function gallerySections(
  rows: GalleryTreeRow[],
  list: GalleryListRow[],
  filter: { q?: string; tag?: string | null } = {},
  coverPath: typeof appCoverPath = appCoverPath,
): GallerySection[] {
  const extra = new Map(list.map((r) => [r.id, r]));
  const q = filter.q?.trim().toLowerCase() ?? '';
  const sections = new Map<string, GallerySection>();
  for (const row of rows) {
    const more = extra.get(row.id);
    const card: GalleryCard = {
      id: row.id,
      title: row.title,
      icon: row.icon,
      color: row.color,
      blurb: more?.description?.trim() || more?.summary?.trim() || null,
      tags: more?.tags ?? [],
      updatedAt: row.updatedAt,
      cover: coverPath(row.id, more),
    };
    if (filter.tag && !card.tags.includes(filter.tag)) continue;
    if (q && !matches(card, q)) continue;
    const last = row.crumbs[row.crumbs.length - 1];
    const key = last ? last.id : '';
    let section = sections.get(key);
    if (!section) {
      section = { key, path: row.crumbs.map((c) => c.name), cards: [] };
      sections.set(key, section);
    }
    section.cards.push(card);
  }
  const out = [...sections.values()];
  for (const s of out) s.cards.sort(byTitle);
  return out.sort((a, b) => {
    if (a.key === '') return -1;
    if (b.key === '') return 1;
    return a.path.join('\u0000').localeCompare(b.path.join('\u0000'), undefined, {
      sensitivity: 'base',
    });
  });
}

function matches(card: GalleryCard, q: string): boolean {
  return (
    card.title.toLowerCase().includes(q) ||
    (card.blurb?.toLowerCase().includes(q) ?? false) ||
    card.tags.some((t) => t.toLowerCase().includes(q))
  );
}

/** The tags the Gallery offers as chips: the most used first, at most `max`. */
export function galleryTags(list: GalleryListRow[], max = 8): string[] {
  const counts = new Map<string, number>();
  for (const r of list) for (const t of r.tags) counts.set(t, (counts.get(t) ?? 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, max)
    .map(([t]) => t);
}
