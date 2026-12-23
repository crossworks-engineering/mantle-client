import { useCallback, useMemo, type ReactNode } from 'react';
import { cn } from '@mantle/web-ui/lib/utils';
import { useQuery } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/core';
import { Download, FileText, StickyNote } from 'lucide-react';
import { describeFile } from '@mantle/web-ui/lib/mime-label';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { BackLink } from '@mantle/web-ui/layout/back-link';
import { FilePreviewBody } from '@/app/(app)/files/file-preview-body';
import { fmtSize, type FileRow } from '@/app/(app)/files/files-shared';
import { PAGE_BODY, solidPane, usePageSolid, useSolidTool } from '@/app/(app)/pages/page-layout';
import { ItemHeader, type HeaderInfo, type HeaderTool } from '@/components/layout/item-header';
import { AppTile } from '@/components/app-nav/app-tile';
import { NoteMarkdown } from '@/components/note-markdown';
import { PageView } from '@/components/page-editor/page-view';
import { sharedQuery } from '@/components/shared/shared-queries';
import { sharedAppQuery } from '@/lib/app-adopt';
import { noteAssetPath } from '@/lib/note-media';
import {
  boxBase,
  sharedAssetPath,
  sharedFilePath,
  sharedHref,
  sharedPageDoc,
  type DocNode,
} from '@/lib/shared-boxes';
import { SharedAppPage } from './shared-apps';
import type { SharedView } from './shared-client';
import { SharedReadState } from './shared-parts';

type ItemProps = SharedView & { id: string };

/** One shared file, page, note or app, read only. */
export function SharedItem(props: ItemProps) {
  const { tab } = props.place;
  return tab === 'files' ? (
    <FileItem {...props} />
  ) : tab === 'pages' ? (
    <PageItem {...props} />
  ) : tab === 'apps' ? (
    <AppItem {...props} />
  ) : (
    <NoteItem {...props} />
  );
}

/** The item's header, with the way back to the list it was opened from. */
function Frame({
  at,
  place,
  title,
  visual,
  info,
  tools,
  className,
  children,
}: ItemProps & {
  title: string;
  visual: ReactNode;
  info?: HeaderInfo;
  tools?: HeaderTool[];
  className?: string;
  children: ReactNode;
}) {
  const back = new URLSearchParams({ tab: place.from ?? place.tab });
  if (place.folder) back.set('folder', place.folder);
  if (place.q) back.set('q', place.q);
  return (
    <div className={cn('flex min-h-0 flex-1 flex-col', className)}>
      <ItemHeader
        lead={<BackLink href={`${sharedHref(at)}?${back.toString()}`}>Back</BackLink>}
        visual={visual}
        title={title}
        info={info}
        infoLabel="About this item"
        tools={tools}
        focus={false}
      />
      {children}
    </div>
  );
}

const times = (row: { createdAt: string; updatedAt: string }) => [
  { label: 'Updated', value: formatDateTime(row.updatedAt) },
  { label: 'Created', value: formatDateTime(row.createdAt) },
];

function FileItem(props: ItemProps) {
  const { at, box, id } = props;
  const toAsset = useAssetUrl();
  const query = useQuery(sharedQuery<FileRow>(at, 'file_get', { file_id: id }));
  const file = query.data;
  if (!file) return <SharedReadState query={query} boxName={box.name} />;
  const { icon: Icon, label } = describeFile(file.mimeType, file.filename);
  return (
    <Frame
      {...props}
      title={file.filename}
      visual={<Icon className="size-4" aria-hidden />}
      info={{
        description: file.summary,
        rows: [
          { label: 'Type', value: label },
          { label: 'Size', value: fmtSize(file.sizeBytes) },
          ...times(file),
        ],
      }}
      tools={[
        {
          key: 'download',
          label: 'Download',
          icon: <Download />,
          href: toAsset(sharedFilePath(at, id, 'raw', file.filename)),
          download: file.filename,
        },
      ]}
    >
      {file.isText ? (
        <TextFile {...props} file={file} />
      ) : (
        <FilePreviewBody
          file={file}
          bytesPath={(fileId, part) =>
            sharedFilePath(at, fileId, part, fileId === id ? file.filename : undefined)
          }
        />
      )}
    </Frame>
  );
}

