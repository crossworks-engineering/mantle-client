import { useQuery } from '@tanstack/react-query';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { BulletinBoardView } from '@/components/bulletin/bulletin-board';
import { sharedQuery } from '@/components/shared/shared-queries';
import { sharedBoardOf, type BulletinBoard, type BulletinCard } from '@/lib/bulletin';
import {
  BULLETIN_TAB,
  boxBase,
  sharedFilePath,
  sharedHref,
  type SharedRef,
  type SharedTab,
} from '@/lib/shared-boxes';
import { useEditionFeatures } from '@/lib/use-edition-features';
import type { SharedView } from './shared-client';

/** The workspace's own Bulletin, live from its box, where both boxes have
 *  the `atlas` switch. A box without it refuses the read: no Bulletin. */
export function useSharedBulletin(at: SharedRef) {
  const on = useEditionFeatures().has('atlas');
  return useQuery({
    ...sharedQuery<unknown>(at, 'bulletin_read', { workspace: at.ws }),
    enabled: on,
    select: sharedBoardOf,
  });
}

const TAB_OF: Record<Exclude<BulletinCard['kind'], 'present'>, SharedTab> = {
  page: 'pages',
  note: 'notes',
  file: 'files',
};

/** The front page of a shared workspace, read only. A card opens its item
 *  here; a present opens on its own box, which alone can show it. */
export function SharedBulletin({ at, box, board }: SharedView & { board: BulletinBoard }) {
  const toAsset = useAssetUrl();
  return (
    <BulletinBoardView
      kicker={`Bulletin · shared from ${box.name}`}
      title={board.title || board.workspace.name}
      intro={board.intro}
      cards={board.cards}
      readOnly
      open={({ kind, id }) =>
        kind === 'present'
          ? { href: `${boxBase(box)}/present/${id}`, newTab: true }
          : {
              href: `${sharedHref(at)}?${new URLSearchParams({
                tab: TAB_OF[kind],
                item: id,
                from: BULLETIN_TAB,
              }).toString()}`,
            }
      }
      picture={(id, part) => toAsset(sharedFilePath(at, id, part))}
    />
  );
}
