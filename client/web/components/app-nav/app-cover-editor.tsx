'use client';

/**
 * The header picture of an app, on the Info panel's About tab (brain task
 * f06dfc45): on its Gallery card, and on its page on a linked box. An image
 * (a logo), a screenshot of the running app, or one that the box's image
 * worker draws from the app's name and description; and back to the icon.
 */
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, ImageOff, ImageUp, Sparkles } from 'lucide-react';
import { ApiError, apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { AppDetail } from '@mantle/client-types';
import { appCoverPath, type WithCover } from '@/lib/apps-gallery';
import { itemAccess } from '@/lib/item-access';
import { AppCover } from './apps-gallery';

type Change = 'draw' | 'take' | 'remove' | File;

export function AppCoverEditor({
  app,
  generate,
}: {
  app: AppDetail & WithCover;
  /** Generate spends on the box's key: an Admin's, as the brain's is. */
  generate: boolean;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<Change | null>(null);
  const file = useRef<HTMLInputElement>(null);
  // An older brain sends no coverAt and has no route for it.
  const canChange = app.coverAt !== undefined && itemAccess(app).edit;

  async function change(what: Change) {
    setBusy(what);
    try {
      const path = `/api/apps/${app.id}/cover`;
      if (what === 'draw') await apiSend(path, 'POST');
      else if (what === 'take') await apiSend(`${path}?from=app`, 'PUT');
      else if (what === 'remove') await apiSend(path, 'DELETE');
      else {
        await apiFetch(path, {
          method: 'PUT',
          body: what,
          headers: { 'content-type': what.type || 'application/octet-stream' },
        });
      }
      // The open app and the Gallery's list are both under this key.
      await queryClient.invalidateQueries({ queryKey: ['apps'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not change the header picture.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mb-4 flex flex-col gap-2">
      <AppCover
        icon={app.icon ?? null}
        color={app.color ?? null}
        cover={appCoverPath(app.id, app)}
        className="rounded-xl border"
      />
      {canChange ? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            size="xs"
            variant="outline"
            disabled={busy !== null}
            onClick={() => file.current?.click()}
          >
            {busy instanceof File ? <Spinner /> : <ImageUp />}
            Choose an image
          </Button>
          {/* A file dialog has no kit control: the button above opens it. */}
          <input
            ref={file}
            type="file"
            accept="image/*"
            hidden
            aria-label="Header image"
            onChange={(ev) => {
              const picked = ev.target.files?.[0];
              // The same file again is a new choice.
              ev.target.value = '';
              if (picked) void change(picked);
            }}
          />
          {app.publishedBuild?.ok ? (
            <Button
              size="xs"
              variant="outline"
              disabled={busy !== null}
              onClick={() => void change('take')}
            >
              {busy === 'take' ? <Spinner /> : <Camera />}
              {busy === 'take' ? 'Taking the picture' : 'Take a screenshot'}
            </Button>
          ) : null}
          {generate ? (
            <Button
              size="xs"
              variant="outline"
              disabled={busy !== null}
              onClick={() => void change('draw')}
            >
              {busy === 'draw' ? <Spinner /> : <Sparkles />}
              {busy === 'draw' ? 'Drawing the picture' : 'Generate'}
            </Button>
          ) : null}
          {app.coverAt ? (
            <Button
              size="xs"
              variant="ghost"
              disabled={busy !== null}
              onClick={() => void change('remove')}
            >
              <ImageOff />
              Use the icon
            </Button>
          ) : null}
          {app.publishedBuild?.ok ? (
            <p className="w-full text-xs text-muted-foreground">
              A screenshot shows the app with its data, as you see it now. Everyone who sees the app
              sees the picture, also on linked boxes.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
