import { useMemo, useState, type ReactNode } from 'react';
import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { ChevronRight, Clock, Folder, LayoutGrid, List } from 'lucide-react';
import { KIND_TINT, describeFile } from '@mantle/web-ui/lib/mime-label';
import { TREE_KIND_SPECS } from '@mantle/web-ui/types/tree';
import { Button } from '@mantle/web-ui/ui/button';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { filesAdapter } from '@/components/item-tree/kinds/files';
import { ItemHeader } from '@/components/layout/item-header';
import { useZenMode } from '@/components/layout/zen-mode';
import { sharedQuery, sharedRead } from '@/components/shared/shared-queries';
import { ChildFolders } from '@/app/(app)/files/files-panes';
import { MoreFiles } from '@/app/(app)/files/folder-files';
import {
  FileListRow,
  FileTable,
  FileTile,
  nextFileSort,
  sortFiles,
  type FileSort,
} from '@/app/(app)/files/files-rows';
import {
  FILES_ROOT,
  pictureFileId,
  type FileRow,
  type FolderRow,
} from '@/app/(app)/files/files-shared';
import { nextFolderCursor, type FolderFilesPage } from '@/lib/folder-files';
import { folderTrail, folderWalk, looseFiles, sharedFilePath } from '@/lib/shared-boxes';
import { oneOf, usePersistedState } from '@/lib/use-persisted-state';
import type { SharedView } from './shared-client';
import { FileItem } from './shared-item';
import { SharedCards, SharedNone, SharedReadState, type SharedRow } from './shared-parts';
import { SharedSearchResults } from './shared-search';
import { SharedTree } from './shared-tree';

/** A page of a folder's files, as on the Files screen. */
const PAGE = 200;
/** The most files the box's search answers, and the folders of loose files
 *  read for the top level. */
const NEWEST = 200;
const LOOSE_FOLDERS = 20;

const ROOT: string = TREE_KIND_SPECS.files.root;

/** The shared files, laid out as the Files screen (files-client.tsx): the
 *  tree, and beside it the open file, a search, the newest changes, or a
 *  folder. Nothing to pick and nothing to change. */
export function SharedFiles(view: SharedView) {
  const { at, box, place, go } = view;
  const { zen } = useZenMode();
  const folders = useQuery(sharedQuery<FolderRow[]>(at, 'folder_list', { tree: true }));
  const walk = useMemo(() => folderWalk(folders.data ?? []), [folders.data]);
  const trail = folderTrail(walk, place.folder);
  const here = trail.at(-1)?.source ?? ROOT;
  const searching = place.q !== '';
  const inFolder = !place.item && !searching && !place.recent;
  return (
    <MasterDetail
      id="files"
      listCollapsed={zen}
      defaultListSize="260px"
      detailFills
      itemOpen={!!place.item}
      onBack={() => go({ folder: place.folder })}
      list={
        <SharedTree
          view={view}
          kind="files"
          adapter={filesAdapter}
          files={{ selected: inFolder ? here : null, reveal: here }}
          actions={
            <Button
              variant={place.recent ? 'secondary' : 'outline'}
              size="icon-sm"
              aria-label="Recent"
              title="Recent: the newest changes in every folder"
              onClick={() => go({ recent: true })}
            >
              <Clock />
            </Button>
          }
        />
      }
      detail={
        <div className="flex h-full min-h-0 flex-col overflow-hidden">
          {place.item ? (
            <FileItem key={place.item} {...view} id={place.item} />
          ) : searching ? (
            <SharedSearchResults {...view} kind="files" />
          ) : place.recent ? (
            <RecentFiles {...view} />
          ) : folders.data ? (
            <FolderPane key={here} view={view} walk={walk} trail={trail} />
          ) : (
            <SharedReadState query={folders} boxName={box.name} />
          )}
        </div>
      }
    />
  );
}

type Walk = ReturnType<typeof folderWalk<FolderRow>>;

/** A folder: its header with the view and where it sits, its folders and its
 *  files. */
function FolderPane({ view, walk, trail }: { view: SharedView; walk: Walk; trail: Walk }) {
  const { go } = view;
  const [look, setLook] = usePersistedState('shared:view', 'list' as const, VIEWS);
  const here = trail.at(-1);
  const choice = (key: 'list' | 'grid') => ({
    key,
    label: look === key ? `${LOOKS[key].label} ✓` : LOOKS[key].label,
    icon: LOOKS[key].icon,
    onSelect: () => setLook(key),
  });
  return (
    <>
      <ItemHeader
        section="Files"
        visual={<Folder className="size-4" aria-hidden />}
        title={here ? here.title || here.slug : 'Files'}
        tools={[
          {
            key: 'view',
            label: `View: ${LOOKS[look].label}`,
            icon: LOOKS[look].icon,
            choices: [choice('list'), choice('grid')],
          },
        ]}
        info={{
          description: here?.description,
          rows: [
            {
              label: 'Location',
              value: (
                <span className="flex flex-wrap items-center gap-1">
                  <RowButton onClick={() => go({})} className="hover:text-primary-ink">
                    Files
                  </RowButton>
                  {trail.map((f) => (
                    <span key={f.id} className="flex items-center gap-1">
                      <ChevronRight className="size-3" aria-hidden />
                      <RowButton
                        onClick={() => go({ folder: f.id })}
                        className="hover:text-primary-ink"
                      >
                        {f.title || f.slug}
                      </RowButton>
                    </span>
                  ))}
                </span>
              ),
            },
          ],
        }}
        infoLabel="About this folder"
      />
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        <ChildFolders
          tree={walk}
          currentPath={here?.path ?? FILES_ROOT}
          onNavigate={(path) => go({ folder: path.split('.').at(-1)! })}
        />
        {here ? (
          <FolderFiles view={view} look={look} source={here.source} />
        ) : (
          <LooseFiles view={view} look={look} folders={walk} />
        )}
      </div>
    </>
  );
}

