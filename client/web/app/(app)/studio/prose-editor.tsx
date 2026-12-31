'use client';

/**
 * Agent Studio Phase 2 — editable prose with version history (docs/agent-studio.md).
 *
 * Renders one human-editable prompt field (agent system prompt, skill
 * instructions, worker prompt). View → edit → save creates a new version;
 * History shows the timeline with a git-style diff (selected version → current)
 * and one-click revert. On save it calls `onSaved` so the parent can refresh the
 * server-computed composed-prompt preview (live re-compose).
 */

import { useCallback, useState } from 'react';
import { History, Pencil, RotateCcw, Save, X } from 'lucide-react';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { formatDateTime } from '@mantle/web-ui/lib/format-datetime';
import { cn } from '@mantle/web-ui/lib/utils';
import { Button } from '@mantle/web-ui/ui/button';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import { Input } from '@mantle/web-ui/ui/input';
import { lineDiff } from '@/lib/studio/diff';
import { play } from '@/lib/sounds/play';

type Version = {
  id: string;
  version: number;
  body: string;
  note: string | null;
  createdAt: string;
};

export function Prose({ text, flush = false }: { text: string; flush?: boolean }) {
  return (
    <pre
      className={cn(
        'whitespace-pre-wrap break-words font-mono text-sm leading-relaxed text-foreground',
        !flush && 'rounded-md border border-border bg-field p-3',
      )}
    >
      {text}
    </pre>
  );
}

function DiffView({ from, to }: { from: string; to: string }) {
  const lines = lineDiff(from, to);
  return (
    <pre className="overflow-x-auto scrollbar-thin rounded-md border border-border bg-field p-3 font-mono text-sm leading-relaxed">
      {lines.map((l, i) => (
        <div
          key={i}
          className={
            l.type === 'add'
              ? 'bg-success/10 text-success-ink'
              : l.type === 'del'
                ? 'bg-destructive/10 text-destructive-ink'
                : 'text-muted-foreground'
          }
        >
          <span className="select-none opacity-60">
            {l.type === 'add' ? '+ ' : l.type === 'del' ? '- ' : '  '}
          </span>
          {l.text || ' '}
        </div>
      ))}
    </pre>
  );
}

export function ProseEditor({
  entityType,
  entityId,
  field,
  value,
  onSaved,
  flush,
}: {
  entityType: string;
  entityId: string;
  field: string;
  value: string;
  onSaved: () => void;
  /** The text is all its card holds, so it draws no box of its own. */
  flush?: boolean;
}) {
  const [mode, setMode] = useState<'view' | 'edit' | 'history'>('view');
  const [draft, setDraft] = useState(value);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [versions, setVersions] = useState<Version[] | null>(null);
  const [diffFrom, setDiffFrom] = useState<number | null>(null);

  const loadVersions = useCallback(async () => {
    setVersions(null);
    const qs = new URLSearchParams({ entityType, entityId, field });
    try {
      const json = await apiFetch<{ versions?: Version[] }>(`/api/studio/prose?${qs}`);
      setVersions(json.versions ?? []);
    } catch {
      setVersions([]);
    }
  }, [entityType, entityId, field]);

  async function post(payload: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const json = await apiSend<{ versions?: Version[] }>('/api/studio/prose', 'POST', {
        entityType,
        entityId,
        field,
        ...payload,
      });
      setVersions(json.versions ?? []);
      onSaved();
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    const ok = await post({ body: draft, note: note.trim() || null });
    play(ok ? 'commit' : 'danger');
    if (ok) {
      setNote('');
      setMode('view');
    }
  }

  async function revert(toVersion: number) {
    await post({ revertTo: toVersion });
  }

  // ── edit ──
  if (mode === 'edit') {
    return (
      <div className="flex flex-col gap-2">
        <Textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={14}
          className="font-mono text-sm leading-relaxed"
          spellCheck={false}
        />
        <Input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What changed / why? (optional note)"
          className="text-sm"
        />
        {error && <p className="text-sm text-destructive-ink">{error}</p>}
        <div className="flex gap-2">
          <Button size="sm" onClick={save} disabled={busy}>
            <Save /> Save version
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setDraft(value);
              setNote('');
              setError(null);
              setMode('view');
            }}
            disabled={busy}
          >
            <X /> Cancel
          </Button>
        </div>
      </div>
    );
  }

  // ── history ──
  if (mode === 'history') {
    return (
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">
            History
          </p>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => {
              setMode('view');
              setDiffFrom(null);
            }}
          >
            <X /> Close
          </Button>
        </div>
        {error && <p className="text-sm text-destructive-ink">{error}</p>}
        {versions === null ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : versions.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No saved versions yet — this field hasn’t been edited in the Studio.
          </p>
        ) : (
          <div className="flex flex-col gap-1">
            {versions.map((v) => (
              <div key={v.id} className="flex flex-col gap-1 rounded-md border border-border p-2">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-1.5">
                    <span className="font-semibold tabular-nums">v{v.version}</span>
                    <span className="text-muted-foreground">{formatDateTime(v.createdAt)}</span>
                    {v.note && <span className="italic text-muted-foreground">· {v.note}</span>}
                  </span>
                  <span className="flex gap-1">
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-sm"
                      onClick={() => setDiffFrom(diffFrom === v.version ? null : v.version)}
                    >
                      {diffFrom === v.version ? 'hide diff' : 'diff'}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-6 px-2 text-sm"
                      onClick={() => revert(v.version)}
                      disabled={busy}
                    >
                      <RotateCcw className="size-3" /> revert
                    </Button>
                  </span>
                </div>
                {diffFrom === v.version && <DiffView from={v.body} to={value} />}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  // ── view ──
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-end gap-1">
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-sm"
          onClick={() => {
            setDraft(value);
            setMode('edit');
          }}
        >
          <Pencil className="size-3" /> Edit
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-6 px-2 text-sm"
          onClick={() => {
            setMode('history');
            void loadVersions();
          }}
        >
          <History className="size-3" /> History
        </Button>
      </div>
      <Prose text={value || '(empty)'} flush={flush} />
    </div>
  );
}
