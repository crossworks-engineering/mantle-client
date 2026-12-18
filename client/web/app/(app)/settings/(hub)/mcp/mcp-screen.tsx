'use client';

import { Spinner } from '@mantle/web-ui/ui/spinner';
import { hasArea } from '@/lib/workspaces';
import { mcpSourceFor } from '@/lib/mcp-screen';
import { useViewerAreas } from '@/components/workspaces/use-shell-workspaces';
import { useShellRole } from '@/components/layout/shell-role';
import { McpSettingsClient } from './mcp-client';

/**
 * The one MCP screen (workspaces W7b), on the side this login reads
 * (mcpSourceFor): the brain's for an Admin user with the Settings area (the
 * brain classes /api/mcp-settings, /api/mcp-clients and /api/mcp-status as
 * `settings`), its own for every other login: a member, and an Admin user
 * without the area.
 */
export function McpScreen() {
  const source = mcpSourceFor(useShellRole(), hasArea(useViewerAreas(), 'settings'));
  switch (source) {
    case 'brain':
    case 'own':
      return <McpSettingsClient source={source} />;
    default:
      return (
        <div className="flex h-full items-center justify-center">
          <Spinner />
        </div>
      );
  }
}