/** The newest changes across every folder of the workspace. */
function RecentFiles({ at, box, go }: SharedView) {
  const query = useQuery(sharedQuery<SharedRow[]>(at, 'search', { type: 'file', limit: 50 }));
  return (
    <>
      <ItemHeader
        title="Recent files"
        info={{ description: 'Newest changes in every folder. An edit puts a file on top.' }}
      />
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {!query.data ? (
          <SharedReadState query={query} boxName={box.name} />
        ) : query.data.length === 0 ? (
          <SharedNone>No files yet.</SharedNone>
        ) : (
          <SharedCards
            rows={query.data}
            glyph={(f) => {
              const { icon: Icon, kind } = describeFile(null, f.title);
              return <Icon className={`size-4 ${KIND_TINT[kind]}`} aria-hidden />;
            }}
            onOpen={(item) => go({ item })}
          />
        )}
      </div>
    </>
  );
}

/** One shared folder's files, a page at a time. */
function FolderFiles({ view, look, source }: { view: SharedView; look: Look; source: string }) {
  const query = useInfiniteQuery({
    queryKey: ['shared', view.at.box, view.at.ws, 'files', source],
    queryFn: ({ pageParam }) =>
      sharedRead<FolderFilesPage<FileRow>>(view.at, 'file_list', {
        parent_path: source,
        limit: PAGE,
        ...(pageParam ? { cursor: pageParam } : {}),
      }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: nextFolderCursor,
    retry: false,
  });
  if (!query.data) return <SharedReadState query={query} boxName={view.box.name} />;
  const files = query.data.pages.flatMap((p) => p.files);
  return (
    <>
      <FileViews view={view} look={look} files={files} none="No files in this folder." />
      {query.hasNextPage && (
        <MoreFiles
          count={files.length}
          loading={query.isFetchingNextPage}
          onMore={() => {
            if (!query.isFetchingNextPage) void query.fetchNextPage();
          }}
        />
      )}
    </>
  );
}

/** The top level: the files shared on their own, in a folder that is not.
 *  The box's search names their folders, and each folder's list gives the
 *  files of it this workspace holds. */
function LooseFiles({
  view,
  look,
  folders,
}: {
  view: SharedView;
  look: Look;
  folders: readonly { source: string }[];
}) {
  const newest = useQuery(
    sharedQuery<{ path: string }[]>(view.at, 'search', { type: 'file', limit: NEWEST }),
  );
  const paths = useMemo(
    () => [...new Set(looseFiles(newest.data ?? [], folders).map((f) => f.path))],
    [newest.data, folders],
  );
  const lists = useQueries({
    queries: paths
      .slice(0, LOOSE_FOLDERS)
      .map((parent_path) => sharedQuery<FileRow[]>(view.at, 'file_list', { parent_path })),
  });
  const failed = lists.find((l) => l.isError);
  if (!newest.data) return <SharedReadState query={newest} boxName={view.box.name} />;
  if (failed) return <SharedReadState query={failed} boxName={view.box.name} />;
  if (lists.some((l) => l.isPending)) {
    return <SharedReadState query={{ ...newest, isError: false }} boxName={view.box.name} />;
  }
  const files = lists.flatMap((l) => l.data ?? []);
  return (
    <>
      <FileViews
        view={view}
        look={look}
        files={files}
        none={folders.length === 0 ? 'No files in this workspace.' : null}
      />
      {(newest.data.length >= NEWEST || paths.length > LOOSE_FOLDERS) && (
        <SharedNone>
          A file shared without its folder can be missing here. Search finds every file.
        </SharedNone>
      )}
    </>
  );
}

const VIEWS = oneOf('list', 'grid');
type Look = 'list' | 'grid';
const LOOKS: Record<Look, { label: string; icon: ReactNode }> = {
  list: { label: 'Details', icon: <List /> },
  grid: { label: 'Thumbnails', icon: <LayoutGrid /> },
};

/** Files as the Files screen's table or its thumbnails. */
function FileViews({
  view: { at, go, place },
  look,
  files,
  none,
}: {
  view: SharedView;
  look: Look;
  files: readonly FileRow[];
  /** What to say with no file; null says nothing. */
  none: string | null;
}) {
  const [sort, setSort] = useState<FileSort>({ key: 'name', dir: 'asc' });
  const toAsset = useAssetUrl();
  if (files.length === 0) return none && <SharedNone>{none}</SharedNone>;
  const open = (item: string) => go({ folder: place.folder, item });
  const rows = sortFiles(files, sort);
  return (
    <section aria-label="Files" className="py-4">
      {look === 'grid' ? (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3 px-6">
          {rows.map((f) => {
            const picture = pictureFileId(f);
            return (
              <FileTile
                key={f.id}
                file={f}
                onClick={() => open(f.id)}
                thumbUrl={picture ? toAsset(sharedFilePath(at, picture, 'thumb')) : null}
              />
            );
          })}
        </div>
      ) : (
        <FileTable sort={sort} onSort={(key) => setSort((s) => nextFileSort(s, key))}>
          {rows.map((f) => (
            <FileListRow key={f.id} file={f} onClick={() => open(f.id)} />
          ))}
        </FileTable>
      )}
    </section>
  );
}
