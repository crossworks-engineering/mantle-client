'use client';

import { useState, useTransition } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import Link from 'next/link';
import { CircleDot, ArrowRight, Power, PowerOff, Loader2 } from 'lucide-react';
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
import { Badge } from '@mantle/web-ui/ui/badge';
import { Button } from '@mantle/web-ui/ui/button';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { CopyButton } from '@mantle/web-ui/ui/copy-button';
import { Input } from '@mantle/web-ui/ui/input';
import { Label } from '@mantle/web-ui/ui/label';
import { FieldHint, hintId } from '@mantle/web-ui/ui/field-hint';
import { useToast } from '@mantle/web-ui/ui/toast';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import type { TailnetResult } from '@mantle/client-types';
import type { TailscaleConfigSummary } from '@mantle/client-types';
import { play } from '@/lib/sounds/play';

type NetworkData = { status: TailnetResult; config: TailscaleConfigSummary | null };
type NetworkResult = { ok: boolean; message: string };

/** Outer query-gate so the page stays data-free. */
export function NetworkClient() {
  const networkQuery = useQuery({
    queryKey: ['network'],
    queryFn: () => apiFetch<NetworkData>('/api/network'),
  });
  if (networkQuery.isPending) {
    return (
      <div className="flex h-full items-center justify-center py-16">
        <Spinner />
      </div>
    );
  }
  if (networkQuery.isError && !networkQuery.data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 py-16 text-sm text-muted-foreground">
        <p>Couldn&apos;t load network status.</p>
        <Button variant="outline" size="sm" onClick={() => networkQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }
  return <NetworkView status={networkQuery.data.status} config={networkQuery.data.config} />;
}

function NetworkView({
  status,
  config,
}: {
  status: TailnetResult;
  config: TailscaleConfigSummary | null;
}) {
  const connected = status.available && status.backendState === 'Running';
  const sidecarUp = status.available; // tailscaled reachable (socket present)

  return (
    <div className="w-full space-y-4 p-4 md:p-6">
      <p className="text-sm text-muted-foreground">
        Reach a box you own by name over Tailscale, with no port forwarding.
      </p>

      {/* ── Status ───────────────────────────────────────────────────── */}
      <SectionCard
        title="Connection"
        description={
          connected
            ? 'MantleOS is on your tailnet. The peers below are reachable by name.'
            : status.available
              ? `Not connected (${status.backendState}). Save an auth key, then Activate.`
              : status.reason
        }
        actions={
          status.available ? (
            <Badge variant={connected ? 'default' : 'secondary'}>{status.backendState}</Badge>
          ) : (
            <Badge variant="outline">Not running</Badge>
          )
        }
      >
        {status.available && status.self && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">This node:</span>
            <code className="font-mono">{status.self.dnsName || status.self.hostName}</code>
            {status.magicDNSSuffix && (
              <Badge variant="outline" className="font-mono text-xs">
                {status.magicDNSSuffix}
              </Badge>
            )}
          </div>
        )}
      </SectionCard>

      {/* ── Activate from the UI ─────────────────────────────────────── */}
      <ActivateCard config={config} connected={connected} sidecarUp={sidecarUp} />

      {/* ── Peers (reachable boxes) ──────────────────────────────────── */}
      {status.available && status.peers.length > 0 && (
        <SectionCard
          title="Reachable devices"
          description={
            <>
              Use a name as a route&apos;s host:{' '}
              <code className="font-mono">http://&lt;name&gt;:11434/v1</code>
            </>
          }
          bodyClassName="space-y-2"
        >
          {status.peers.map((p) => (
            <div
              key={p.dnsName || p.hostName}
              className="flex items-center justify-between gap-3 rounded-md border border-border px-3 py-2"
            >
              <div className="flex min-w-0 items-center gap-2">
                <CircleDot
                  className={
                    p.online
                      ? 'size-3.5 shrink-0 text-success-ink'
                      : 'size-3.5 shrink-0 text-muted-foreground/40'
                  }
                />
                <div className="min-w-0">
                  <div className="truncate font-mono text-sm">{p.dnsName || p.hostName}</div>
                  <div className="text-xs text-muted-foreground">
                    {p.online ? 'online' : 'offline'}
                    {p.os ? ` · ${p.os}` : ''}
                    {p.ips[0] ? ` · ${p.ips[0]}` : ''}
                  </div>
                </div>
              </div>
              {p.dnsName && <CopyButton value={p.dnsName} label="Copy name" />}
            </div>
          ))}
        </SectionCard>
      )}
    </div>
  );
}

