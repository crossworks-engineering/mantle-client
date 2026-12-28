import { useState } from 'react';
import { Check, Copy, Eye, EyeOff, Loader2 } from 'lucide-react';
import { Button } from '@mantle/web-ui/ui/button';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { copyText } from '@mantle/web-ui/lib/secure-context-fallbacks';
import type { Field } from './secret-form';

/** What a reveal answers. */
export type SecretPayload = { note: string; fields: Field[] };

/**
 * A secret's value: sealed until the person presses Reveal, then its fields
 * and note. A secret of this box and one of a shared workspace both show it
 * here. `revealed` is the host's component state, never the query cache.
 *
 * data-agent-risk: Reveal reads the value, and Show, Hide and Copy of a
 * revealed value are a person's own acts; an agent presses none of them
 * (lib/agent-ui). data-secret: an agent driving the window never reads a
 * revealed value (ui_look blanks the area; docs/agent-ui.md).
 */
export function SecretValue({
  fieldCount,
  hasNote,
  revealed,
  loading,
  onReveal,
  onHide,
  emptyHint = '',
}: {
  fieldCount: number;
  hasNote: boolean;
  revealed: SecretPayload | null;
  loading: boolean;
  onReveal: () => void;
  onHide: () => void;
  /** Said after "No fields or note." */
  emptyHint?: string;
}) {
  return (
    <SectionCard
      title="Fields"
      description="Fields are encrypted."
      data-agent-risk="person"
      actions={
        revealed ? (
          <Button variant="outline" size="sm" onClick={onHide}>
            <EyeOff /> Hide
          </Button>
        ) : null
      }
    >
      {revealed ? (
        <div className="space-y-4" data-agent-risk="person">
          {revealed.fields.length > 0 && <Fields fields={revealed.fields} />}
          {revealed.note && (
            <div className="space-y-1.5">
              {/* A caption, not a <Label>: this is read-only output with no
                  control to label, and a dangling <label> is worse than none. */}
              <p className="text-sm font-medium">Note</p>
              <pre
                data-secret=""
                className="whitespace-pre-wrap rounded-md border border-border bg-field p-3 font-mono text-sm"
              >
                {revealed.note}
              </pre>
            </div>
          )}
          {revealed.fields.length === 0 && !revealed.note && (
            <p className="rounded-md border border-dashed border-border px-4 py-6 text-center text-sm text-muted-foreground">
              No fields or note.{emptyHint}
            </p>
          )}
        </div>
      ) : (
        <div className="py-3 text-center">
          <p className="mb-3 text-sm text-muted-foreground">
            {fieldCount} field{fieldCount === 1 ? '' : 's'}
            {hasNote ? ' + note' : ''} · sealed
          </p>
          <Button data-agent-risk="person" onClick={onReveal} disabled={loading}>
            {loading ? <Loader2 className="animate-spin" /> : <Eye />}
            {loading ? 'Decrypting…' : 'Reveal'}
          </Button>
        </div>
      )}
    </SectionCard>
  );
}

/** One click on Reveal shows every field; each can be hidden again. */
function Fields({ fields }: { fields: Field[] }) {
  const [hidden, setHidden] = useState<ReadonlySet<number>>(new Set());
  const [copied, setCopied] = useState<number | null>(null);

  const toggle = (i: number) =>
    setHidden((prev) => {
      const next = new Set(prev);
      if (!next.delete(i)) next.add(i);
      return next;
    });
  const copy = async (i: number, value: string) => {
    await copyText(value);
    setCopied(i);
    setTimeout(() => setCopied((c) => (c === i ? null : c)), 1500);
  };

  return (
    <div data-secret="" className="rounded-md border border-border">
      {fields.map((f, i) => {
        const visible = !hidden.has(i);
        return (
          <div
            key={i}
            className="flex items-center gap-3 border-b border-border px-3 py-2 last:border-b-0"
          >
            <div className="w-24 shrink-0 truncate text-xs font-medium uppercase tracking-wider text-muted-foreground sm:w-32">
              {f.label || '(unlabeled)'}
            </div>
            <code className="min-w-0 flex-1 truncate font-mono text-sm">
              {visible ? f.value : '•'.repeat(Math.min(f.value.length, 24))}
            </code>
            <RowButton
              onClick={() => toggle(i)}
              className="text-muted-foreground hover:text-foreground"
              aria-label={visible ? 'Hide field' : 'Show field'}
            >
              {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
            </RowButton>
            <RowButton
              onClick={() => copy(i, f.value)}
              className="text-muted-foreground hover:text-foreground"
              aria-label="Copy"
            >
              {copied === i ? (
                <Check className="size-4 text-success-ink" />
              ) : (
                <Copy className="size-4" />
              )}
            </RowButton>
          </div>
        );
      })}
    </div>
  );
}
