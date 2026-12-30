import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/core';
import { BookOpen } from 'lucide-react';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import type { FileRow } from '@/app/(app)/files/files-shared';
import { KbFrame } from '@/components/kb/kb-frame';
import { FileArticle, PageArticle, PresentArticle } from '@/components/kb/kb-item-parts';
import type { KbHref } from '@/components/kb/kb-parts';
import { KbScreens } from '@/components/kb/kb-screens';
import { FoldersBar, PagesViewSwitch } from '@/components/kb/pages-view-switch';
import type { KbSource } from '@/components/kb/use-kb';
import { EmptyState } from '@/components/layout/empty-state';
import { SharedCanvas } from '@/components/shared/shared-canvas';
import { sharedQuery, sharedRead } from '@/components/shared/shared-queries';
import {
  kbParams,
  kbPlaceOf,
  sharedKbHitsOf,
  sharedKbHomeOf,
  sharedKbSectionOf,
  type KbPlace,
} from '@/lib/kb';
import { noteAssetPath } from '@/lib/note-media';
import {
  boxBase,
  sharedAssetPath,
  sharedFilePath,
  sharedHref,
  sharedPageDoc,
  type DocNode,
  type SharedBox,
  type SharedRef,
  type SharedWorkspace,
} from '@/lib/shared-boxes';
import { SharedReadState } from './shared-parts';
import type { SharedPresentDetail } from './shared-present';

/**
 * The knowledge base of a shared workspace: the Pages screen opens on it, as
 * at home (components/kb), read live from its own box and read only. Its
 * places have the addresses they have there, on this screen.
 */

const addressesOf = (at: SharedRef) => ({
  folders: sharedHref(at, 'pages', { view: 'folders' }),
  kb: `${sharedHref(at, 'pages')}?${kbParams(at.ws!)}`,
});

/** The place in the knowledge base the address names: the bare address its
 *  front page. Null: the folders. */
export function useSharedKbPlace(workspace: SharedWorkspace): Required<KbPlace> | null {
  const params = useSearchParams();
  if (!workspace.kb) return null;
  return (
    kbPlaceOf(params) ??
    (params.size === 0 ? { section: null, item: null, q: '', edit: false } : null)
  );
}

/** The switch over the shared folders of pages, when there is a choice. */
export const SharedFoldersBar = ({ at }: { at: SharedRef }) => <FoldersBar {...addressesOf(at)} />;

/** Each answer is checked: another box wrote it. */
function sharedKb(at: SharedRef): KbSource {
  const read = async <T,>(args: object, check: (answer: unknown) => T | null): Promise<T> => {
    const found = check(await sharedRead(at, 'kb_read', { workspace: at.ws, ...args }));
    if (!found) throw new Error('not a knowledge base');
    return found;
  };
  return {
    key: ['shared', at.box, at.ws, 'kb'],
    home: () => read({}, sharedKbHomeOf),
    section: (section) => read({ section }, sharedKbSectionOf),
    search: (q) => read({ q }, sharedKbHitsOf),
    retry: false,
  };
}

export function SharedKb({
  at,
  box,
  workspace,
  place,
}: {
  at: SharedRef;
  box: SharedBox;
  workspace: SharedWorkspace;
  place: Required<KbPlace>;
}) {
  const href: KbHref = (to) => `${sharedHref(at, 'pages')}?${kbParams(at.ws!, to)}`;
  return (
    <KbFrame
      place={place}
      // A box that cannot list its folders has only this view.
      bar={workspace.items && <PagesViewSwitch view="kb" {...addressesOf(at)} />}
    >
      <KbScreens
        source={sharedKb(at)}
        place={place}
        href={href}
        unread={`${box.name} did not give it. It may not answer now, or it may no longer share this. Try again in a moment.`}
        body={({ kind, id }) =>
          kind === 'page' ? (
            <SharedPage key={id} at={at} box={box} id={id} href={href} />
          ) : kind === 'file' ? (
            <SharedFile key={id} at={at} box={box} id={id} />
          ) : (
            <SharedPresent key={id} at={at} box={box} id={id} />
          )
        }
        empty={() => (
          <EmptyState
            icon={BookOpen}
            title="Nothing to show yet"
            description={`The knowledge base of ${workspace.name} has no items for you now.`}
          />
        )}
      />
    </KbFrame>
  );
}

type ItemProps = { at: SharedRef; box: SharedBox; id: string };

export function SharedPage({ at, box, id, href }: ItemProps & { href: KbHref }) {
  const query = useQuery(
    sharedQuery<{ title: string; doc: DocNode | null; updatedAt: string }>(at, 'page_get', { id }),
  );
  const page = query.data;
  const doc = useMemo(
    () => (page?.doc ? (sharedPageDoc(page.doc, box, at) as JSONContent) : null),
    [page, box, at],
  );
  // PageView asks for stable functions.
  const picture = useCallback((path: string) => sharedAssetPath(at, path) ?? '', [at]);
  const embed = useCallback((fileId: string) => sharedFilePath(at, fileId, 'raw'), [at]);
  if (!page) return <SharedReadState query={query} boxName={box.name} />;
  const base = `${boxBase(box)}/`;
  return (
    <PageArticle
      title={page.title}
      updatedAt={page.updatedAt}
      doc={doc}
      href={href}
      // `sharedPageDoc` sends a page's links to its own box.
      pathOf={(link) => (link.href.startsWith(base) ? link.href.slice(base.length - 1) : null)}
      view={{ mapAssetPath: picture, fileEmbedPath: embed }}
    />
  );
}

function SharedFile({ at, box, id }: ItemProps) {
  const toAsset = useAssetUrl();
  const query = useQuery(sharedQuery<FileRow>(at, 'file_get', { file_id: id }));
  const file = query.data;
  const text = useQuery({
    ...sharedQuery<{ content: string | null }>(at, 'file_read', { file_id: id, full: true }),
    enabled: file?.isText === true,
  });
  if (!file) return <SharedReadState query={query} boxName={box.name} />;
  return (
    <FileArticle
      file={file}
      content={
        text.data
          ? (text.data.content ?? '')
          : { waiting: <SharedReadState query={text} boxName={box.name} /> }
      }
      download={toAsset(sharedFilePath(at, id, 'raw', file.filename))}
      bytesPath={(fileId, part) =>
        sharedFilePath(at, fileId, part, fileId === id ? file.filename : undefined)
      }
      markdown={{
        assetPath: noteAssetPath((path) => sharedAssetPath(at, path)),
        linkBase: boxBase(box),
      }}
    />
  );
}

export function SharedPresent({ at, box, id }: ItemProps) {
  const query = useQuery(
    sharedQuery<SharedPresentDetail>(at, 'present_get', { id, source: false }),
  );
  const present = query.data;
  if (!present) return <SharedReadState query={query} boxName={box.name} />;
  return (
    <PresentArticle
      {...present}
      updatedAt={present.updated_at}
      canvas={(run) => <SharedCanvas at={at} id={id} {...run} />}
    />
  );
}
