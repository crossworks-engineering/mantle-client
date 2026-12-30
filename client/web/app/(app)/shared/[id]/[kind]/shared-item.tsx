import { useCallback, useMemo, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { JSONContent } from '@tiptap/core';
import { Download, FileText, StickyNote } from 'lucide-react';
import { MeasurePane } from '@mantle/web-ui/ui/measure-pane';
import { describeFile } from '@mantle/web-ui/lib/mime-label';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { FilePreviewBody } from '@/app/(app)/files/file-preview-body';
import { fmtSize, type FileRow } from '@/app/(app)/files/files-shared';
import { useSolidTool } from '@/app/(app)/pages/page-layout';
import { PageReadBody } from '@/app/(app)/pages/page-read-body';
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
  sharedPageDoc,
  type DocNode,
} from '@/lib/shared-boxes';
import { SharedAppPage } from './shared-app-page';
import type { SharedView } from './shared-client';
import { SharedReadState } from './shared-parts';

export type ItemProps = SharedView & { id: string };

/** The item under the header every screen has. */
function Frame({
  children,
  ...header
}: {
  section: string;
  /** Before the title: the way back to a list that is not beside it. */
  lead?: ReactNode;
  title: string;
  visual: ReactNode;
  info?: HeaderInfo;
  tools?: HeaderTool[];
  children: ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <ItemHeader {...header} infoLabel="About this item" />
      {children}
    </div>
  );
}

const times = (row: { createdAt: string; updatedAt: string }) => [
  { label: 'Updated', value: formatDateTime(row.updatedAt) },
  { label: 'Created', value: formatDateTime(row.createdAt) },
];

/** One shared file, read only. */
export function FileItem(props: ItemProps) {
  const { at, box, id } = props;
  const toAsset = useAssetUrl();
  const query = useQuery(sharedQuery<FileRow>(at, 'file_get', { file_id: id }));
  const file = query.data;
  if (!file) return <SharedReadState query={query} boxName={box.name} />;
  const { icon: Icon, label } = describeFile(file.mimeType, file.filename);
  return (
    <Frame
      section="Files"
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

/** One shared page, as the Pages screen reads its own. Its pane scrolls. */
export function PageItem(props: ItemProps) {
  const { at, box, id } = props;
  const query = useQuery(
    sharedQuery<{
      title: string;
      icon: string | null;
      summary: string | null;
      tags?: string[];
      doc: DocNode;
      createdAt: string;
      updatedAt: string;
    }>(at, 'page_get', { id }),
  );
  const page = query.data;
  const doc = useMemo(
    () => page && (sharedPageDoc(page.doc, box, at) as JSONContent),
    [page, box, at],
  );
  const solidTool = useSolidTool();
  // PageView asks for stable functions.
  const picture = useCallback((path: string) => sharedAssetPath(at, path) ?? '', [at]);
  const embed = useCallback((fileId: string) => sharedFilePath(at, fileId, 'raw'), [at]);
  if (!page || !doc) return <SharedReadState query={query} boxName={box.name} />;
  const emoji = page.icon && !page.icon.includes(':') ? page.icon : null;
  return (
    <div>
      <ItemHeader
        sticky
        section="Pages"
        visual={emoji ?? <FileText className="size-4" aria-hidden />}
        title={page.title}
        info={{ description: page.summary, tags: page.tags, rows: times(page) }}
        infoLabel="About this page"
        tools={[solidTool]}
      />
      <div className="p-6">
        <PageReadBody doc={doc}>
          <PageView content={doc} mapAssetPath={picture} fileEmbedPath={embed} />
        </PageReadBody>
      </div>
    </div>
  );
}

/** One shared app: what it is, a preview of it, and a copy to install. Its
 *  width is the reader's to set. */
export function AppItem(props: ItemProps & { lead?: ReactNode }) {
  const { at, box, id, lead } = props;
  const query = useQuery(sharedAppQuery({ peerId: at.box, appId: id, ws: at.ws ?? undefined }));
  const app = query.data;
  return (
    <MeasurePane id="shared-app" defaultSize="1100px" minSize="480px">
      {app ? (
        <Frame
          section="Apps"
          lead={lead}
          title={app.title}
          visual={<AppTile icon={app.icon} color={app.color} size="sm" />}
        >
          <SharedAppPage at={at} box={box} app={app} />
        </Frame>
      ) : (
        <>
          {lead && <div className="flex h-11 items-center border-b px-4">{lead}</div>}
          <SharedReadState query={query} boxName={box.name} />
        </>
      )}
    </MeasurePane>
  );
}

/** One shared note, read only. */
export function NoteItem(props: ItemProps) {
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
      section="Notes"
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

/** A readable column that scrolls. */
function Prose({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-4 md:p-6">
      <article className="prose prose-sm dark:prose-invert max-w-none prose-accent prose-document">
        {children}
      </article>
    </div>
  );
}
