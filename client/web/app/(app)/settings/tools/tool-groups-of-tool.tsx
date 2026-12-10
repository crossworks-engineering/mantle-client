'use client';

import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { toolGroupHref, type ToolGroupRow } from '@/lib/tool-group-links';

/**
 * The groups that hold one tool, each with whether it is on. A tool reaches
 * an agent or an app only through a group, so this is where its reach shows.
 * Each name opens the group. No level (W7b): nothing has one.
 */
export function ToolGroupsOfTool({
  groups,
  pending,
  error,
}: {
  /** The groups holding this tool (`groupsHolding`). */
  groups: ToolGroupRow[];
  pending: boolean;
  error: string | null;
}) {
  return (
    <section
      className="space-y-2 rounded-xl border border-border bg-card p-4 md:p-5"
      aria-labelledby="tool-groups"
    >
      <p id="tool-groups" className="text-sm font-semibold">
        Tool groups
      </p>
      {pending ? (
        <p className="text-xs text-muted-foreground">Loading tool groups…</p>
      ) : error ? (
        <p className="text-xs text-muted-foreground">Couldn’t load the tool groups: {error}</p>
      ) : groups.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          In no group, so no agent or app can use it.{' '}
          <Link href="/settings/tool-groups" className="underline underline-offset-2">
            Open tool groups
          </Link>
        </p>
      ) : (
        <ul className="space-y-1">
          {groups.map((g) => (
            <li key={g.id} className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-sm">
              <Link
                href={toolGroupHref(g.slug)}
                className="truncate underline-offset-2 hover:underline"
              >
                {g.name}
              </Link>
              <span className="text-xs text-muted-foreground">{g.enabled ? 'on' : 'off'}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * Beside "External access": an MCP tool's connector that is switched off
 * stops every call, whatever the switch says. Links to the connector's group.
 */
export function ConnectorOffNote({ group }: { group: ToolGroupRow | null }) {
  if (!group) return null;
  return (
    <p className="flex items-start gap-1.5 rounded-md border border-warning/40 bg-warning/10 px-2.5 py-1.5 text-xs text-warning-ink">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden />
      <span>
        Its connector is switched off: nobody can call this tool.{' '}
        <Link href={toolGroupHref(group.slug)} className="underline underline-offset-2">
          Open {group.name}
        </Link>
      </span>
    </p>
  );
}