function TextFile({ at, box, id, file }: ItemProps & { file: FileRow }) {
  const query = useQuery(
    sharedQuery<{ content: string | null }>(at, 'file_read', { file_id: id, full: true }),
  );
  const assetPath = useMemo(() => noteAssetPath((path) => sharedAssetPath(at, path)), [at]);
  if (!query.data) return <SharedReadState query={query} boxName={box.name} />;
  const text = query.data.content ?? '';
  return /\.(md|markdown)$/i.test(file.filename) ? (
    <Prose>
      <NoteMarkdown content={text} assetPath={assetPath} linkBase={boxBase(box)} />
    </Prose>
  ) : (
    <pre className="min-h-0 flex-1 overflow-auto scrollbar-thin whitespace-pre-wrap p-6 font-mono text-sm">
      {text}
    </pre>
  );
}

function PageItem(props: ItemProps) {
  const { at, box, id } = props;
  const query = useQuery(
    sharedQuery<{
      title: string;
      icon: string | null;
      summary: string | null;
      doc: DocNode;
      createdAt: string;
      updatedAt: string;
    }>(at, 'page_get', { id }),
  );
  const page = query.data;
  const doc = useMemo(() => page && (sharedPageDoc(page.doc, box) as JSONContent), [page, box]);
  const [solid] = usePageSolid();
  const solidTool = useSolidTool();
  // PageView asks for stable functions.
  const picture = useCallback((path: string) => sharedAssetPath(at, path) ?? '', [at]);
  const embed = useCallback((fileId: string) => sharedFilePath(at, fileId, 'raw'), [at]);
  if (!page || !doc) return <SharedReadState query={query} boxName={box.name} />;
  const emoji = page.icon && !page.icon.includes(':') ? page.icon : null;
  return (
    <Frame
      {...props}
      title={page.title}
      visual={emoji ?? <FileText className="size-4" aria-hidden />}
      info={{ description: page.summary, rows: times(page) }}
      tools={[solidTool]}
      className={solidPane(solid)}
    >
      <Prose bare>
        <PageView content={doc} mapAssetPath={picture} fileEmbedPath={embed} />
      </Prose>
    </Frame>
  );
}

function AppItem(props: ItemProps) {
  const { at, box, id } = props;
  const query = useQuery(sharedAppQuery({ peerId: at.box, appId: id, ws: at.ws ?? undefined }));
  const app = query.data;
  if (!app) return <SharedReadState query={query} boxName={box.name} />;
  return (
    <Frame
      {...props}
      title={app.title}
      visual={<AppTile icon={app.icon} color={app.color} size="sm" />}
    >
      <SharedAppPage at={at} box={box} app={app} />
    </Frame>
  );
}

function NoteItem(props: ItemProps) {
  const { at, box, id } = props;
  const query = useQuery(
    sharedQuery<{
      title: string;
      content: string;
      summary: string | null;
      tags: string[];
      createdAt: string;
      updatedAt: string;
    }>(at, 'note_get', { id }),
  );
  const assetPath = useMemo(() => noteAssetPath((path) => sharedAssetPath(at, path)), [at]);
  const note = query.data;
  if (!note) return <SharedReadState query={query} boxName={box.name} />;
  return (
    <Frame
      {...props}
      title={note.title}
      visual={<StickyNote className="size-4" aria-hidden />}
      info={{ description: note.summary, tags: note.tags, rows: times(note) }}
    >
      <Prose>
        {note.content ? (
          <NoteMarkdown content={note.content} assetPath={assetPath} linkBase={boxBase(box)} />
        ) : (
          <p className="italic text-muted-foreground">No content yet.</p>
        )}
      </Prose>
    </Frame>
  );
}

/** A readable column that scrolls. `bare`: its child brings its own type. */
function Prose({ children, bare = false }: { children: ReactNode; bare?: boolean }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-6">
      <article
        className={
          bare
            ? PAGE_BODY
            : 'prose dark:prose-invert prose-accent prose-document mx-auto max-w-[52rem]'
        }
      >
        {children}
      </article>
    </div>
  );
}
