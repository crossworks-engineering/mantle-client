'use client';

/**
 * The Page or Present that explains an app, on the Info panel's About tab
 * (brain task f06dfc45): a linked box shows it before someone installs the
 * app. It opens by its own access, so only who may read it sees it.
 */
import { useDeferredValue, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BookOpen, FileText, Presentation } from 'lucide-react';
import { ApiError, apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@mantle/web-ui/ui/dialog';
import { Input } from '@mantle/web-ui/ui/input';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { AppDetail } from '@mantle/client-types';
import type { AppGuide, WithAdopted } from '@/lib/app-adopt';
import { itemAccess } from '@/lib/item-access';

/** The most rows of each kind the picker shows: a search finds the rest. */
const SHOWN = 20;

const ICON = { page: FileText, present: Presentation };

export function AppGuideEditor({ app }: { app: AppDetail & WithAdopted }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [picking, setPicking] = useState(false);
  const [busy, setBusy] = useState(false);
  // An older brain sends no guide.
  if (app.guide === undefined || !itemAccess(app).edit) return null;
  const guide = app.guide;

  async function set(guideId: string | null) {
    setPicking(false);
    setBusy(true);
    try {
      await apiSend(`/api/apps/${app.id}`, 'PATCH', { guideId });
      await queryClient.invalidateQueries({ queryKey: ['apps'] });
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not change the guide.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Guide" className="mt-6 flex flex-col gap-2 border-t pt-4">
      <h3 className="font-medium">Guide</h3>
      <p className="text-xs text-muted-foreground">
        A Page or a Present that explains this app. People on a linked box see it before they
        install the app, if they may read it: keep it in the same workspace as the app.
      </p>
      {guide ? <GuideLine guide={guide} /> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button size="xs" variant="outline" disabled={busy} onClick={() => setPicking(true)}>
          {busy ? <Spinner /> : <BookOpen />}
          {guide ? 'Choose another' : 'Choose a Page or Present'}
        </Button>
        {guide ? (
          <Button size="xs" variant="ghost" disabled={busy} onClick={() => void set(null)}>
            Remove it
          </Button>
        ) : null}
      </div>
      <Dialog open={picking} onOpenChange={setPicking}>
        {picking ? <GuidePicker onPick={(id) => void set(id)} /> : null}
      </Dialog>
    </section>
  );
}

function GuideLine({ guide }: { guide: AppGuide }) {
  const Icon = ICON[guide.kind];
  return (
    <p className="flex min-w-0 items-center gap-2">
      <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span className="truncate">{guide.title}</span>
    </p>
  );
}

type Row = { id: string; title: string };

function GuidePicker({ onPick }: { onPick: (id: string) => void }) {
  const [typed, setTyped] = useState('');
  const q = useDeferredValue(typed.trim());
  const list = useQuery({
    queryKey: ['app-guide-picker', q],
    queryFn: async (): Promise<AppGuide[]> => {
      const query = q ? `?q=${encodeURIComponent(q)}` : '';
      const [presents, pages] = await Promise.all([
        apiFetch<{ presents: Row[] }>(`/api/presents${query}`),
        apiFetch<{ pages: Row[] }>(`/api/pages${query}`),
      ]);
      const rows = (found: Row[], kind: AppGuide['kind']) =>
        found.slice(0, SHOWN).map(({ id, title }) => ({ id, title, kind }));
      return [...rows(presents.presents, 'present'), ...rows(pages.pages, 'page')];
    },
    placeholderData: (before) => before,
  });
  return (
    <DialogContent className="sm:max-w-md">
      <DialogHeader>
        <DialogTitle>Choose a guide</DialogTitle>
        <DialogDescription>The Page or Present that explains this app.</DialogDescription>
      </DialogHeader>
      <Input
        autoFocus
        value={typed}
        onChange={(ev) => setTyped(ev.target.value)}
        placeholder="Search Pages and Presents"
        aria-label="Search Pages and Presents"
      />
      <div className="-mx-2 max-h-80 overflow-y-auto scrollbar-thin">
        {list.data ? (
          list.data.map((guide) => (
            <RowButton key={guide.id} onClick={() => onPick(guide.id)} className="px-2 py-1.5">
              <GuideLine guide={guide} />
            </RowButton>
          ))
        ) : list.isError ? (
          <p className="px-2 text-sm text-muted-foreground">Could not read the list. Try again.</p>
        ) : (
          <Spinner />
        )}
        {list.data?.length === 0 ? (
          <p className="px-2 text-sm text-muted-foreground">Nothing found.</p>
        ) : null}
      </div>
    </DialogContent>
  );
}
