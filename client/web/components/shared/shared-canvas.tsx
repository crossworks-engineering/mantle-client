'use client';

import type { Ref } from 'react';
import { CanvasSandbox } from '@mantle/share-ui/canvas-sandbox';
import { apiUrl, withAuth } from '@mantle/web-ui/api-fetch';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { sharedCanvasBase, sharedFilePath, type SharedRef } from '@/lib/shared-boxes';

/**
 * A Present canvas of a shared workspace, live: it runs in a sandbox frame of
 * this box, which reads its source from the box that shares it (mantle
 * docs/federation.md, "Presents of a shared workspace"). It fills the space
 * it gets. What it saves with `mantle.data` stays on its own box, so here
 * each such call is refused and it shows without its saved data.
 */
export function SharedCanvas({
  at,
  id,
  title,
  reloadKey,
  frameRef,
  onReady,
  onDown,
}: {
  at: SharedRef;
  id: string;
  title: string;
  /** A new value starts the canvas again. */
  reloadKey?: number | string;
  frameRef?: Ref<HTMLIFrameElement>;
  onReady?: () => void;
  onDown?: () => void;
}) {
  const base = apiUrl(sharedCanvasBase(at, id));
  return (
    <CanvasSandbox
      presentId={id}
      apiBase={base}
      // The ticket names the workspace; the frame reads it from the ticket.
      fetcher={(input, init) =>
        fetch(
          at.ws && input === `${base}/frame-ticket` ? `${input}?ws=${at.ws}` : input,
          withAuth(init),
        )
      }
      reloadKey={reloadKey}
      title={title}
      frameRef={frameRef}
      loader={<Spinner />}
      onReady={onReady}
      onDown={onDown}
      dataApi={false}
      media={(fileId) => apiUrl(sharedFilePath(at, fileId, 'raw'))}
    />
  );
}
