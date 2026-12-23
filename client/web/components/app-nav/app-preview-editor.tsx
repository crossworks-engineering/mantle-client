'use client';

/**
 * The picture of the running app that a linked box sees before it adopts
 * the app (brain task f06dfc45, phase 3), on the Info panel's About tab. It
 * is taken by hand, since it shows the app with its data.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Camera, ImageOff } from 'lucide-react';
import { ApiError, apiSend } from '@mantle/web-ui/api-fetch';
import { useAssetUrl } from '@mantle/web-ui/hooks/use-asset-url';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { AppDetail } from '@mantle/client-types';
import type { WithAdopted } from '@/lib/app-adopt';
import { itemAccess } from '@/lib/item-access';

export function AppPreviewEditor({ app }: { app: AppDetail & WithAdopted }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const assetUrl = useAssetUrl();
  const [busy, setBusy] = useState<'take' | 'remove' | null>(null);
  // An older brain sends no previewAt; an app with no live build has no face.
  if (app.previewAt === undefined || !app.publishedBuild?.ok || !itemAccess(app).edit) return null;

  async function change(what: 'take' | 'remove') {
    setBusy(what);
    try {
      await apiSend(`/api/apps/${app.id}/preview`, what === 'take' ? 'POST' : 'DELETE');
      await queryClient.invalidateQueries({ queryKey: ['apps'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not change the picture.');
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label="Preview picture" className="mt-6 flex flex-col gap-2 border-t pt-4">
      <h3 className="font-medium">Preview picture</h3>
      <p className="text-xs text-muted-foreground">
        A box you share this app with shows this picture before someone adopts it. It shows the app
        with its data, as you see it now.
      </p>
      {app.previewAt ? (
        // eslint-disable-next-line @next/next/no-img-element -- the brain serves it, sized already
        <img
          src={assetUrl(`/api/apps/${app.id}/preview?at=${encodeURIComponent(app.previewAt)}`)}
          alt="The running app, as linked boxes see it"
          className="aspect-[16/9] w-full rounded-xl border object-cover"
        />
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          size="xs"
          variant="outline"
          disabled={busy !== null}
          onClick={() => void change('take')}
        >
          {busy === 'take' ? <Spinner /> : <Camera />}
          {busy === 'take'
            ? 'Taking the picture'
            : app.previewAt
              ? 'Take a new picture'
              : 'Take a picture'}
        </Button>
        {app.previewAt ? (
          <Button
            size="xs"
            variant="ghost"
            disabled={busy !== null}
            onClick={() => void change('remove')}
          >
            <ImageOff />
            Remove it
          </Button>
        ) : null}
      </div>
    </section>
  );
}
