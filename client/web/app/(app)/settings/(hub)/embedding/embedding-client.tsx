'use client';

import { useEffect, useState, useTransition } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { Button } from '@mantle/web-ui/ui/button';
import { SubmitButton } from '@mantle/web-ui/ui/submit-button';
import { Input } from '@mantle/web-ui/ui/input';
import { Label } from '@mantle/web-ui/ui/label';
import { FieldHint, hintId } from '@mantle/web-ui/ui/field-hint';
import { Switch } from '@mantle/web-ui/ui/switch';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import {
  EXTRACTION_STATUS_KEY,
  ExtractorQueueStatus,
  useExtractionStatus,
  type LaneSetting,
} from '../../ai-workers/extractor-throughput';
import { ProviderAlertCard } from '@/components/needs-you/provider-alert-card';
import { play } from '@/lib/sounds/play';
import { parseBooksAtOnce } from './books-at-once';

/**
 * "No key" as a Select item value. Radix reserves `''` for "nothing selected"
 * and throws on an item that uses it, so the keyless choice travels under a
 * sentinel and is mapped back to `''` by the hidden input that actually submits
 * — see the note on `RouteFields`. Getting this wrong POSTs the sentinel
 * itself, which no type or test would catch.
 */
const NO_KEY = '__none__';

/** Providers that can serve an embedding model. `local` is the privacy default
 *  (Ollama / LM Studio); the rest are cloud. A backup route is typically the
 *  SAME model on a second `local` host, or a cloud host serving the same model. */
const PROVIDERS = ['local', 'openrouter', 'openai', 'google', 'mistral', 'cohere'] as const;

type KeyOpt = { id: string; service: string; label: string; masked: string };

type ConfigDTO = {
  model: string;
  dimensions: number;
  primaryProvider: string;
  primaryBaseUrl: string | null;
  primaryApiKeyId: string | null;
  primaryLabel: string | null;
  backupEnabled: boolean;
  backupProvider: string | null;
  backupBaseUrl: string | null;
  backupApiKeyId: string | null;
  backupLabel: string | null;
  lastFailoverAt: string | null;
  extractionConcurrency: number | null;
  extractionTimeBudgetMinutes: number | null;
  localEmbedBatchSize: number | null;
  localEmbedRequestTimeoutMs: number | null;
};

/** Hardware-profile presets for the Performance section. Blank ('') = "use the
 *  default" (null in the DB → env → code default). */
const PERF_PRESETS: Record<
  'balanced' | 'small-cpu' | 'gpu',
  { concurrency: string; budget: string; batch: string; timeout: string }
> = {
  balanced: { concurrency: '', budget: '', batch: '', timeout: '' },
  'small-cpu': { concurrency: '1', budget: '', batch: '8', timeout: '' },
  gpu: { concurrency: '4', budget: '30', batch: '100', timeout: '60000' },
};

type ProbeResult = { dim: number } | { error: string };

type RouteState = {
  provider: string;
  baseUrl: string;
  apiKeyId: string;
  label: string;
};

/** A same-model backup route the brain could add at once (brain 0.238):
 *  the other provider whose key is saved (OpenAI direct and OpenRouter serve
 *  the same vectors). Absent on older brains. */
type BackupSuggestion = {
  provider: string;
  apiKeyId: string;
  label: string;
  why: string;
};

type EmbeddingData = {
  config: ConfigDTO | null;
  columnDims: number;
  keys: KeyOpt[];
  suggestBackup?: BackupSuggestion | null;
};

/** Outer query-gate so the page stays data-free. The inner form mounts only
 *  once loaded, so its useState initializers seed from the saved config. */
