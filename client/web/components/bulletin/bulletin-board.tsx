'use client';

import { useState, type ReactNode } from 'react';
import Link from 'next/link';
import { Lock } from 'lucide-react';
import { Badge } from '@mantle/web-ui/ui/badge';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import { describeFile } from '@mantle/web-ui/lib/mime-label';
import { formatDayMonthYear } from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';
import { TINT_CLASSES } from '@/components/app-nav/app-tile';
import {
  BULLETIN_TINTS,
  boardLayout,
  labelsOf,
  showsFilter,
  type BulletinCard,
  type BulletinLabel,
} from '@/lib/bulletin';
import { KIND_ICONS, KIND_TINT } from '@/lib/kind-look';

/** What differs between a board of this box and one another box shares. */
export type BoardSource = {
  /** Where a card's item opens. */
  open: (card: BulletinCard) => { href: string; newTab?: boolean };
  /** An image file's bytes: small for a card, whole for the lead. */
  picture: (fileId: string, part: 'thumb' | 'raw') => string;
  /** A Moderator's menu on a card. */
  menu?: (card: BulletinCard) => ReactNode;
};

const ALL = 'all';

/**
 * A workspace's Bulletin, its own and another box's alike. Every size goes
 * by the board's own width (container queries), so it reads the same beside
 * an open sidebar or panel. Where each card goes is `boardLayout`
 * (lib/bulletin.ts).
 */
