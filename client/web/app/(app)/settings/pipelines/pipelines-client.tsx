'use client';

import { useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Bot,
  CircleAlert,
  FileInput,
  Plus,
  Shuffle,
  Split,
  Workflow,
  type LucideIcon,
} from 'lucide-react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import {
  ListCard,
  ListCardMeta,
  ListCardSnippet,
  ListCardTitle,
} from '@mantle/web-ui/ui/list-card';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { cn } from '@mantle/web-ui/lib/utils';
import { HeaderInfoButton, HeaderPill, ItemHeader } from '@/components/layout/item-header';
import { ListSearchBar, ListSearchEmpty, useListQuery } from '@/components/list-search';
import {
  COUNTS_PARTIAL,
  PIPELINES_PATH,
  canChange,
  countText,
  filterPipelines,
  isOwn,
  olderText,
  problemOf,
  readsText,
  roleWord,
  usedInText,
  type PipelineList,
  type PipelineRow,
} from '@/lib/pipelines';
import { AddPipelineDialog } from './add-pipeline-dialog';
import { OwnHeaderButtons, PipelineDetail, ProblemLine } from './pipeline-detail';

/** What a pipeline does, said once: in the header's Info, and when none is open. */
const PIPELINE_LINE = 'A pipeline reads a file into its database when the file is uploaded.';

/**
 * Settings > Pipelines: one GET for the list. The list is a card per
 * pipeline; the open card's detail sits on the right, where an Admin sets a
 * reader's or a Transformer's options, switches it off in a workspace, and
 * tests it on one file. A router shows its facts only.
 */
export function PipelinesClient() {
  const query = useQuery({
    queryKey: [PIPELINES_PATH],
    queryFn: () => apiFetch<PipelineList>(PIPELINES_PATH),
  });
  if (query.isPending) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
        <p>Could not load the pipelines.</p>
        <Button variant="outline" size="sm" onClick={() => query.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  return <PipelinesScreen list={query.data} />;
}

/** The icon and the pill tone of each role; a kind with none is plain. */
const ROLE_ICON: Readonly<Record<string, LucideIcon>> = {
  router: Split,
  reader: FileInput,
  after: Shuffle,
  agent: Bot,
};
const ROLE_TONE: Readonly<Record<string, string>> = {
  router: 'border-info/50 text-info-ink',
  reader: 'border-primary/50 text-primary-ink',
  after: 'border-success/50 text-success-ink',
  agent: 'border-foreground/30 text-foreground',
};
const PLAIN_TONE = 'border-muted-foreground/40 text-muted-foreground';

function RoleIcon({ kind }: { kind: string }) {
  const Icon = (Object.hasOwn(ROLE_ICON, kind) && ROLE_ICON[kind]) || Workflow;
  return <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />;
}

/** The role in a pill: Router, Reader, Transformer, Agent. */
function RolePill({ kind, className }: { kind: string; className?: string }) {
  return (
    <span
      data-role={kind}
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-[11px] font-medium leading-4',
        (Object.hasOwn(ROLE_TONE, kind) && ROLE_TONE[kind]) || PLAIN_TONE,
        className,
      )}
    >
      {roleWord(kind)}
    </span>
  );
}

/** "12 files"; a dash alone when the count is not known, as the detail
 *  shows it; nothing for a row that has no files of its own (a router). */
function filesText(p: PipelineRow): string | null {
  if (p.files === null) return canChange(p) ? countText(null) : null;
  return p.files === 1 ? '1 file' : `${countText(p.files)} files`;
}

