/**
 * The Bulletin board's answers (the brain's GET /api/bulletin and
 * GET /api/bulletin/items/<id>), and how a card opens. An edition feature:
 * its routes are the edition's, on an edition box whose `bulletin` switch is
 * on (lib/edition-features.ts), so the shapes are not in the published
 * client types.
 */
import type { ComponentProps } from 'react';
import type { PageOutline } from '@mantle/web-ui/page-outline';

export type BulletinKind = 'page' | 'present' | 'link';

export type BulletinCard = {
  id: string;
  title: string;
  type: string | null;
  date: string | null;
  summary: string | null;
  cover: string | null;
  pinned: boolean;
  kind: BulletinKind;
  url: string;
};

export type BulletinBoard =
  | { state: 'unset' }
  | { state: 'down'; source: string; reason: string }
  | { state: 'ok'; source: string; cards: BulletinCard[] };

export type BulletinPage = {
  kind: 'page';
  id: string;
  title: string;
  icon: string | null;
  width: 'narrow' | 'wide';
  /** Cleaned on the brain by an allow list: safe to show as is. */
  html: string;
  /** The page outline's entries (@mantle/content-core page-toc). */
  toc: ComponentProps<typeof PageOutline>['entries'];
  url: string;
};

/** What a click on a card does: read a page here, or open its public link
 *  in a new tab. A present opens in a new tab because the source box allows
 *  no other site to frame its canvas, and this app frames only its own
 *  brain (lib/csp.ts frame-src). */
export function bulletinOpen(
  card: Pick<BulletinCard, 'id' | 'kind' | 'url'>,
): { inApp: true; href: string } | { inApp: false; href: string } {
  if (card.kind === 'page')
    return { inApp: true, href: `/bulletin?item=${encodeURIComponent(card.id)}` };
  return { inApp: false, href: card.url };
}

/** The board's notice, or null when it has cards to show. */
export function bulletinNotice(board: BulletinBoard): string | null {
  if (board.state === 'unset') {
    return 'No bulletin feed is set for this box yet. An Admin sets the feed link below, or with the bulletin_feed tool.';
  }
  if (board.state === 'down') {
    return `The bulletin could not be read from ${board.source}. ${board.reason} Try again later.`;
  }
  if (board.cards.length === 0) return 'The bulletin has no items yet.';
  return null;
}
