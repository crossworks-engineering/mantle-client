'use client';

import { useState } from 'react';
import { Download } from 'lucide-react';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { Button } from '@mantle/web-ui/ui/button';
import { ZoomImage } from '@/components/zoom-pan/zoom-image';
import { wantsSmallFirst } from '@/lib/picture-swap';
import { isTiffMime, unreadHint, type FileRow } from './files-shared';

/** What the preview needs of a file. */
export type PreviewFile = Pick<
  FileRow,
  'id' | 'filename' | 'mimeType' | 'sizeBytes' | 'summary' | 'extraction' | 'preview'
>;

/** The bytes of a file of this brain. */
export const ownFileBytes = (fileId: string, part: 'raw' | 'view') =>
  `/api/files/files/${fileId}?${part}=1`;

/**
 * Inline preview for non-text files. Images (incl. SVG logos), PDFs, video, and
 * audio render from the raw asset route (served `content-disposition: inline`);
 * a drawing shows the picture its reader drew (`file.preview`, an image file
 * of its own); a TIFF, which no browser but Safari shows, shows that picture
 * when it is a scanned drawing, and else the brain's copy of it (`?view=1`),
 * which stays when the original does not load; everything else falls back to
 * a download card, with the sentence
 * of a file that was not read (one locked with a password). A picture
 * zooms and pans (ZoomImage), and a large one shows its small copy
 * (`?view=1`) until the original has loaded. SVG renders
 * via `<img>`, which never executes embedded scripts, so it's safe to show.
 * The Files screen and a shared workspace (/shared) both show a file by it.
 */
export function FilePreviewBody({
  file,
  bytesPath,
}: {
  file: PreviewFile;
  /** Where the bytes of a file are read: `ownFileBytes`, or a shared
   *  workspace's own route (lib/shared-boxes.ts). */
  bytesPath: (fileId: string, part: 'raw' | 'view') => string;
}) {
  const toAsset = useAssetUrl();
  const src = toAsset(bytesPath(file.id, 'raw'));
  // A picture that does not load (it was deleted since the file was read
  // here) gives the download card back: held by the picture's id, so
  // another picture of the file is tried again.
  const [failedPreview, setFailedPreview] = useState<string | null>(null);
  const preview = file.preview && failedPreview !== file.preview.fileId ? file.preview : null;
  const mime = file.mimeType || '';
  const isTiff = isTiffMime(mime);
  // A scanned drawing as a TIFF shows its reader's render (below), drawn of
  // a sheet of any size.
  const isImage = mime.startsWith('image/') && !(isTiff && preview);
  const isPdf = mime === 'application/pdf';
  const isVideo = mime.startsWith('video/');
  const isAudio = mime.startsWith('audio/');

  if (isImage && failedPreview !== file.id) {
    return (
      // Muted backdrop (ZoomImage's) so transparent logos (PNG/SVG) read
      // clearly. A large image shows its small copy first.
      <div className="flex min-h-0 flex-1 flex-col">
        <ZoomImage
          key={file.id}
          full={src}
          // A TIFF always asks for the copy: most browsers show no TIFF, and
          // the copy (a WebP) stays when the original does not load.
          small={wantsSmallFirst(file) || isTiff ? toAsset(bytesPath(file.id, 'view')) : null}
          alt={file.filename}
          onError={() => setFailedPreview(file.id)}
        />
      </div>
    );
  }
  if (isPdf) {
    return <iframe src={src} title={file.filename} className="w-full flex-1 border-0" />;
  }
  if (isVideo) {
    return (
      // A viewer backdrop, not a surface: black is what makes an image or video
      // read as itself rather than tinted by whichever of the ~40 themes is on.
      // Neutral on purpose, so no token applies.
      // eslint-disable-next-line house/no-palette-literal
      <div className="flex flex-1 items-center justify-center bg-black p-6">
        <video src={src} controls className="max-h-full max-w-full" />
      </div>
    );
  }
  if (isAudio) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6">
        <audio src={src} controls className="w-full max-w-xl" />
        {file.summary && (
          <p className="max-w-md text-center text-xs italic text-muted-foreground">
            {file.summary}
          </p>
        )}
      </div>
    );
  }

  // A file the browser cannot show whose reader drew it (a DWG, DXF, DGN or
  // DWF drawing): that picture, an image file of its own, with the file's
  // download below it.
  if (preview) {
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        {/* The render is a PNG of several MB: its small copy shows first. */}
        <ZoomImage
          key={preview.fileId}
          full={toAsset(bytesPath(preview.fileId, 'raw'))}
          small={toAsset(bytesPath(preview.fileId, 'view'))}
          alt={`Preview of ${file.filename}`}
          onError={() => setFailedPreview(preview.fileId)}
        />
        <div className="flex flex-wrap items-center justify-center gap-3 border-t border-border px-4 py-2 text-xs text-muted-foreground">
          <span>A picture of this drawing, made when it was read.</span>
          <Button asChild size="sm" variant="outline">
            <a href={src} download={file.filename}>
              <Download /> Download {file.filename}
            </a>
          </Button>
          {file.summary && <p className="line-clamp-2 w-full text-center italic">{file.summary}</p>}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm text-muted-foreground">
      <p className="max-w-md text-center">
        {unreadHint(file.extraction) ?? 'Preview not available for this file type.'}
      </p>
      <Button asChild size="sm">
        <a href={src} download={file.filename}>
          <Download /> Download {file.filename}
        </a>
      </Button>
      {file.summary && <p className="max-w-md text-center text-xs italic">{file.summary}</p>}
    </div>
  );
}
