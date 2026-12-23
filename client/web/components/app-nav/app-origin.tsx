'use client';

/**
 * Where an adopted app came from, on the Info panel's About tab (brain task
 * f06dfc45, phase 3), and the step to its newest version there. The source
 * is asked while the panel is open, never in the background. An update goes
 * into the draft, so the live app keeps its code until someone publishes.
 */
import { useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDownToLine, GitCommitHorizontal } from 'lucide-react';
import { ApiError, apiSend } from '@mantle/web-ui/api-fetch';
import { formatDate } from '@mantle/web-ui/lib/format-datetime';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@mantle/web-ui/ui/alert-dialog';
import { Button } from '@mantle/web-ui/ui/button';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { AppDetail } from '@mantle/client-types';
import {
  hasNewerVersion,
  sharedAppQuery,
  updateFromSource,
  type AppAdoptedFrom,
  type UpdateAnswers,
  type UpdateQuestion,
  type WithAdopted,
} from '@/lib/app-adopt';
import { appCodeErrorText, canChangeAppCode } from '@/lib/apps-screen';
import { itemHref } from '@/components/layout/use-item-address';

/** Publish an adopted app's draft: the one act that makes code from another
 *  box run here. For a login without the editor; its errors are the brain's
 *  own words. */
export function PublishAdopted({ app }: { app: AppDetail }) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState(false);
  // Another login wrote the draft: the brain says who, and the next press
  // is the yes.
  const [anyway, setAnyway] = useState(false);

  async function publish() {
    setBusy(true);
    try {
      await apiSend(
        `/api/apps/${app.id}/publish`,
        'POST',
        anyway ? { confirmOtherAuthor: true } : {},
      );
      toast.success('Published. The live app is updated.');
      await queryClient.invalidateQueries({ queryKey: ['apps'] });
    } catch (err) {
      if (err instanceof ApiError && err.body?.reason === 'draft_other_author') setAnyway(true);
      toast.error(appCodeErrorText(err, 'Publish failed.'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" disabled={busy} onClick={() => void publish()}>
      {busy ? <Spinner /> : <GitCommitHorizontal />}
      {busy ? 'Building and publishing' : anyway ? 'Publish anyway' : 'Publish'}
    </Button>
  );
}

/** `editor`: the login has the app editor, where it compares the draft and
 *  publishes. */
export function AppOrigin({ app, editor }: { app: AppDetail & WithAdopted; editor: boolean }) {
  return app.adoptedFrom ? <Origin app={app} from={app.adoptedFrom} editor={editor} /> : null;
}

function Origin({
  app,
  from,
  editor,
}: {
  app: AppDetail & WithAdopted;
  from: AppAdoptedFrom;
  editor: boolean;
}) {
  const toast = useToast();
  const queryClient = useQueryClient();
  const canUpdate = canChangeAppCode(app);
  const held = app.manifest?.toolSlugs ?? [];
  const source = useQuery({ ...sharedAppQuery(from), enabled: canUpdate });
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<UpdateQuestion | null>(null);
  const [answers, setAnswers] = useState<UpdateAnswers>({});

  /** `said`: what the person said yes to so far. */
  async function update(said: UpdateAnswers) {
    setBusy(true);
    setAnswers(said);
    try {
      const res = await updateFromSource(app.id, said);
      if ('ask' in res) return setAsk(res.ask);
      await queryClient.invalidateQueries({ queryKey: ['apps'] });
      if (res.done.buildOk) toast.success('The new version is in the draft.');
      else toast.info('The new version is in the draft, but it does not build here yet.');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'Could not get the new version.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-label="Where it came from" className="mb-4 space-y-2 rounded-xl border p-3">
      <p>
        Adopted from <span className="font-medium">{from.box}</span> on {formatDate(from.at)}.
      </p>
      {app.adoptedNextVersion && canUpdate ? (
        <>
          <p className="text-xs text-muted-foreground">
            A newer version waits in the draft.{' '}
            {held.length > 0 && `It runs with the tools this app has: ${held.join(', ')}. `}
            {editor ? (
              <Link
                href={itemHref('apps', app.id, true)}
                className="font-medium text-foreground underline underline-offset-2"
              >
                Look at it and publish
              </Link>
            ) : null}
          </p>
          {editor ? null : <PublishAdopted app={app} />}
        </>
      ) : null}
      {!canUpdate ? null : source.data ? (
        hasNewerVersion(app, source.data) ? (
          <>
            <p className="text-xs text-muted-foreground">
              {from.box} has a newer version. It goes into the draft, after a backup, and the live
              app does not change until you publish. Changes you made to this copy are not in it,
              and its tools run at team rules until an Admin user trusts them again.
            </p>
            <Button size="xs" variant="outline" disabled={busy} onClick={() => void update({})}>
              {busy ? <Spinner /> : <ArrowDownToLine />}
              {busy ? 'Getting the new version' : 'Get the new version'}
            </Button>
          </>
        ) : app.adoptedNextVersion ? null : (
          <p className="text-xs text-muted-foreground">It has the newest version from there.</p>
        )
      ) : source.isError ? (
        <p className="text-xs text-muted-foreground">
          {from.box} did not answer, so a newer version is not known.
        </p>
      ) : null}
      <UpdateQuestionDialog
        ask={ask}
        box={from.box}
        onClose={() => setAsk(null)}
        onYes={(q) => {
          setAsk(null);
          void update({
            ...answers,
            ...(q.reason === 'draft' ? { discardDraft: true } : { schemaHash: q.schema.hash }),
          });
        }}
      />
    </section>
  );
}

function UpdateQuestionDialog({
  ask,
  box,
  onClose,
  onYes,
}: {
  ask: UpdateQuestion | null;
  box: string;
  onClose: () => void;
  onYes: (ask: UpdateQuestion) => void;
}) {
  return (
    <AlertDialog open={ask !== null} onOpenChange={(o) => !o && onClose()}>
      {ask ? (
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {ask.reason === 'draft' ? 'Replace the draft?' : 'Change the database now?'}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {ask.reason === 'draft'
                ? 'This app has work that is not published. The new version replaces it. A backup is kept in History.'
                : `The new version changes the app's database. This script from ${box} runs on the data here at once, before you publish. A backup with the data is kept in History.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {ask.reason === 'schema' ? (
            <pre
              // A long script scrolls by keyboard too.
              tabIndex={0}
              aria-label="The script"
              className="max-h-64 overflow-auto scrollbar-thin rounded-md border bg-muted/50 p-3 font-mono text-xs whitespace-pre-wrap"
            >
              {ask.schema.sql}
            </pre>
          ) : null}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => onYes(ask)}>
              {ask.reason === 'draft' ? 'Replace the draft' : 'Back up and run it'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      ) : null}
    </AlertDialog>
  );
}
