'use client';

/**
 * The header picture of an app's Gallery card, on the Info panel's About tab
 * (brain task f06dfc45): what the card shows now, Generate header (the box's
 * image worker draws one from the app's name and description), and back to
 * the icon. The panel is an Admin's, as the brain's Generate is.
 */
import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { ImageOff, Sparkles } from 'lucide-react';
import { ApiError, apiSend } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { AppDetail } from '@mantle/client-types';
import { appCoverPath, type WithCover } from '@/lib/apps-gallery';
import { itemAccess } from '@/lib/item-access';
import { AppCover } from './apps-gallery';

export function AppCoverEditor({ app }: { app: AppDetail & WithCover }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<'make' | 'remove' | null>(null);
  // An older brain sends no coverAt and has no route for it.
  const canChange = app.coverAt !== undefined && itemAccess(app).edit;

  async function change(what: 'make' | 'remove') {
    setBusy(what);
    try {
      await apiSend(`/api/apps/${app.id}/cover`, what === 'make' ? 'POST' : 'DELETE');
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
            onClick={() => void change('make')}
          >
            {busy === 'make' ? <Spinner /> : <Sparkles />}
            {busy === 'make'
              ? 'Drawing the header'
              : app.coverAt
                ? 'Generate a new header'
                : 'Generate header'}
          </Button>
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
        </div>
      ) : null}
    </div>
  );
}
