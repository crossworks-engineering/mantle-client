'use client';

/**
 * Routing host fields and the API-key validity hint, shared by the worker form.
 *
 * Moved out of worker-form.tsx unchanged (structure pass, phase 1): the
 * components were already standalone and took plain props, they were just
 * living in a 2,507-line file. No signatures changed.
 */
import type { AiWorkerKind } from '@mantle/client-types';
import { type ProviderCapability } from '@mantle/voice-client';
import { Input } from '@mantle/web-ui/ui/input';
import { Field, FieldError, FieldLabel } from '@mantle/web-ui/ui/field';
import { Switch } from '@mantle/web-ui/ui/switch';

/** Per-route host controls for a `local` or `custom` chat route (migration
 *  0063). `local` overrides the localhost default (LAN/tailnet box) and may
 *  route through the bundled Tailscale proxy; `custom` (a cloud OpenAI-compatible
 *  endpoint) takes a REQUIRED Base URL with no localhost default or tailnet
 *  routing — so the peer autocomplete and Tailscale toggle are hidden for it.
 *  Mirrors the agents form's RouteHostFields. */
export function RouteHostFields({
  idPrefix,
  provider,
  baseUrl,
  viaTailnet,
  peers = [],
  onBaseUrl,
  onViaTailnet,
  error,
}: {
  idPrefix: string;
  provider: 'local' | 'custom';
  baseUrl: string;
  viaTailnet: boolean;
  /** Online tailnet peer MagicDNS names — surfaced as base-URL autocomplete. */
  peers?: string[];
  onBaseUrl: (v: string) => void;
  onViaTailnet: (v: boolean) => void;
  /** The base-URL rule lives with the parent form (it depends on the provider
   *  and the kind); only the MESSAGE comes down here. */
  error?: string;
}) {
  const isCustom = provider === 'custom';
  const listId = `${idPrefix}-worker-tailnet-peers`;
  return (
    <div className="space-y-3">
      <Field data-invalid={!!error || undefined}>
        <FieldLabel htmlFor={`${idPrefix}_base_url_input`}>
          Base URL{isCustom && <span className="text-muted-foreground"> (required)</span>}
        </FieldLabel>
        <Input
          id={`${idPrefix}_base_url_input`}
          value={baseUrl}
          onChange={(e) => onBaseUrl(e.target.value)}
          aria-invalid={!!error || undefined}
          aria-describedby={error ? `${idPrefix}_base_url_input-error` : undefined}
          placeholder={
            isCustom
              ? 'https://api.your-provider.com/v1'
              : 'blank = http://localhost:11434/v1 (Ollama default)'
          }
          list={!isCustom && peers.length > 0 ? listId : undefined}
        />
        {!isCustom && peers.length > 0 && (
          <datalist id={listId}>
            {peers.map((p) => (
              <option key={p} value={`http://${p}:1234/v1`} />
            ))}
          </datalist>
        )}
        {isCustom ? (
          <p className="text-xs text-muted-foreground">
            The OpenAI-compatible root, with its version path.
          </p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Where the local server lives. Blank uses localhost.
          </p>
        )}
        <FieldError id={`${idPrefix}_base_url_input-error`}>{error}</FieldError>
      </Field>
      {!isCustom && (
        <div className="flex items-center justify-between gap-3">
          <div className="space-y-0.5">
            <FieldLabel htmlFor={`${idPrefix}_via_tailnet_switch`} className="cursor-pointer">
              Reach via Tailscale
            </FieldLabel>
            <p className="text-xs text-muted-foreground">
              Needs Tailscale on, in Settings &gt; Local network.
            </p>
          </div>
          <Switch
            id={`${idPrefix}_via_tailnet_switch`}
            checked={viaTailnet}
            onCheckedChange={onViaTailnet}
          />
        </div>
      )}
    </div>
  );
}

export function KeyValidityHint({
  kind,
  capability,
  apiKeyId,
  supportsDiscovery,
  discovery,
  keysAvailable,
  eligibleKeysAvailable,
  eligibleProviderLabels,
}: {
  kind: AiWorkerKind;
  capability: ProviderCapability;
  apiKeyId: string;
  supportsDiscovery: boolean;
  discovery: {
    available: ReadonlyArray<unknown>;
    filtered: boolean;
    error: string | null;
    loading: boolean;
  };
  keysAvailable: boolean;
  eligibleKeysAvailable: boolean;
  eligibleProviderLabels: ReadonlyArray<string>;
}) {
  // Embedding's discovery is keyless — the key only matters at runtime.
  if (kind === 'embedding') {
    return (
      <p className="text-xs text-muted-foreground">
        Pick your OpenRouter key: embedding calls go through it.
      </p>
    );
  }

  if (keysAvailable && !eligibleKeysAvailable) {
    return (
      <p className="text-xs text-warning-ink">
        No saved key can do <code>{capability}</code>.{' '}
        <a href="/settings/keys" className="underline">
          Add one
        </a>{' '}
        for {eligibleProviderLabels.join(' · ')}.
      </p>
    );
  }

  if (!apiKeyId) {
    return (
      <p className="text-xs text-muted-foreground">
        {supportsDiscovery
          ? 'A key sets its provider and lists the models it can use.'
          : 'A key sets its provider.'}
      </p>
    );
  }

  if (!supportsDiscovery) {
    return (
      <p className="text-xs text-muted-foreground">
        This provider lists no models: type the model id below.
      </p>
    );
  }

  if (discovery.loading) {
    return <p className="text-xs text-muted-foreground">Validating key against provider…</p>;
  }

  if (discovery.filtered && discovery.available.length === 0) {
    return (
      <p className="text-xs text-destructive-ink">
        This key can use no <code>{capability}</code> models. Check its scope.
      </p>
    );
  }

  if (discovery.error) {
    return (
      <p className="text-xs text-warning-ink">
        Could not check the key ({discovery.error}). Showing the full catalogue.
      </p>
    );
  }

  return (
    <p className="text-xs text-success-ink">
      Key works · {discovery.available.length} model
      {discovery.available.length === 1 ? '' : 's'} discovered for <code>{capability}</code>.
    </p>
  );
}

// ─── Kind-specific field sets ─────────────────────────────────────────