function ActivateCard({
  config,
  connected,
  sidecarUp,
}: {
  config: TailscaleConfigSummary | null;
  connected: boolean;
  sidecarUp: boolean;
}) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [pending, startTransition] = useTransition();
  // Show the key form when nothing's stored, or when the user clicks "Replace".
  const [editing, setEditing] = useState(config === null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [authKey, setAuthKey] = useState('');
  const [hostname, setHostname] = useState(config?.hostname ?? 'mantle');

  const refresh = () => queryClient.invalidateQueries({ queryKey: ['network'] });

  // Poll status a few times so the Connection badge catches up after the async
  // tailscaled login (a 2xx from activate ≠ joined yet).
  function pollStatus() {
    [2000, 5000, 9000, 14000, 20000].forEach((ms) => setTimeout(refresh, ms));
  }

  /** `saves`: the person's Save, so it sounds (the other actions stay quiet). */
  function run(fn: () => Promise<NetworkResult>, opts?: { poll?: boolean; saves?: boolean }) {
    startTransition(async () => {
      try {
        const r = await fn();
        if (opts?.saves) play(r.ok ? 'success' : 'danger');
        if (r.ok) toast.success(r.message);
        else toast.error(r.message);
        refresh();
        if (r.ok && opts?.poll) pollStatus();
      } catch (err) {
        if (opts?.saves) play('danger');
        toast.error(err instanceof Error ? err.message : 'Request failed');
      }
    });
  }

  return (
    <SectionCard
      title="Activate Tailscale"
      description="Paste an auth key once. It is sealed in the vault."
      bodyClassName="space-y-4"
    >
      {!editing && config && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-muted-foreground">Saved key</span>
          <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">{config.masked}</code>
          <span className="text-muted-foreground">· device</span>
          <code className="font-mono text-xs">{config.hostname}</code>
        </div>
      )}

      {editing && (
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="ts-authkey">Auth key</Label>
            <Input
              id="ts-authkey"
              type="text"
              autoComplete="off"
              placeholder="tskey-auth-xxxxxxxxxxxx"
              value={authKey}
              onChange={(e) => setAuthKey(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Generate one in the{' '}
              <a
                href="https://login.tailscale.com/admin/settings/keys"
                target="_blank"
                rel="noreferrer"
                className="underline"
              >
                Tailscale admin console
              </a>
              . Shown once, then stored masked.
            </p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ts-hostname">Device name</Label>
            <Input
              id="ts-hostname"
              placeholder="mantle"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
              aria-describedby={hintId('ts-hostname')}
            />
            <FieldHint id="ts-hostname">This memory core&apos;s name on your tailnet.</FieldHint>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              disabled={pending || !authKey.trim()}
              onClick={() =>
                run(
                  async () => {
                    const r = await apiSend<NetworkResult>('/api/network/key', 'POST', {
                      authKey,
                      hostname,
                    });
                    if (r.ok) {
                      setAuthKey('');
                      setEditing(false);
                    }
                    return r;
                  },
                  { saves: true },
                )
              }
            >
              {pending ? <Loader2 className="animate-spin" /> : null}
              Save key
            </Button>
            {config && (
              <Button
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => setEditing(false)}
              >
                Cancel
              </Button>
            )}
          </div>
        </div>
      )}

      {!editing && config && (
        <div className="flex flex-wrap gap-2">
          {connected ? (
            <Button
              variant="outline"
              size="sm"
              disabled={pending}
              // The box can go dark: a person's act (lib/agent-ui).
              data-agent-risk="person"
              onClick={() =>
                run(() => apiSend<NetworkResult>('/api/network/deactivate', 'POST'), {
                  poll: true,
                })
              }
            >
              {pending ? <Loader2 className="animate-spin" /> : <PowerOff />}
              Deactivate
            </Button>
          ) : (
            <Button
              size="sm"
              disabled={pending || !sidecarUp}
              title={
                sidecarUp
                  ? undefined
                  : 'The tailscale sidecar is not running (normal on a dev stack; on a server, check docker compose ps tailscale)'
              }
              onClick={() =>
                run(() => apiSend<NetworkResult>('/api/network/activate', 'POST'), { poll: true })
              }
            >
              {pending ? <Loader2 className="animate-spin" /> : <Power />}
              Activate
            </Button>
          )}
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => setEditing(true)}>
            Replace key
          </Button>
          <Button variant="ghost" size="sm" disabled={pending} onClick={() => setRemoveOpen(true)}>
            Remove
          </Button>
        </div>
      )}

      <AlertDialog open={removeOpen} onOpenChange={setRemoveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Remove the network key?</AlertDialogTitle>
            <AlertDialogDescription>
              The stored auth key is deleted. It cannot be read back: to connect this memory core to
              the tailnet again you enter a new key.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => {
                setRemoveOpen(false);
                run(async () => {
                  const r = await apiSend<NetworkResult>('/api/network/key', 'DELETE');
                  if (r.ok) setEditing(true);
                  return r;
                });
              }}
            >
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {!sidecarUp && (
        <p className="text-xs text-muted-foreground">
          The Tailscale sidecar is not running here. A saved key activates on the server.
        </p>
      )}

      <div className="pt-1">
        <Button asChild variant="outline" size="sm">
          <Link href="/settings/network/connect">
            Connect a device — step-by-step
            <ArrowRight className="size-4" />
          </Link>
        </Button>
      </div>
    </SectionCard>
  );
}
