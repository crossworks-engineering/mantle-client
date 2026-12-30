import { useMemo, useState, type ReactNode } from 'react';
import { Download, Play, X } from 'lucide-react';
import { AppSandbox } from '@mantle/share-ui/app-sandbox';
import { TagPill } from '@mantle/web-ui/tag-pill';
import { Button } from '@mantle/web-ui/ui/button';
import { SurfaceErrorBoundary } from '@mantle/web-ui/ui/error-boundary';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@mantle/web-ui/ui/tabs';
import { AdoptAppDialog } from '@/components/app-nav/adopt-app-dialog';
import { AppLoader } from '@/components/app-nav/app-loader';
import { AppCover } from '@/components/app-nav/apps-gallery';
import type { KbHref } from '@/components/kb/kb-parts';
import {
  sharedAppPicture,
  sharedAppSandboxProps,
  type AppGuide,
  type SharedAppData,
  type SharedAppPreview,
  type SharedAppRef,
} from '@/lib/app-adopt';
import { sharedHref, type SharedBox, type SharedRef } from '@/lib/shared-boxes';
import { SharedPage, SharedPresent } from './shared-kb';

type AppProps = { at: SharedRef; box: SharedBox; app: SharedAppPreview };

/** One shared app before it is installed: how it looks, what it is, the Page
 *  or Present that explains it, and what a copy needs here. */
export function SharedAppPage({ at, box, app }: AppProps) {
  const [installing, setInstalling] = useState(false);
  const [running, setRunning] = useState(false);
  const ref: SharedAppRef = { peerId: at.box, appId: app.id, ws: at.ws ?? undefined };
  const install = (
    <Button onClick={() => setInstalling(true)} disabled={!app.published}>
      <Download />
      Install App
    </Button>
  );
  return (
    <>
      {running ? (
        <Trial
          app={app}
          from={ref}
          box={box}
          actions={
            <>
              {install}
              <Button variant="outline" onClick={() => setRunning(false)}>
                <X />
                Close preview
              </Button>
            </>
          }
        />
      ) : (
        <div className="@container min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable] scrollbar-thin">
          <article className="flex w-full flex-col gap-8 px-4 py-6 sm:px-8">
            <div className="flex flex-col gap-6 @3xl:flex-row @3xl:items-center @3xl:gap-8">
              <AppCover
                icon={app.icon}
                color={app.color}
                cover={
                  sharedAppPicture(at, app.id, 'cover', app.coverAt) ??
                  sharedAppPicture(at, app.id, 'preview', app.previewAt)
                }
                className="rounded-2xl border @3xl:max-w-2xl @3xl:flex-3"
              />
              <div className="flex min-w-0 flex-col gap-4 @3xl:flex-2">
                <h2 className="text-2xl font-bold tracking-tight text-balance break-words">
                  {app.title}
                </h2>
                <p className="text-pretty text-muted-foreground">
                  {app.description ?? 'No description yet.'}
                </p>
                {app.tags.length > 0 && (
                  <span className="flex flex-wrap gap-1">
                    {app.tags.map((t) => (
                      <TagPill key={t} tag={t} />
                    ))}
                  </span>
                )}
                <div className="flex w-full max-w-60 flex-col gap-2">
                  {install}
                  <Button
                    variant="outline"
                    onClick={() => setRunning(true)}
                    disabled={!app.published}
                  >
                    <Play />
                    Preview App
                  </Button>
                </div>
                {!app.published && (
                  <p className="text-sm text-muted-foreground">
                    This app is not published on {box.name} yet, so there is nothing to install.
                  </p>
                )}
              </div>
            </div>
            {app.guide ? (
              <Tabs defaultValue="overview">
                <TabsList className="max-w-full">
                  <TabsTrigger value="overview">Overview</TabsTrigger>
                  <TabsTrigger value="guide" className="min-w-0">
                    <span className="truncate">{app.guide.title}</span>
                  </TabsTrigger>
                </TabsList>
                <TabsContent value="overview" className="mt-5">
                  <Facts box={box} app={app} />
                </TabsContent>
                <TabsContent value="guide" className="mt-6">
                  <Guide at={at} box={box} guide={app.guide} />
                </TabsContent>
              </Tabs>
            ) : (
              <Facts box={box} app={app} />
            )}
          </article>
        </div>
      )}
      <AdoptAppDialog app={ref} title={app.title} open={installing} onOpenChange={setInstalling} />
    </>
  );
}

