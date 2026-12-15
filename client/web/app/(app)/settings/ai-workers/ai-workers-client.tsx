'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Plus, Trash2 } from 'lucide-react';
import type { AiWorkerConfig, AiWorkerDTO, AiWorkerKind } from '@mantle/client-types';
import { getProvider } from '@mantle/voice-client';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { buildWorkerBody, mergeParams } from '@/lib/ai-worker-form';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { Button } from '@mantle/web-ui/ui/button';
import { Switch } from '@mantle/web-ui/ui/switch';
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
import { useToast } from '@mantle/web-ui/ui/toast';
import { ListCard, ListCardTitle } from '@mantle/web-ui/ui/list-card';
import { MasterDetail } from '@mantle/web-ui/ui/master-detail';
import { WorkerForm } from './worker-form';
import { ExtractorThroughput } from './extractor-throughput';
import { SearchLanguagesSetting } from './search-languages';
import { ProviderAlertCard } from '@/components/needs-you/provider-alert-card';
import { useProviderAlerts } from '@/components/needs-you/use-provider-alerts';
import { HeaderIconButton, HeaderInfoButton, ItemHeader } from '@/components/layout/item-header';

type KeyOption = { id: string; service: string; label: string; masked: string };

/** Display metadata per kind — section label + one-liner. */
const KIND_META: Record<AiWorkerKind, { label: string; description: string }> = {
  reflector: {
    label: 'Reflector',
    description: 'Learns from chats and writes rules to the Journal.',
  },
  extractor: {
    label: 'Extractor',
    description: 'Reads each new item for a summary, entities and facts.',
  },
  summarizer: {
    label: 'Summarizer',
    description: 'Rolls chats into topic summaries.',
  },
  narrator: {
    label: 'Narrator',
    description: 'Puts the live thought trail in the assistant’s voice.',
  },
  suggester: {
    label: 'Follow-up suggester',
    description: 'Offers a follow-up question after a reply.',
  },
  tts: {
    label: 'Voice (TTS)',
    description: 'Spoken replies.',
  },
  stt: {
    label: 'Transcription (STT)',
    description: 'Turns voice messages into text.',
  },
  vision: {
    label: 'Vision',
    description: 'Reads images: whiteboards, receipts, photos.',
  },
  document: {
    label: 'Document (PDF)',
    description: 'Reads PDFs, tables included.',
  },
  image_gen: {
    label: 'Image generation',
    description: 'Text to image.',
  },
  embedding: {
    label: 'Embedding',
    description: 'Turns text into vectors for search.',
  },
  search: {
    label: 'Web search',
    description: 'Fast web search for most lookups.',
  },
  search_advanced: {
    label: 'Deep web search',
    description: 'A stronger, slower web search for hard questions.',
  },
  decider: {
    label: 'Decider (typed decisions)',
    description: 'Experimental. Returns a choice or a score, not text.',
  },
  translator: {
    label: 'Translator',
    description: 'Runs the translate tool, when asked.',
  },
  scan_reader: {
    label: 'Scan reader',
    description: 'Reads scanned PDF pages. Needs a key for the provider of its model.',
  },
  reranker: {
    label: 'Reranker',
    description: 'Puts the passages a search found in the best order.',
  },
  // Retired in the brain (2026-12-10): no code asks it and no new worker of
  // it is made. The kind stays in the type for the rows that have it.
  doclang_reader: {
    label: 'DocLang reader (retired)',
    description: 'Retired. No worker of this kind runs.',
  },
};

// Note: this is a plain string[] (not a Record key set), so TS doesn't
// enforce exhaustiveness. When a new kind lands in the enum, ADD IT HERE
// or it'll be silently absent from the sidebar list.
const KIND_ORDER: AiWorkerKind[] = [
  'tts',
  'stt',
  'vision',
  'document',
  'scan_reader',
  'extractor',
  'summarizer',
  'reflector',
  'narrator',
  'suggester',
  'translator',
  // 'embedding' is retired as a worker kind — the embedder lives at
  // /settings/embedding (one config row, migration 0061). Hidden here.
  'image_gen',
  'search',
  'search_advanced',
  'decider',
  // 'reranker' is not listed: this screen has no form for its settings
  // (`pool`, `timeout_ms`) yet. The brain makes the worker and switches it;
  // `ai_worker_set` over MCP turns it off.
  // 'doclang_reader' is retired in the brain. Hidden here.
];