export function EmbeddingClient() {
  const embeddingQuery = useQuery({
    queryKey: ['embedding'],
    queryFn: () => apiFetch<EmbeddingData>('/api/embedding'),
  });
  if (embeddingQuery.isPending) {
    return (
      <div className="flex h-full items-center justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (embeddingQuery.isError && !embeddingQuery.data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
        <p>Couldn&apos;t load the embedding config.</p>
        <Button variant="outline" size="sm" onClick={() => embeddingQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  const d = embeddingQuery.data;
  return (
    <EmbeddingForm
      config={d.config}
      columnDims={d.columnDims}
      keys={d.keys}
      suggestBackup={d.suggestBackup ?? null}
    />
  );
}

function EmbeddingForm({
  config,
  columnDims,
  keys,
  suggestBackup,
}: {
  config: ConfigDTO | null;
  columnDims: number;
  keys: KeyOpt[];
  suggestBackup: BackupSuggestion | null;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [model, setModel] = useState(config?.model ?? 'embeddinggemma:latest');
  const [primary, setPrimary] = useState<RouteState>({
    provider: config?.primaryProvider ?? 'local',
    baseUrl: config?.primaryBaseUrl ?? '',
    apiKeyId: config?.primaryApiKeyId ?? '',
    label: config?.primaryLabel ?? 'Primary',
  });
  const [backupEnabled, setBackupEnabled] = useState(config?.backupEnabled ?? false);
  const [backup, setBackup] = useState<RouteState>({
    provider: config?.backupProvider ?? 'local',
    baseUrl: config?.backupBaseUrl ?? '',
    apiKeyId: config?.backupApiKeyId ?? '',
    label: config?.backupLabel ?? 'Backup',
  });

  const [probe, setProbe] = useState<{ primary?: ProbeResult; backup?: ProbeResult }>({});
  const [testing, setTesting] = useState<'primary' | 'backup' | null>(null);
  const [pending, startTransition] = useTransition();
  const [rebuilding, setRebuilding] = useState(false);
  const extractionStatus = useExtractionStatus();

  // ── Performance & throughput (blank = use the default) ──
  const num = (n: number | null | undefined) => (n != null ? String(n) : '');
  const [perfConcurrency, setPerfConcurrency] = useState(num(config?.extractionConcurrency));
  const [perfBudget, setPerfBudget] = useState(num(config?.extractionTimeBudgetMinutes));
  const [perfBatch, setPerfBatch] = useState(num(config?.localEmbedBatchSize));
  const [perfTimeout, setPerfTimeout] = useState(num(config?.localEmbedRequestTimeoutMs));
  // Books at once lives on the extraction route (brain v0.709), not on this
  // form's POST: seed it once its answer arrives; later polls leave edits.
  const books = extractionStatus.data?.book_concurrency;
  const booksSaved = books?.saved;
  const booksLoaded = books !== undefined;
  const [perfBooks, setPerfBooks] = useState('');
  useEffect(() => {
    if (booksLoaded) setPerfBooks(booksSaved == null ? '' : String(booksSaved));
  }, [booksLoaded, booksSaved]);
  const currentPreset =
    (Object.keys(PERF_PRESETS) as (keyof typeof PERF_PRESETS)[]).find((name) => {
      const p = PERF_PRESETS[name];
      return (
        p.concurrency === perfConcurrency &&
        p.budget === perfBudget &&
        p.batch === perfBatch &&
        p.timeout === perfTimeout
      );
    }) ?? 'custom';
  function applyPreset(name: string) {
    const p = PERF_PRESETS[name as keyof typeof PERF_PRESETS];
    if (!p) return; // 'custom' → leave the fields as-is
    setPerfConcurrency(p.concurrency);
    setPerfBudget(p.budget);
    setPerfBatch(p.batch);
    setPerfTimeout(p.timeout);
  }

  async function testRoute(which: 'primary' | 'backup') {
    const r = which === 'primary' ? primary : backup;
    setTesting(which);
    try {
      const res = await apiSend<{ ok: true; dimensions: number } | { ok: false; error: string }>(
        '/api/embedding/test',
        'POST',
        {
          provider: r.provider,
          model: model.trim(),
          baseUrl: r.baseUrl.trim() || null,
          apiKeyId: r.apiKeyId || null,
        },
      );
      setProbe((p) => ({
        ...p,
        [which]: res.ok ? { dim: res.dimensions } : { error: res.error },
      }));
    } catch (err) {
      setProbe((p) => ({
        ...p,
        [which]: { error: err instanceof Error ? err.message : 'Probe failed' },
      }));
    } finally {
      setTesting(null);
    }
  }

  function runRebuild(repopulate: boolean) {
    setRebuilding(true);
    startTransition(async () => {
      try {
        const res = await apiSend<{ ok: true; model: string } | { ok: false; error: string }>(
          '/api/embedding/rebuild',
          'POST',
          { repopulate },
        );
        if (res.ok) toast.success(`Re-embed complete — model ${res.model}`);
        else toast.error(`Re-embed failed: ${res.error}`);
      } catch (err) {
        toast.error(`Re-embed failed: ${err instanceof Error ? err.message : String(err)}`);
      } finally {
        setRebuilding(false);
      }
    });
  }

  /** Save books at once when it changed (PATCH /api/embedding/extraction,
   *  after the form's POST so the embedder row exists). */
  async function saveBooks() {
    if (!books) return;
    const want = parseBooksAtOnce(perfBooks);
    if (want === undefined) {
      toast.error('Books at once not saved: give a whole number, or leave it blank.');
      return;
    }
    if (want === books.saved) return;
    try {
      const res = await apiSend<
        { ok: true; book_concurrency: LaneSetting } | { ok: false; error: string }
      >('/api/embedding/extraction', 'PATCH', { book_concurrency: want });
      if (res.ok) {
        toast.success(
          `Books at once set to ${res.book_concurrency.effective}. It applies within 30 seconds.`,
        );
      } else {
        toast.error(`Books at once not saved: ${res.error}`);
      }
    } catch (err) {
      toast.error(`Books at once not saved: ${err instanceof Error ? err.message : String(err)}`);
    }
    await queryClient.invalidateQueries({ queryKey: EXTRACTION_STATUS_KEY });
  }

  function handleSave(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    startTransition(async () => {
      try {
        const res = await apiSend<
          | { ok: true; model: string; suggestBackup?: BackupSuggestion | null }
          | { ok: false; error: string }
        >('/api/embedding', 'POST', body);
        if (res.ok) {
          play('success');
          toast.success(`Embedding config saved: ${res.model}`);
          if (res.suggestBackup) {
            toast.info(
              `No backup route. Add ${res.suggestBackup.label} (same model) so an outage does not stop indexing.`,
            );
          }
          // A save also tells the brain to try a failing provider again and
          // to catch up on what waits (no restart needed).
          queryClient.invalidateQueries({ queryKey: ['embedding'] });
          await saveBooks();
        } else {
          play('danger');
          toast.error(`Save failed: ${res.error}`);
        }
      } catch (err) {
        play('danger');
        toast.error(`Save failed: ${err instanceof Error ? err.message : String(err)}`);
      }
    });
  }

  const dimWarn = (r?: ProbeResult) =>
    r && 'dim' in r && r.dim !== columnDims
      ? `Returns ${r.dim} dims — does NOT fit the vector(${columnDims}) column. Pick a model/route that emits ${columnDims}, or migrate the schema.`
      : null;

  const failoverDate = config?.lastFailoverAt ? new Date(config.lastFailoverAt) : null;

  return (
    <div className="w-full space-y-6 p-6">
      <header className="space-y-1">
        <p className="text-sm text-muted-foreground">
          The <strong>one</strong> place the brain&apos;s embedder is configured. Every embed —
          ingest, retrieval, recall, MCP search — resolves from here; agents and workers can&apos;t
          override it. The brain is <strong>vector-space-locked</strong>: there is a single model at{' '}
          <code className="font-mono">{columnDims}</code> dims, and the backup is the{' '}
          <strong>same model on a different route</strong> (for availability), never a different
          model.
        </p>
      </header>

      {/* Embeddings failing now (no credits, a refused key): the reason,
          the fix and "Try again". Nothing while all works. */}
      <ProviderAlertCard subject="embedding" />

      <form onSubmit={handleSave} className="space-y-6">
        {/* ── Model identity ─────────────────────────────────────────── */}
        <fieldset className="space-y-3 rounded-md border border-border p-4">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Model
          </legend>
          <div className="space-y-1.5">
            <Label htmlFor="model">Embedding model</Label>
            <Input
              id="model"
              name="model"
              value={model}
              onChange={(e) => setModel(e.target.value)}
              placeholder="embeddinggemma:latest"
            />
            <p className="text-xs text-muted-foreground">
              The served model id (Ollama: <code>embeddinggemma:latest</code>). Both routes must
              serve <em>this</em> model. Column dimension:{' '}
              <code className="font-mono">vector({columnDims})</code> — changing to a model with a
              different native dim needs a schema migration + full re-embed (not a button).
            </p>
          </div>
          {failoverDate && (
            <p className="text-xs text-warning-ink">
              ⚠ Last failed over to the backup route on {formatDateTime(failoverDate)}.
            </p>
          )}
        </fieldset>

        {/* ── Primary route ──────────────────────────────────────────── */}
        <RouteFields
          title="Primary route"
          prefix="primary"
          state={primary}
          setState={setPrimary}
          keys={keys}
          columnDims={columnDims}
          probe={probe.primary}
          dimWarn={dimWarn(probe.primary)}
          testing={testing === 'primary'}
          onTest={() => testRoute('primary')}
        />

        {/* ── Backup route ───────────────────────────────────────────── */}
        <fieldset className="space-y-3 rounded-md border border-border p-4">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Backup route (same model)
          </legend>
          <div className="flex items-center justify-between">
            <Label htmlFor="backup_enabled" className="cursor-pointer">
              Enable failover
            </Label>
            <Switch
              id="backup_enabled"
              checked={backupEnabled}
              onCheckedChange={setBackupEnabled}
            />
          </div>
          <input type="hidden" name="backup_enabled" value={backupEnabled ? 'on' : 'off'} />
          <p className="text-xs text-muted-foreground">
            When the primary route is unreachable (connection refused, timeout, 5xx) or its account
            fails (no credits, a refused key), embeds fail over here. Must serve the same model{' '}
            <code className="font-mono">{model || 'embeddinggemma:latest'}</code> — a different
            model lands vectors in a different space and silently breaks retrieval.
          </p>
          {!backupEnabled && suggestBackup ? (
            <div className="space-y-2 rounded-md bg-warning/15 px-3 py-2 text-xs text-warning-ink">
              <p>
                <strong>No backup route.</strong> If the primary provider fails (for example the
                account runs out of credits), new files are not indexed until someone fixes it.
              </p>
              <p>
                Suggested: <strong>{suggestBackup.label}</strong>. {suggestBackup.why}
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setBackupEnabled(true);
                  setBackup({
                    provider: suggestBackup.provider,
                    baseUrl: '',
                    apiKeyId: suggestBackup.apiKeyId,
                    label: suggestBackup.label,
                  });
                }}
              >
                Use {suggestBackup.label} as the backup
              </Button>
              <p>Then test the route and save.</p>
            </div>
          ) : null}
          {backupEnabled && (
            <RouteFields
              title=""
              prefix="backup"
              state={backup}
              setState={setBackup}
              keys={keys}
              columnDims={columnDims}
              probe={probe.backup}
              dimWarn={dimWarn(probe.backup)}
              testing={testing === 'backup'}
              onTest={() => testRoute('backup')}
              bare
            />
          )}
        </fieldset>

        {/* ── Performance & throughput ──────────────────────────────── */}
        <fieldset className="space-y-3 rounded-md border border-border p-4">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Performance &amp; throughput
          </legend>
          <div className="space-y-1.5">
            <Label htmlFor="perf_preset">Hardware profile</Label>
            {/* No `name`: this one never submits. It is a shortcut that fills the
                perf fields below, and those carry the values. */}
            <Select value={currentPreset} onValueChange={applyPreset}>
              <SelectTrigger id="perf_preset">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="balanced">Balanced (default)</SelectItem>
                <SelectItem value="small-cpu">Small CPU VPS — no GPU</SelectItem>
                <SelectItem value="gpu">GPU / fast remote</SelectItem>
                <SelectItem value="custom" disabled={currentPreset !== 'custom'}>
                  Custom
                </SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              A one-click starting point — it just fills the fields below; tweak any of them and
              Save. A blank field uses the built-in default. On a small CPU-only VPS, pick{' '}
              <strong>Small CPU VPS</strong>.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="extraction_concurrency">Extraction concurrency</Label>
              <Input
                id="extraction_concurrency"
                name="extraction_concurrency"
                type="number"
                min="1"
                max="16"
                value={perfConcurrency}
                onChange={(e) => setPerfConcurrency(e.target.value)}
                placeholder="default 2"
                aria-describedby={hintId('extraction_concurrency')}
              />
              <FieldHint
                id="extraction_concurrency"
                warn="Past what the box has cores for, everything slows down together."
              >
                How many files index at once, 1 to 16. Drop to <code>1</code> on a CPU-only box so
                jobs don&apos;t fight for the same cores.
              </FieldHint>
              <ExtractorQueueStatus status={extractionStatus.data} />
            </div>
            {books ? (
              <div className="space-y-1.5">
                <Label htmlFor="extraction_book_concurrency">Books at once</Label>
                {/* No `name`: the form's POST does not take it; Save sends it
                    to the extraction route when it changed. */}
                <Input
                  id="extraction_book_concurrency"
                  type="number"
                  min={books.min ?? 1}
                  max={books.max}
                  value={perfBooks}
                  onChange={(e) => setPerfBooks(e.target.value)}
                  placeholder={`default ${books.default}`}
                  aria-describedby={hintId('extraction_book_concurrency')}
                />
                <FieldHint
                  id="extraction_book_concurrency"
                  warn="Each book holds the reader for hours; more helps only a box with room."
                >
                  How many books (a PDF of 10 MB or more, or more than 200 pages) read at once,{' '}
                  {books.min ?? 1} to {books.max}, beside the count above. Blank uses the box&apos;s
                  value. Running with {books.effective}.
                </FieldHint>
              </div>
            ) : null}
            <div className="space-y-1.5">
              <Label htmlFor="extraction_time_budget_minutes">Time budget (min)</Label>
              <Input
                id="extraction_time_budget_minutes"
                name="extraction_time_budget_minutes"
                type="number"
                min="1"
                max="720"
                value={perfBudget}
                onChange={(e) => setPerfBudget(e.target.value)}
                placeholder="default 60"
                aria-describedby={hintId('extraction_time_budget_minutes')}
              />
              <FieldHint
                id="extraction_time_budget_minutes"
                warn="Too short and big files retry forever without finishing."
              >
                How long one file may index before it&apos;s retried. Big documents on a slow
                embedder need the room.
              </FieldHint>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="local_embed_batch_size">Local embed batch size</Label>
              <Input
                id="local_embed_batch_size"
                name="local_embed_batch_size"
                type="number"
                min="1"
                max="512"
                value={perfBatch}
                onChange={(e) => setPerfBatch(e.target.value)}
                placeholder="default 16"
                aria-describedby={hintId('local_embed_batch_size')}
              />
              <FieldHint
                id="local_embed_batch_size"
                warn="Large batches on a weak CPU hit the timeout below."
              >
                Texts per request to the local embedder. Smaller (<code>8</code>) clears the timeout
                on a slow vCPU; larger suits a GPU. Only affects the <code>local</code> provider.
              </FieldHint>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="local_embed_request_timeout_ms">Local embed timeout (ms)</Label>
              <Input
                id="local_embed_request_timeout_ms"
                name="local_embed_request_timeout_ms"
                type="number"
                min="1000"
                max="600000"
                step="1000"
                value={perfTimeout}
                onChange={(e) => setPerfTimeout(e.target.value)}
                placeholder="default 120000"
                aria-describedby={hintId('local_embed_request_timeout_ms')}
              />
              <FieldHint id="local_embed_request_timeout_ms">
                How long one local embed request may run before it&apos;s aborted. Raise on very
                slow hardware.
              </FieldHint>
            </div>
          </div>

          <p className="rounded-md border border-dashed border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
            ℹ All apply without a restart: batch size and timeout at once, concurrency, books at
            once and the time budget within 30 seconds. You can also set concurrency on Settings, AI
            workers, Extractor.
          </p>
        </fieldset>

        <SubmitButton pending={pending}>Save embedding config</SubmitButton>
      </form>

      {/* ── Reindex tools ────────────────────────────────────────────── */}
      <fieldset className="space-y-3 rounded-md border border-border p-4">
        <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          Reindex
        </legend>
        <p className="text-xs text-muted-foreground">
          Re-embed the corpus against the saved model. Run after changing the model. While a
          re-embed is in flight, semantic search is degraded (mixed spaces) — do it in a quiet
          window. Idempotent under the embedding cache.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            variant="outline"
            disabled={rebuilding}
            onClick={() => runRebuild(false)}
          >
            {rebuilding ? 'Re-embedding…' : 'Rebuild index'}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={rebuilding}
            onClick={() => runRebuild(true)}
          >
            Repopulate (include empty)
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          <strong>Repopulate</strong> also embeds rows whose vector is currently null — use it after
          a dimension migration that nulled the column. <strong>Rebuild</strong> refreshes
          already-embedded rows.
        </p>
      </fieldset>
    </div>
  );
}

/**
 * One embedding route's fields (primary, or backup when failover is on).
 *
 * **Its two Selects submit through a hidden input beside them, not themselves.**
 * `handleSave` builds its POST body from `new FormData(form)`, so a control that
 * puts nothing in the form contributes nothing to the save — silently, with no
 * type error and no failing test. Radix's Select would in fact forward a `name`
 * (it renders a hidden native select when it sits inside a form), but that route
 * is not taken here for two reasons: it would submit the `NO_KEY` sentinel
 * verbatim for a keyless route, and a hidden input keeps the submitted value
 * COLOCATED with the field — so the backup route, which is only rendered when
 * failover is enabled, contributes its keys exactly when it is on screen and
 * never needs `handleSave` to remember a condition about it.
 *
 * If you add another Select here, give it a hidden input too.
 */
function RouteFields({
  title,
  prefix,
  state,
  setState,
  keys,
  columnDims,
  probe,
  dimWarn,
  testing,
  onTest,
  bare,
}: {
  title: string;
  prefix: 'primary' | 'backup';
  state: RouteState;
  setState: (updater: (s: RouteState) => RouteState) => void;
  keys: KeyOpt[];
  columnDims: number;
  probe?: ProbeResult;
  dimWarn: string | null;
  testing: boolean;
  onTest: () => void;
  bare?: boolean;
}) {
  const body = (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}_provider`}>Provider</Label>
          {/* The hidden input is what submits, NOT the Select — see the note on
              `RouteFields`. Do not also pass `name` to <Select>: Radix would
              render its own hidden native control under the same name and
              `Object.fromEntries` would silently keep whichever came last. */}
          <input type="hidden" name={`${prefix}_provider`} value={state.provider} />
          <Select
            value={state.provider}
            onValueChange={(provider) => setState((s) => ({ ...s, provider }))}
          >
            <SelectTrigger
              id={`${prefix}_provider`}
              aria-describedby={hintId(`${prefix}_provider`)}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PROVIDERS.map((p) => (
                <SelectItem key={p} value={p}>
                  {p}
                  {p === 'local' ? ' (self-hosted · keyless)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <FieldHint id={`${prefix}_provider`}>Who computes the vectors for this route.</FieldHint>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor={`${prefix}_label`}>Label</Label>
          <Input
            id={`${prefix}_label`}
            name={`${prefix}_label`}
            value={state.label}
            onChange={(e) => setState((s) => ({ ...s, label: e.target.value }))}
            placeholder={prefix === 'primary' ? 'Mac Ollama' : 'LAN box'}
            aria-describedby={hintId(`${prefix}_label`)}
          />
          <FieldHint id={`${prefix}_label`}>
            Your own name for this route, so you can tell two boxes apart.
          </FieldHint>
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefix}_base_url`}>Base URL</Label>
        <Input
          id={`${prefix}_base_url`}
          name={`${prefix}_base_url`}
          value={state.baseUrl}
          onChange={(e) => setState((s) => ({ ...s, baseUrl: e.target.value }))}
          placeholder="blank = provider default (local → http://localhost:11434/v1)"
          aria-describedby={hintId(`${prefix}_base_url`)}
        />
        <FieldHint id={`${prefix}_base_url`}>
          Where the embedder listens. Blank uses the provider&apos;s default.
        </FieldHint>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefix}_api_key_id`}>API key</Label>
        {/* The hidden input carries the REAL value — `''` for keyless — while the
            Select displays the `NO_KEY` sentinel it is not allowed to call `''`.
            The mapping happens here, at the boundary, so the sentinel never
            reaches the wire. */}
        <input type="hidden" name={`${prefix}_api_key_id`} value={state.apiKeyId} />
        <Select
          value={state.apiKeyId || NO_KEY}
          onValueChange={(v) => setState((s) => ({ ...s, apiKeyId: v === NO_KEY ? '' : v }))}
        >
          <SelectTrigger
            id={`${prefix}_api_key_id`}
            aria-describedby={hintId(`${prefix}_api_key_id`)}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_KEY}>None (keyless / local)</SelectItem>
            {keys.map((k) => (
              <SelectItem key={k.id} value={k.id}>
                {k.service} · {k.label} ({k.masked})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldHint id={`${prefix}_api_key_id`}>
          Leave on None for a self-hosted embedder — it needs no key.
        </FieldHint>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" size="sm" disabled={testing} onClick={onTest}>
          {testing ? 'Testing…' : 'Test dimensions'}
        </Button>
        {probe && 'dim' in probe && !dimWarn && (
          <span className="text-sm text-success-ink">
            ✓ {probe.dim} dims — fits vector({columnDims})
          </span>
        )}
        {probe && 'error' in probe && (
          <span className="text-sm text-destructive-ink">✗ {probe.error}</span>
        )}
      </div>
      {dimWarn && (
        <p className="rounded-md border border-destructive/40 bg-destructive/10 p-2 text-xs text-destructive-ink">
          {dimWarn}
        </p>
      )}
    </>
  );

  if (bare) return <div className="space-y-3 border-t border-border pt-3">{body}</div>;
  return (
    <fieldset className="space-y-3 rounded-md border border-border p-4">
      <legend className="px-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
        {title}
      </legend>
      {body}
    </fieldset>
  );
}