/** The list on the left, the open pipeline on the right. */
export function PipelinesScreen({ list }: { list: PipelineList }) {
  const search = useListQuery();
  const shown = useMemo(
    () => filterPipelines(list.pipelines, search.query),
    [list.pipelines, search.query],
  );
  // Deep link: ?selected=<id> preselects that pipeline (initial state only,
  // as Peers does); else the first one is open from the start, so a search
  // never moves the open pipeline (and its unsaved edits), as Tools does.
  // `shown[0]` only covers a picked row that has gone from the list.
  const searchParams = useSearchParams();
  const [pickedId, setPickedId] = useState<string | null>(() => {
    const want = searchParams.get('selected')?.trim();
    return want && list.pipelines.some((p) => p.id === want)
      ? want
      : (list.pipelines[0]?.id ?? null);
  });
  const open = list.pipelines.find((p) => p.id === pickedId) ?? shown[0] ?? null;
  const [adding, setAdding] = useState(false);

  return (
    <MasterDetail
      id="settings-pipelines"
      // No `detailFills`: the detail is a form, and the 672px default measure
      // keeps it off 1200px line lengths (§8).
      list={
        <>
          {/* Add sits in its own row above the search, as Tool groups has
              New: the search row keeps its count. */}
          <div className="flex items-center justify-between gap-2 border-b border-border p-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
              Pipelines
            </h2>
            <Button type="button" size="sm" onClick={() => setAdding(true)}>
              <Plus /> Add
            </Button>
          </div>
          <AddPipelineDialog
            open={adding}
            onOpenChange={setAdding}
            rows={list.pipelines}
            onAdded={(id) => setPickedId(id)}
          />
          <ListSearchBar
            query={search.query}
            onQuery={search.setQuery}
            inputRef={search.inputRef}
            placeholder="Search pipelines…"
            shown={shown.length}
            total={list.pipelines.length}
            noun={['pipeline', 'pipelines']}
          />
          {list.countsPartial && (
            <p className="border-b border-border px-3 py-2 text-xs text-muted-foreground">
              {COUNTS_PARTIAL}
            </p>
          )}
          <div className="space-y-2 p-3 md:min-h-0 md:flex-1 md:overflow-y-auto md:scrollbar-thin">
            {list.pipelines.length === 0 ? (
              <p className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-8 text-center text-sm text-muted-foreground">
                No pipelines on this box.
              </p>
            ) : shown.length === 0 ? (
              <ListSearchEmpty noun="pipelines" onClear={search.clear} />
            ) : (
              shown.map((p) => (
                <PipelineCard
                  key={p.id}
                  p={p}
                  selected={open?.id === p.id}
                  onClick={() => setPickedId(p.id)}
                />
              ))
            )}
          </div>
        </>
      }
      detail={
        open ? (
          <div>
            <ItemHeader
              sticky
              visual={<RoleIcon kind={open.kind} />}
              title={open.name}
              badges={
                <>
                  <RolePill kind={open.kind} />
                  {isOwn(open) && <HeaderPill>Own</HeaderPill>}
                </>
              }
              iconActions={
                <>
                  <HeaderInfoButton label="About this pipeline">
                    <p className="break-all font-mono text-xs">{open.id}</p>
                    <p className="text-xs text-muted-foreground">{PIPELINE_LINE}</p>
                  </HeaderInfoButton>
                  {isOwn(open) && <OwnHeaderButtons key={`own:${open.id}`} p={open} />}
                </>
              }
            />
            <div className="space-y-6 p-6">
              {problemOf(open) && <ProblemLine key={`problem:${open.id}`} p={open} />}
              <PipelineDetail key={`${open.id}@${open.version}`} row={open} />
            </div>
          </div>
        ) : (
          <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
            {PIPELINE_LINE}
          </div>
        )
      }
    />
  );
}

/**
 * One pipeline's card: its role icon, name and role pill; the version, what
 * it reads and its files; "Off in N" and the older line when they hold; the
 * description.
 */
function PipelineCard({
  p,
  selected = false,
  onClick,
}: {
  p: PipelineRow;
  selected?: boolean;
  onClick?: () => void;
}) {
  const kind = p.kind;
  const files = filesText(p);
  const older = olderText(p.older);
  const off = canChange(p) && p.offIn.length > 0 ? usedInText(p) : null;
  const description = p.description;
  const problem = problemOf(p);
  return (
    <ListCard selected={selected} onClick={onClick}>
      <div className="flex items-center gap-2">
        <RoleIcon kind={kind} />
        <ListCardTitle>{p.name}</ListCardTitle>
        {problem && (
          <CircleAlert
            className="size-3.5 shrink-0 text-warning-ink"
            role="img"
            aria-label="Does not run: see its detail"
          />
        )}
        <span className="ml-auto flex shrink-0 items-center gap-1">
          {isOwn(p) && <HeaderPill>Own</HeaderPill>}
          <RolePill kind={kind} />
        </span>
      </div>
      <ListCardMeta>
        <span className="font-mono">{p.version}</span>
        {' · '}
        {readsText(p.reads)}
        {files && ` · ${files}`}
      </ListCardMeta>
      {description && <ListCardSnippet>{description}</ListCardSnippet>}
      {(off || older) && (
        <div className="mt-1.5 flex items-center gap-2 text-xs">
          {off && <HeaderPill>{off}</HeaderPill>}
          {older && <span className="min-w-0 truncate text-warning-ink">{older}</span>}
        </div>
      )}
    </ListCard>
  );
}
