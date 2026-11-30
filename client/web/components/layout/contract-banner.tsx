'use client';

/**
 * Wire-contract handshake (split plan P3) and the brain floor (T13). The
 * interface and the brain ship from separate repos on separate version
 * streams. Two checks against /api/version: CONTRACT_VERSION must agree (it
 * only moves on breaking wire changes), and the brain must be at or above
 * BRAIN_FLOOR, the oldest brain this client keeps code for. When either
 * fails, every screen is about to fail in some confusing local way (missing
 * fields, dead buttons), so say the real reason once, at the top of the rail,
 * and point at the fix.
 *
 * Renders nothing while loading and on fetch failure: unreachable is not
 * incompatible, and the rest of the app already surfaces unreachable loudly.
 */

import { useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { AlertTriangle } from 'lucide-react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { CONTRACT_VERSION } from '@mantle/web-ui/version';
import { BRAIN_FLOOR, updateNeeded } from '@/lib/brain-floor';
import { hasArea } from '@/lib/workspaces';
import { useViewerAreas } from '@/components/workspaces/use-shell-workspaces';

// A mismatch cannot fix itself without a roll on one side, and a roll reloads
// the tab — so one check per hour is plenty and keeps the rail quiet.
const RECHECK_MS = 60 * 60 * 1000;

export function ContractBanner({ onNavigate }: { onNavigate?: () => void }) {
  // /settings/updates is the settings area's.
  const manages = hasArea(useViewerAreas(), 'settings');
  const versionQuery = useQuery({
    queryKey: ['server-version'],
    queryFn: () => apiFetch<{ version?: string; contractVersion?: number }>('/api/version'),
    staleTime: RECHECK_MS,
    refetchInterval: RECHECK_MS,
  });

  const server = versionQuery.data;
  const side = updateNeeded(server, CONTRACT_VERSION);
  if (!server || !side) return null;

  const older = side === 'brain';
  const tone =
    'flex items-center gap-2 rounded-md bg-destructive px-3 py-2 text-xs font-medium text-destructive-foreground group-data-[nav-collapsed=true]/shell:justify-center group-data-[nav-collapsed=true]/shell:px-0 group-data-[nav-collapsed=true]/shell:py-2';
  if (!manages) {
    // Without the settings area nothing here can be updated, and
    // /settings/updates is closed: say it, with no link.
    return (
      <div className="px-3 pt-3 group-data-[nav-collapsed=true]/shell:px-2">
        <div
          role="status"
          className={tone}
          title="This app and the memory core are on versions that do not work together. An admin must update one of them."
        >
          <AlertTriangle className="size-4 shrink-0" />
          <span className="truncate group-data-[nav-collapsed=true]/shell:hidden">
            Needs an update: tell an admin
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="px-3 pt-3 group-data-[nav-collapsed=true]/shell:px-2">
      <Link
        href="/settings/updates"
        onClick={onNavigate}
        className="flex items-center gap-2 rounded-md bg-destructive px-3 py-2 text-xs font-medium text-destructive-foreground transition-colors hover:bg-destructive/90 group-data-[nav-collapsed=true]/shell:justify-center group-data-[nav-collapsed=true]/shell:px-0 group-data-[nav-collapsed=true]/shell:py-2"
        title={`This interface needs memory core v${BRAIN_FLOOR} or newer and speaks wire contract v${CONTRACT_VERSION}; the memory core is ${server.version ? `v${server.version}` : 'of unknown version'} and speaks v${server.contractVersion ?? '?'}. Update the ${older ? 'memory core' : 'interface'}.`}
      >
        <AlertTriangle className="size-4 shrink-0" />
        <span className="truncate group-data-[nav-collapsed=true]/shell:hidden">
          {older
            ? 'Memory core too old for this interface'
            : 'Interface too old for this memory core'}
        </span>
      </Link>
    </div>
  );
}
