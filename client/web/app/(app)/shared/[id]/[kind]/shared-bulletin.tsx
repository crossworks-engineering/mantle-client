import { useQuery } from '@tanstack/react-query';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { BulletinBoardView } from '@/components/bulletin/bulletin-board';
import { sharedQuery } from '@/components/shared/shared-queries';
import { sharedBoardOf, type BulletinCard } from '@/lib/bulletin';
import { boxBase, sharedFilePath, sharedHref, type SharedKind } from '@/lib/shared-boxes';
import type { SharedView } from './shared-client';
import { SharedNone, SharedReadState } from './shared-parts';

const SCREEN_OF: Record<Exclude<BulletinCard['kind'], 'present'>, SharedKind> = {
  page: 'pages',
  note: 'notes',
  file: 'files',
};

/** The front page of a shared workspace, live from its box and read only. A
 *  card opens its item here; a present opens on its own box, which alone can
 *  show it. */
export function SharedBulletin({ at, box }: SharedView) {
  const toAsset = useAssetUrl();
  const query = useQuery(sharedQuery<unknown>(at, 'bulletin_read', { workspace: at.ws }));
  if (query.data === undefined) return <SharedReadState query={query} boxName={box.name} />;
  const board = sharedBoardOf(query.data);
  if (!board?.cards.length) return <SharedNone>This Bulletin has no cards now.</SharedNone>;
  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
      <BulletinBoardView
        kicker={`Bulletin · shared from ${box.name}`}
        title={board.title || board.workspace.name}
        intro={board.intro}
        cards={board.cards}
        readOnly
        open={({ kind, id }) =>
          kind === 'present'
            ? { href: `${boxBase(box)}/present/${id}`, newTab: true }
            : { href: sharedHref(at, SCREEN_OF[kind], { item: id }) }
        }
        picture={(id, part) => toAsset(sharedFilePath(at, id, part))}
      />
    </div>
  );
}