type Selection = { mode: 'edit'; id: string } | { mode: 'create'; kind: AiWorkerKind } | null;

export function AiWorkersClient() {
  const queryClient = useQueryClient();
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialSelectedId = searchParams.get('selected');

  // ── Reads ─────────────────────────────────────────────────────────────────
  const workersQuery = useQuery({
    queryKey: ['ai-workers'],
    queryFn: () => apiFetch<{ workers: AiWorkerDTO[] }>('/api/ai-workers').then((r) => r.workers),
  });
  const keysQuery = useQuery({
    queryKey: ['keys'],
    queryFn: () => apiFetch<{ keys: KeyOption[] }>('/api/keys').then((r) => r.keys),
  });
  const configQuery = useQuery({
    queryKey: ['ai-workers', 'config'],
    queryFn: () => apiFetch<AiWorkerConfig>('/api/ai-workers/config'),
  });
  const workers = useMemo(() => workersQuery.data ?? [], [workersQuery.data]);
  const keys = keysQuery.data ?? [];
  const nativeDocProviders = configQuery.data?.nativeDocProviders ?? [];
  const tailnetPeers = configQuery.data?.tailnetPeers ?? [];

  const [sel, setSel] = useState<Selection>(
    initialSelectedId ? { mode: 'edit', id: initialSelectedId } : null,
  );
  const [deleteTarget, setDeleteTarget] = useState<AiWorkerDTO | null>(null);

  // ── Mutations ───────────────────────────────────────────────────────────────
  // The form builds a FormData and calls action(fd); these wrappers turn it into
  // the JSON the endpoints want. Errors thrown here are caught by the form's
  // submit (which renders + toasts them), so no onError toast on the mutations.
  const createMutation = useMutation({
    mutationFn: (body: ReturnType<typeof buildWorkerBody>) =>
      apiSend<{ worker: AiWorkerDTO }>('/api/ai-workers', 'POST', body),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['ai-workers'] });
      setSel({ mode: 'edit', id: res.worker.id });
    },
  });
  const updateMutation = useMutation({
    mutationFn: async (vars: { id: string; body: ReturnType<typeof buildWorkerBody> }) => {
      await apiSend(`/api/ai-workers/${vars.id}`, 'PATCH', vars.body);
      // isDefault is its own atomic endpoint (PATCH ignores it).
      if (vars.body.isDefault) await apiSend(`/api/ai-workers/${vars.id}/default`, 'POST');
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['ai-workers'] }),
  });
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiSend(`/api/ai-workers/${id}`, 'DELETE'),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ai-workers'] });
      setSel(null);
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : 'Delete failed.'),
  });

  const createAction = (fd: FormData) =>
    createMutation.mutateAsync(buildWorkerBody(fd)).then(() => {});
  const updateAction = (id: string, fd: FormData) => {
    // Keep the params this form has no field for (see mergeParams).
    const body = buildWorkerBody(fd);
    const prev = workers.find((w) => w.id === id)?.params;
    return updateMutation.mutateAsync({
      id,
      body: { ...body, params: mergeParams(prev, body.params) },
    });
  };

  // After a create (?selected=newId deep-link) preselect that worker. The
  // param also accepts a worker KIND (?selected=summarizer / extractor / tts…)
  // — what the assistant links, since no tool lists worker ids — resolving to
  // the default worker of that kind (else the first) once the list arrives.
  // One-shot: workers refetch after every save, and re-resolving then would
  // stomp whatever the operator selected since.
  const deepLinkDoneRef = useRef(false);
  useEffect(() => {
    if (!initialSelectedId || deepLinkDoneRef.current) return;
    const byId = workers.find((w) => w.id === initialSelectedId);
    if (byId) {
      deepLinkDoneRef.current = true;
      setSel({ mode: 'edit', id: byId.id });
      return;
    }
    if (workers.length === 0) return; // list not in yet — try again when it is
    const ofKind = workers.filter((w) => w.kind === initialSelectedId);
    const hit = ofKind.find((w) => w.isDefault) ?? ofKind[0];
    deepLinkDoneRef.current = true;
    if (hit) setSel({ mode: 'edit', id: hit.id });
  }, [initialSelectedId, workers]);

  // Re-derive the edited worker from fresh query data so saves reflect immediately.
  const editWorker = sel?.mode === 'edit' ? (workers.find((w) => w.id === sel.id) ?? null) : null;
  const selectedId = sel?.mode === 'edit' ? sel.id : null;

  // Enabled / default-for-kind are header switches; reset on selection change
  // and inject into the form's submit (see WorkerForm).
  const [enabled, setEnabled] = useState(true);
  const [isDefault, setIsDefault] = useState(false);
  const selKey =
    sel?.mode === 'edit'
      ? `edit:${sel.id}`
      : sel?.mode === 'create'
        ? `create:${sel.kind}`
        : 'none';
  useEffect(() => {
    if (sel?.mode === 'edit') {
      const w = workers.find((x) => x.id === sel.id);
      setEnabled(w?.enabled ?? true);
      setIsDefault(w?.isDefault ?? false);
    } else if (sel?.mode === 'create') {
      setEnabled(true);
      setIsDefault(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selKey]);

  const alertSubjects = useProviderAlerts().map((a) => a.subject);
  const alertSubject = alertSubjects.includes('extraction')
    ? 'extraction'
    : alertSubjects.includes('decision')
      ? 'decision'
      : null;

  const confirmDelete = () => {
    if (!deleteTarget) return;
    const id = deleteTarget.id;
    setDeleteTarget(null);
    deleteMutation.mutate(id);
  };

  return (
    <>
      <MasterDetail
        id="settings-ai-workers"
        // The 340px this screen has always had.
        defaultListSize="340px"
        // No `detailFills`: the detail is the worker FORM, and the 672px
        // default measure is what keeps its fields off 1200px line lengths.
        list={
          <>
            <div className="border-b border-border p-3">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
                AI workers
              </h2>
            </div>
            <div className="space-y-4 p-3 md:flex-1 md:overflow-y-auto md:scrollbar-thin">
              {/* One alert: the extraction model failing (no credits, a refused
                  key) first, else the decider (a refused key, no privacy route). */}
              {alertSubject ? <ProviderAlertCard subject={alertSubject} /> : null}
              {workersQuery.isPending ? (
                <div className="flex flex-col items-center gap-3 px-4 py-10 text-sm text-muted-foreground">
                  <Spinner size={28} />
                  Loading workers…
                </div>
              ) : workersQuery.isError ? (
                <div className="space-y-2 rounded-md border border-destructive/30 bg-destructive/10 px-4 py-6 text-center text-sm text-destructive-ink">
                  <p>Couldn’t load workers: {workersQuery.error.message}</p>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => workersQuery.refetch()}
                  >
                    Retry
                  </Button>
                </div>
              ) : (
                KIND_ORDER.map((kind) => {
                  const meta = KIND_META[kind];
                  const items = workers.filter((w) => w.kind === kind);
                  return (
                    <section key={kind} className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2 px-1">
                        <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          {meta.label}
                        </h3>
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-6 px-2 text-xs"
                          onClick={() => setSel({ mode: 'create', kind })}
                        >
                          <Plus /> Add
                        </Button>
                      </div>
                      {items.length === 0 ? (
                        <p className="px-1 text-xs text-muted-foreground/60">None configured.</p>
                      ) : (
                        items.map((w) => {
                          const selected = selectedId === w.id;
                          return (
                            <ListCard
                              key={w.id}
                              onClick={() => setSel({ mode: 'edit', id: w.id })}
                              selected={selected}
                              dimmed={!w.enabled}
                            >
                              <div className="flex items-center gap-2">
                                {w.isDefault ? (
                                  <CheckCircle2
                                    className="size-4 shrink-0 text-success-ink"
                                    aria-label="Default for this kind"
                                  />
                                ) : (
                                  <span className="size-4 shrink-0" aria-hidden />
                                )}
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5">
                                    <ListCardTitle>{w.name}</ListCardTitle>
                                    {!w.enabled && (
                                      <span className="shrink-0 rounded-sm bg-muted px-1 text-[9px] uppercase tracking-wider text-muted-foreground">
                                        off
                                      </span>
                                    )}
                                  </div>
                                  <div className="flex items-center gap-1 truncate text-[11px] text-muted-foreground">
                                    <span className="shrink-0">
                                      {getProvider(w.provider)?.label ?? w.provider}
                                    </span>
                                    <span aria-hidden>·</span>
                                    <code className="truncate font-mono">{w.model}</code>
                                  </div>
                                </div>
                              </div>
                            </ListCard>
                          );
                        })
                      )}
                    </section>
                  );
                })
              )}
            </div>
          </>
        }
        detail={
          <>
            {sel?.mode === 'create' ? (
              <div>
                <ItemHeader
                  sticky
                  title={`New ${KIND_META[sel.kind].label}`}
                  textActions={
                    <WorkerToggles
                      enabled={enabled}
                      setEnabled={setEnabled}
                      isDefault={isDefault}
                      setIsDefault={setIsDefault}
                    />
                  }
                  iconActions={
                    <HeaderInfoButton label={`About ${KIND_META[sel.kind].label}`}>
                      <p>{KIND_META[sel.kind].description}</p>
                    </HeaderInfoButton>
                  }
                />
                <div className="space-y-4 p-4 md:p-6">
                  <WorkerForm
                    key={`new-${sel.kind}`}
                    mode="create"
                    kind={sel.kind}
                    keys={keys}
                    action={createAction}
                    enabled={enabled}
                    isDefault={isDefault}
                    nativeDocProviders={nativeDocProviders}
                    tailnetPeers={tailnetPeers}
                  />
                </div>
              </div>
            ) : editWorker ? (
              <div>
                <ItemHeader
                  sticky
                  title={editWorker.name}
                  textActions={
                    <WorkerToggles
                      enabled={enabled}
                      setEnabled={setEnabled}
                      isDefault={isDefault}
                      setIsDefault={setIsDefault}
                    />
                  }
                  iconActions={
                    <>
                      <HeaderInfoButton label="About this worker">
                        <p>{KIND_META[editWorker.kind]?.description}</p>
                        <p className="text-xs text-muted-foreground">
                          <code className="rounded bg-muted px-1.5 py-0.5">{editWorker.slug}</code>{' '}
                          · kind: {editWorker.kind} · {editWorker.usageCount} runs
                        </p>
                      </HeaderInfoButton>
                      <HeaderIconButton
                        label="Delete"
                        className="text-muted-foreground hover:text-destructive-ink"
                        onClick={() => setDeleteTarget(editWorker)}
                      >
                        <Trash2 />
                      </HeaderIconButton>
                    </>
                  }
                />
                <div className="space-y-4 p-4 md:p-6">
                  {editWorker.kind === 'extractor' ? <ExtractorThroughput /> : null}
                  {editWorker.kind === 'translator' ? <SearchLanguagesSetting /> : null}
                  <WorkerForm
                    key={editWorker.id}
                    mode="edit"
                    kind={editWorker.kind}
                    worker={editWorker}
                    keys={keys}
                    action={(fd) => updateAction(editWorker.id, fd)}
                    enabled={enabled}
                    isDefault={isDefault}
                    nativeDocProviders={nativeDocProviders}
                    tailnetPeers={tailnetPeers}
                  />
                </div>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center p-10 text-center text-sm text-muted-foreground">
                <p>
                  Select a worker to edit, or add one with the{' '}
                  <span className="font-medium">+ Add</span> buttons.
                </p>
              </div>
            )}
          </>
        }
      />

      <AlertDialog open={deleteTarget !== null} onOpenChange={(o) => !o && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleteTarget?.name}”?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={confirmDelete}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function WorkerToggles({
  enabled,
  setEnabled,
  isDefault,
  setIsDefault,
}: {
  enabled: boolean;
  setEnabled: (v: boolean) => void;
  isDefault: boolean;
  setIsDefault: (v: boolean) => void;
}) {
  return (
    <>
      <label className="flex cursor-pointer items-center gap-2 text-sm">
        <Switch checked={enabled} onCheckedChange={setEnabled} />
        Enabled
      </label>
      <label
        className="flex cursor-pointer items-center gap-2 text-sm"
        title="The runtime picks the default when no specific worker is named"
      >
        <Switch checked={isDefault} onCheckedChange={setIsDefault} />
        Default
      </label>
    </>
  );
}
