/**
 * A workspace's Bulletin (mantle docs/bulletin.md): the shapes the brain
 * answers, and how a board falls into place. No DOM, no fetch.
 *
 *  - GET /api/bulletin                 the workspaces with a board
 *  - GET /api/bulletin?workspace=<id>  one board
 *  - PUT /api/bulletin                 change one (a Moderator)
 *
 * A shared workspace's board is the same shape, read from its own box with
 * the `bulletin_read` tool (lib/shared-boxes.ts). The shapes are not in the
 * published client types.
 */
import type { AppTint } from '@mantle/client-types/app-nav';

/** What a card may be called, in the order the screens list them, each with
 *  its colour. */
export const BULLETIN_TINTS = {
  News: 'blue',
  Training: 'green',
  Update: 'violet',
  Presentation: 'red',
  Procedure: 'amber',
  Lesson: 'teal',
} as const satisfies Record<string, AppTint>;
export type BulletinLabel = keyof typeof BULLETIN_TINTS;
export const BULLETIN_LABELS = Object.keys(BULLETIN_TINTS) as BulletinLabel[];

/** The items a card may name. */
export type BulletinKind = 'page' | 'note' | 'file' | 'present';
const KINDS: readonly string[] = ['page', 'note', 'file', 'present'] satisfies BulletinKind[];
export const isBulletinKind = (kind: string): kind is BulletinKind => KINDS.includes(kind);

/** How long a card stays, in days; 0: until it is taken off. */
export const BULLETIN_DAYS = [
  { days: 30, label: '30 days' },
  { days: 90, label: '90 days' },
  { days: 365, label: '1 year' },
  { days: 0, label: 'Until removed' },
] as const;

export type BulletinCard = {
  /** The item. */
  id: string;
  kind: BulletinKind;
  title: string;
  /** The card's own words, else the item's summary. */
  summary: string;
  label: BulletinLabel | null;
  pinned: boolean;
  /** Only a Moderator sees it. */
  draft: boolean;
  /** When it was put up (ISO). */
  at: string;
  /** The id of an image file. */
  cover: string | null;
  mime: string | null;
};

export type BulletinSettings = {
  /** Off, only a Moderator sees the board. */
  on: boolean;
  /** '' is the workspace's own name. */
  title: string;
  intro: string;
  hidden: BulletinLabel[];
  order: 'pinned' | 'newest';
  /** The item that leads; null: the first of the order. */
  lead: string | null;
  days: number;
};

export type BulletinBoard = {
  workspace: { id: string; name: string };
  on: boolean;
  title: string;
  intro: string;
  moderator: boolean;
  /** The lead first, then in order. */
  cards: BulletinCard[];
  /** A Moderator's. */
  settings?: BulletinSettings;
};

export type BulletinEntry = { id: string; name: string; on: boolean; moderator: boolean };

const HREF = '/bulletin';

/** Whether the menu and the search palette offer `href`: any other screen,
 *  or the Bulletin once a workspace of the login has turned it on. */
export function bulletinOffered(href: string, shown: boolean): boolean {
  return shown || href !== HREF;
}

/** The menu without the Bulletin while no workspace of the login shows one. */
export function withBulletin<G extends { items: { href: string }[] }>(
  groups: readonly G[],
  shown: boolean,
): G[] {
  return groups.map((g) => ({
    ...g,
    items: g.items.filter((i) => bulletinOffered(i.href, shown)),
  }));
}

/** The body of PUT /api/bulletin. */
export type BulletinChange = Partial<BulletinSettings> & {
  workspace: string;
  card?: { id: string; remove?: boolean } & Partial<
    Pick<BulletinCard, 'label' | 'summary' | 'pinned' | 'draft'>
  >;
};

/** The board to open: the one the address names, else the current
 *  workspace's, else the first that is on, else the first. */
export function boardToOpen(
  boards: readonly BulletinEntry[],
  asked: string | null,
  current: string | null,
): BulletinEntry | undefined {
  return (
    boards.find((b) => b.id === asked) ??
    boards.find((b) => b.id === current) ??
    boards.find((b) => b.on) ??
    boards[0]
  );
}

/** The most cards a board holds, as the brain keeps it. */
const MAX_CARDS = 60;
const UUID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const isId = (v: unknown): v is string => typeof v === 'string' && UUID_RE.test(v);

/** Another box's answer as a board; null when it is not one. Checked, since
 *  another box wrote it: a card this client cannot show is left out, an id
 *  is a UUID (links are made of it), and a board has no more than its most. */
export function sharedBoardOf(answer: unknown): BulletinBoard | null {
  const b = answer as Partial<BulletinBoard> | null | undefined;
  if (!Array.isArray(b?.cards) || !texts(b.title, b.intro, b.workspace?.name)) return null;
  return {
    ...(b as BulletinBoard),
    cards: (b.cards as unknown[])
      .filter((v): v is BulletinCard => {
        const c = v as Partial<BulletinCard> | null;
        return (
          !!c && isId(c.id) && texts(c.title, c.summary, c.at, c.kind) && isBulletinKind(c.kind!)
        );
      })
      .slice(0, MAX_CARDS)
      .map((c) => ({
        ...c,
        label: BULLETIN_LABELS.find((l) => l === c.label) ?? null,
        cover: isId(c.cover) ? c.cover : null,
        mime: typeof c.mime === 'string' ? c.mime : null,
        draft: false,
      })),
  };
}
const texts = (...values: unknown[]) => values.every((v) => typeof v === 'string');

/** Where a card's item opens on this box. */
export function bulletinHref({ kind, id }: Pick<BulletinCard, 'kind' | 'id'>): string {
  if (kind === 'file') return `/files?file=${id}`;
  return kind === 'present' ? `/present/${id}` : `/${kind}s/${id}`;
}

// ── How a board falls into place ────────────────────────────────────────────

/** The types a board's cards carry, in the list's order. */
export function labelsOf(cards: readonly BulletinCard[]): BulletinLabel[] {
  return BULLETIN_LABELS.filter((l) => cards.some((c) => c.label === l));
}

/** The type buttons: only where a choice helps. */
export function showsFilter(cards: readonly BulletinCard[]): boolean {
  return labelsOf(cards).length > 1 && cards.length > 4;
}

/** The most cards beside the lead, and the fewest pictures that make a row
 *  of picture cards. */
const BESIDE = 3;
const PICTURE_ROW = 3;

export type BoardLayout = {
  lead: BulletinCard | null;
  /** Beside the lead. */
  beside: BulletinCard[];
  /** Under it: cards with a picture, when enough of them fill a row... */
  pictures: BulletinCard[];
  /** ...and every other card, in a list. */
  list: BulletinCard[];
  /** Whether the cards name their type: not when all are of one. */
  labels: boolean;
};

/**
 * The places of the cards, so a board reads well with one item or sixty,
 * with pictures or none. `cards` come in the board's order, the lead first.
 */
export function boardLayout(cards: readonly BulletinCard[], labels: boolean): BoardLayout {
  const [lead = null, ...others] = cards;
  const more = others.slice(BESIDE);
  const withPicture = more.filter((c) => c.cover !== null);
  const pictures = withPicture.length >= PICTURE_ROW ? withPicture : [];
  return {
    lead,
    beside: others.slice(0, BESIDE),
    pictures,
    list: more.filter((c) => !pictures.includes(c)),
    labels,
  };
}
