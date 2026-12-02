'use client';

import { useEffect } from 'react';
import { apiEventStream } from '@mantle/web-ui/api-fetch';
import { desktopShell } from '@mantle/web-ui/desktop-shell';

/**
 * Desktop shell integration. Renders nothing and does nothing in a browser:
 * it activates only when the page runs inside a desktop shell, which
 * injects `window.mantleDesktop`.
 *
 * Notifications ride the assistant's global outbound ping
 * (/api/assistant/stream — the same best-effort turn signal the mobile
 * companion's no-Google fallback subscribes to), forwarded to an OS
 * notification only while the window is hidden: a visible window already
 * shows the reply in-app. Best-effort by design — the stream has no replay,
 * so a ping during a reconnect gap is simply a missed toast, never lost data.
 */
export function DesktopBridge() {
  useEffect(() => {
    const desktop = desktopShell();
    if (!desktop) return;
    return apiEventStream(
      '/api/assistant/stream',
      (data) => {
        if (document.visibilityState === 'visible') return;
        let event: { agentSlug?: string; direction?: string };
        try {
          event = JSON.parse(data) as typeof event;
        } catch {
          return;
        }
        if (event.direction !== 'outbound') return;
        desktop.notify({
          title: 'MantleOS',
          body: event.agentSlug ? `${event.agentSlug} replied` : 'Assistant replied',
        });
      },
      // Open for the life of the page (apiEventStream says why it is low).
      { priority: 'low' },
    );
  }, []);
  return null;
}