export function BulletinBoardView({
  kicker,
  title,
  intro,
  cards,
  readOnly = false,
  actions,
  empty,
  ...source
}: BoardSource & {
  /** The line over the title. */
  kicker: ReactNode;
  title: string;
  intro: string;
  cards: BulletinCard[];
  readOnly?: boolean;
  /** Right of the title. */
  actions?: ReactNode;
  /** In place of the cards, when there are none. */
  empty?: ReactNode;
}) {
  const [picked, setPicked] = useState<string>(ALL);
  const types = labelsOf(cards);
  const only = types.find((t) => t === picked);
  const board = boardLayout(only ? cards.filter((c) => c.label === only) : cards, types.length > 1);
  const { lead, beside, pictures, list } = board;
  const place = { ...source, labels: board.labels };

  return (
    // On the card colour, as a page is read: no backdrop shows through.
    <div className="h-full overflow-y-auto bg-card text-card-foreground scrollbar-thin">
      <div className="@container mx-auto w-full max-w-6xl px-4 py-8 sm:px-6">
        <header className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <div className="min-w-0 flex-1 basis-72">
            <div className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {kicker}
            </div>
            <h1 className="mt-1 text-3xl font-bold leading-tight tracking-tight break-words">
              {title}
            </h1>
            {intro && <p className="mt-2 max-w-2xl text-pretty text-muted-foreground">{intro}</p>}
          </div>
          {cards.length > 0 && (
            <span className="text-sm text-muted-foreground">
              {cards.length === 1 ? '1 item' : `${cards.length} items`}
            </span>
          )}
          {readOnly && (
            <Badge variant="outline" className="gap-1.5">
              <Lock className="size-3" aria-hidden />
              Read only
            </Badge>
          )}
          {actions}
        </header>

        {showsFilter(cards) && (
          <ToggleGroup
            type="single"
            size="sm"
            variant="outline"
            spacing={2}
            value={only ?? ALL}
            onValueChange={(v) => setPicked(v || ALL)}
            aria-label="Show a type"
            className="mt-4 flex-wrap justify-start"
          >
            {[ALL, ...types].map((t) => (
              <ToggleGroupItem key={t} value={t} className="rounded-full px-3">
                {t === ALL ? 'All' : t}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}

        {!lead ? (
          empty
        ) : (
          <>
            <div
              className={cn(
                'mt-6 grid gap-x-8 gap-y-6 border-t-2 border-foreground pt-5',
                beside.length > 0 && '@3xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]',
              )}
            >
              <LeadCard key={lead.id} card={lead} {...place} />
              {beside.length > 0 && (
                <section>
                  <BoardHeading>
                    {pictures.length + list.length > 0 ? 'Also new' : 'Also on the board'}
                  </BoardHeading>
                  <ul>
                    {beside.map((c) => (
                      <BesideCard key={c.id} card={c} {...place} />
                    ))}
                  </ul>
                </section>
              )}
            </div>
            {pictures.length + list.length > 0 && (
              <section className="mt-8 space-y-3">
                <BoardHeading>More on the board</BoardHeading>
                {pictures.length > 0 && (
                  <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(15.5rem,100%),1fr))] gap-4">
                    {pictures.map((c) => (
                      <PictureCard key={c.id} card={c} {...place} />
                    ))}
                  </ul>
                )}
                {list.length > 0 && (
                  <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(20rem,100%),1fr))] gap-x-8">
                    {list.map((c) => (
                      <ListedCard key={c.id} card={c} {...place} />
                    ))}
                  </ul>
                )}
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}

type CardProps = BoardSource & { card: BulletinCard; labels: boolean };

const BoardHeading = ({ children }: { children: ReactNode }) => (
  <h2 className="mb-2 text-xs font-bold uppercase tracking-wider">{children}</h2>
);

const tint = (label: BulletinLabel | null) =>
  label ? TINT_CLASSES[BULLETIN_TINTS[label]] : 'bg-muted text-muted-foreground';

/** The kind as the icons and their colours name it (lib/kind-look.ts). */
const TREE_KIND = {
  page: 'pages',
  note: 'notes',
  file: 'files',
  present: 'present',
} as const;

/** What the item is, in one word. */
function kindName({ kind, mime, title }: BulletinCard): string {
  if (kind === 'file') return describeFile(mime, title).label;
  return { page: 'Page', note: 'Note', present: 'Present' }[kind];
}

/** The card's title: its link covers the whole card, and the card's menu
 *  sits over it. */
function CardTitle({
  card,
  open,
  className,
  as: As = 'h3',
}: Pick<CardProps, 'card' | 'open'> & { className: string; as?: 'h2' | 'h3' }) {
  const { href, newTab } = open(card);
  const cover =
    'outline-none after:absolute after:inset-0 after:rounded-lg focus-visible:after:ring-2 focus-visible:after:ring-ring group-hover:underline';
  return (
    <As className={cn('break-words', className)}>
      {newTab ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className={cover}>
          {card.title || 'Untitled'}
        </a>
      ) : (
        <Link href={href} className={cover}>
          {card.title || 'Untitled'}
        </Link>
      )}
    </As>
  );
}

/** Type, date and kind, with the card's menu at the end. */
function CardMeta({ card, labels, menu }: Pick<CardProps, 'card' | 'labels' | 'menu'>) {
  return (
    <div className="flex min-h-6 items-start gap-2">
      <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 pt-0.5 text-xs text-muted-foreground">
        {card.draft && <Badge variant="outline">Draft</Badge>}
        {card.pinned && <span className="font-semibold text-foreground">Pinned</span>}
        {labels && card.label && (
          <span
            className={cn(
              'rounded-full px-2 py-0.5 font-semibold',
              tint(card.label),
              'text-foreground',
            )}
          >
            {card.label}
          </span>
        )}
        <span>{formatDayMonthYear(card.at)}</span>
        <span>{kindName(card)}</span>
      </div>
      {menu && <div className="relative z-10 -my-1">{menu(card)}</div>}
    </div>
  );
}

/** The `img` of a card's picture; null when it has none, or it did not load. */
function useCover({ card, picture }: CardProps, part: 'thumb' | 'raw') {
  const [failed, setFailed] = useState<string | null>(null);
  if (!card.cover || card.cover === failed) return null;
  return {
    src: picture(card.cover, part),
    alt: '',
    loading: 'lazy' as const,
    onError: () => setFailed(card.cover),
  };
}

const Picture = ({ className, ...props }: React.ComponentProps<'img'>) => (
  // eslint-disable-next-line @next/next/no-img-element -- bytes of the brain, signed with the asset token
  <img {...props} className={cn('bg-muted object-cover', className)} />
);

/** The lead: its picture beside the words, or the words on a tinted panel. */
function LeadCard(props: CardProps) {
  const { card } = props;
  const cover = useCover(props, 'raw');
  return (
    <article className="@container group relative">
      <div className="flex h-full flex-col gap-5 @2xl:flex-row @2xl:gap-7">
        {cover && (
          <Picture
            {...cover}
            className="max-h-96 min-h-60 w-full rounded-xl bg-muted object-cover @2xl:w-3/5"
          />
        )}
        <div
          className={cn(
            'flex min-w-0 flex-1 flex-col justify-center gap-3',
            !cover && 'rounded-xl bg-muted p-6 @lg:p-8',
          )}
        >
          <CardMeta {...props} />
          <CardTitle
            {...props}
            as="h2"
            className="line-clamp-3 text-2xl font-bold leading-tight tracking-tight @3xl:text-3xl"
          />
          {card.summary && (
            <p className="line-clamp-4 break-words text-muted-foreground">{card.summary}</p>
          )}
        </div>
      </div>
    </article>
  );
}

/** Beside the lead: a small square and two lines. */
function BesideCard(props: CardProps) {
  const { card } = props;
  const KindIcon = KIND_ICONS[TREE_KIND[card.kind]];
  const cover = useCover(props, 'thumb');
  return (
    <li className="group relative flex gap-3.5 border-t border-border py-3.5">
      {cover ? (
        <Picture {...cover} className="size-14 shrink-0 rounded-lg" />
      ) : (
        <span
          aria-hidden
          className={cn(
            'flex size-14 shrink-0 items-center justify-center rounded-lg text-lg font-bold',
            card.label ? tint(card.label) : TINT_CLASSES[KIND_TINT[TREE_KIND[card.kind]]],
          )}
        >
          {card.label ? card.label.charAt(0) : <KindIcon className="size-6" />}
        </span>
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <CardMeta {...props} />
        <CardTitle {...props} className="line-clamp-2 text-sm font-semibold leading-snug" />
      </div>
    </li>
  );
}

function PictureCard(props: CardProps) {
  const { card } = props;
  const cover = useCover(props, 'thumb');
  return (
    <li className="group relative flex flex-col rounded-lg border border-border">
      {cover ? (
        <Picture {...cover} className="aspect-2/1 w-full rounded-t-lg" />
      ) : (
        <span aria-hidden className={cn('aspect-2/1 w-full rounded-t-lg', tint(card.label))} />
      )}
      <div className="flex flex-1 flex-col gap-2 p-4">
        <CardMeta {...props} />
        <CardTitle {...props} className="line-clamp-3 font-semibold leading-snug" />
        <CardSummary>{card.summary}</CardSummary>
      </div>
    </li>
  );
}

function ListedCard(props: CardProps) {
  const { card } = props;
  const cover = useCover(props, 'thumb');
  return (
    <li className="group relative flex items-start gap-4 border-t border-border py-3.5">
      <div className="min-w-0 flex-1 space-y-1.5">
        <CardMeta {...props} />
        <CardTitle {...props} className="line-clamp-2 font-semibold leading-snug" />
        <CardSummary>{card.summary}</CardSummary>
      </div>
      {cover && <Picture {...cover} className="h-18 w-24 shrink-0 rounded-lg" />}
    </li>
  );
}

const CardSummary = ({ children }: { children: string }) =>
  children ? (
    <p className="line-clamp-2 break-words text-sm text-muted-foreground">{children}</p>
  ) : null;
