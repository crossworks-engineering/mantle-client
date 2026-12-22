import { useMemo, useState } from 'react';
import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { ChevronRight, LayoutGrid, List } from 'lucide-react';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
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
import { SharedNone, SharedReadState } from './shared-parts';

/** A page of a folder's files, as on the Files screen. */
const PAGE = 200;
/** The most files the box's search answers, and the folders of loose files
 *  read for the top level. */
const NEWEST = 200;
const LOOSE_FOLDERS = 20;

/** The shared folders and their files: the Files screen's own parts, with
 *  nothing to pick and nothing to change. */
export function SharedFiles(view: SharedView) {
  const { at, box, place, go } = view;
  const folders = useQuery(sharedQuery<FolderRow[]>(at, 'folder_list', { tree: true }));
  const walk = useMemo(() => folderWalk(folders.data ?? []), [folders.data]);
  const trail = folderTrail(walk, place.folder);
  const here = trail.at(-1);
  if (!folders.data) return <SharedReadState query={folders} boxName={box.name} />;
  return (
    <>
      {here && (
        <nav aria-label="Folder" className="flex flex-wrap items-center gap-1 px-6 pt-4 text-sm">
          <RowButton onClick={() => go({})} className="text-muted-foreground hover:text-foreground">
            Files
          </RowButton>
          {trail.map((f) => (
            <span key={f.id} className="flex items-center gap-1">
              <ChevronRight className="size-3.5 text-muted-foreground" aria-hidden />
              <RowButton
                onClick={() => go({ folder: f.id })}
                aria-current={f === here ? 'page' : undefined}
                className={
                  f === here ? 'font-medium' : 'text-muted-foreground hover:text-foreground'
                }
              >
                {f.title || f.slug}
              </RowButton>
            </span>
          ))}
        </nav>
      )}
      <ChildFolders
        tree={walk}
        currentPath={here?.path ?? FILES_ROOT}
        onNavigate={(path) => go({ folder: path.split('.').at(-1)! })}
      />
      {here ? (
        <FolderFiles key={here.id} view={view} source={here.source} />
      ) : (
        <LooseFiles view={view} folders={walk} />
      )}
    </>
  );
}

/** One shared folder's files, a page at a time. */
function FolderFiles({ view, source }: { view: SharedView; source: string }) {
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
      <FileViews view={view} files={files} none="No files in this folder." />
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
  folders,
}: {
  view: SharedView;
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

/** Files as the Files screen's table or its thumbnails. */
function FileViews({
  view: { at, go, place },
  files,
  none,
}: {
  view: SharedView;
  files: readonly FileRow[];
  /** What to say with no file; null says nothing. */
  none: string | null;
}) {
  const [look, setLook] = usePersistedState('shared:view', 'list' as const, VIEWS);
  const [sort, setSort] = useState<FileSort>({ key: 'name', dir: 'asc' });
  const toAsset = useAssetUrl();
  if (files.length === 0) return none && <SharedNone>{none}</SharedNone>;
  const open = (item: string) => go({ folder: place.folder, item });
  const rows = sortFiles(files, sort);
  return (
    <section aria-label="Files" className="pb-4">
      <div className="flex items-center justify-between px-6 py-2">
        <h2 className="text-xs uppercase tracking-wider text-muted-foreground">Files</h2>
        <ToggleGroup
          type="single"
          size="sm"
          value={look}
          onValueChange={(v) => v && setLook(v as 'list' | 'grid')}
          aria-label="View"
        >
          <ToggleGroupItem value="list" aria-label="Details" title="Details">
            <List className="size-4" aria-hidden />
          </ToggleGroupItem>
          <ToggleGroupItem value="grid" aria-label="Thumbnails" title="Thumbnails">
            <LayoutGrid className="size-4" aria-hidden />
          </ToggleGroupItem>
        </ToggleGroup>
      </div>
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