/** The app itself, running before anyone installs it. */
function Trial({
  app,
  from,
  box,
  actions,
}: {
  app: SharedAppPreview;
  from: SharedAppRef;
  box: SharedBox;
  actions: ReactNode;
}) {
  const [told, setTold] = useState<{ data: SharedAppData } | { error: string } | null>(null);
  const { peerId, appId, ws } = from;
  const sandbox = useMemo(
    () => sharedAppSandboxProps({ peerId, appId, ws }, setTold),
    [peerId, appId, ws],
  );
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b px-4 py-2">
        <p className="min-w-0 flex-1 basis-72 text-sm text-muted-foreground">
          <strong className="font-medium text-foreground">Preview.</strong>{' '}
          {told && 'data' in told ? trialNote(app, box, told.data) : 'It saves nothing.'}
        </p>
        <div className="flex flex-wrap gap-2">{actions}</div>
      </div>
      <div className="min-h-0 flex-1" data-testid="shared-app-trial">
        {told && 'error' in told ? (
          <p role="alert" className="p-6 text-sm text-muted-foreground">
            {told.error}
          </p>
        ) : (
          <SurfaceErrorBoundary label="this preview" resetKeys={[appId]}>
            <AppSandbox
              appId={appId}
              {...sandbox}
              frame="viewport"
              loader={<AppLoader title={app.title} icon={app.icon} color={app.color} />}
            />
          </SurfaceErrorBoundary>
        )}
      </div>
    </div>
  );
}

function trialNote(app: SharedAppPreview, box: SharedBox, data: SharedAppData): string {
  if (!app.hasData) return 'It saves nothing.';
  return data === 'source'
    ? `You see the data on ${box.name}, read only.`
    : `${box.name} does not share the data of this app, so it starts empty. What you enter is not kept.`;
}

/** The Page or Present that explains the app, read from its box. */
function Guide({ at, box, guide }: { at: SharedRef; box: SharedBox; guide: AppGuide }) {
  const href: KbHref = (to) =>
    to?.item
      ? sharedHref(at, SCREEN_OF[to.item.kind], { item: to.item.id })
      : sharedHref(at, 'apps');
  return guide.kind === 'page' ? (
    <SharedPage at={at} box={box} id={guide.id} href={href} />
  ) : (
    <SharedPresent at={at} box={box} id={guide.id} />
  );
}

const SCREEN_OF = { page: 'pages', file: 'files', present: 'present' } as const;

function Facts({ box, app }: Omit<AppProps, 'at'>) {
  return (
    <dl className="flex flex-col divide-y rounded-xl border text-sm">
      <Fact name="Your copy">
        It is your own app, and you can change it. It starts as a draft, and you publish it.{' '}
        {box.name} does not see it, and a change there reaches it only when you ask for it.
      </Fact>
      <Fact name="Data">
        {app.hasData
          ? `It keeps data of its own. Your copy starts empty: the data stays on ${box.name}.`
          : 'It keeps no data of its own.'}
      </Fact>
      <Fact name="Tools">
        <SharedAppTools tools={app.tools} />
      </Fact>
    </dl>
  );
}

function SharedAppTools({ tools }: { tools: SharedAppPreview['tools'] }) {
  if (tools.here.length + tools.missing.length === 0) return <>It asks for no tools.</>;
  return (
    <>
      {tools.here.length > 0 && (
        <p>
          It asks for {tools.here.join(', ')}. A copy starts with none: an Admin user grants them
          after a look at the code.
        </p>
      )}
      {tools.missing.length > 0 && (
        <p>It also asks for tools that this box does not have: {tools.missing.join(', ')}.</p>
      )}
    </>
  );
}

function Fact({ name, children }: { name: string; children: ReactNode }) {
  return (
    <div className="grid gap-1 px-4 py-3 sm:grid-cols-[7rem_minmax(0,1fr)]">
      <dt className="font-medium">{name}</dt>
      <dd className="min-w-0 space-y-1 break-words text-muted-foreground">{children}</dd>
    </div>
  );
}
