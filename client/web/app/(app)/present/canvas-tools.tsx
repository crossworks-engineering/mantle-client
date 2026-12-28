import { useRef, useState } from 'react';
import { Code, Expand, RotateCcw } from 'lucide-react';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { HeaderTool } from '@/components/layout/item-header';

/**
 * The kind tools of a canvas, for this box's own (present-view.tsx) and a
 * shared one: Full screen (the browser's Fullscreen API on the frame alone,
 * for presenting; a deck's arrow keys reach it there), Replay (a new frame
 * from the start, so an animation runs again) and Source (pressed while the
 * source shows). `frame` is what the sandbox takes.
 */
export function useCanvasTools({ rev, onReplay }: { rev: number; onReplay: () => void }) {
  const toast = useToast();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [replay, setReplay] = useState(0);
  const [showSource, setShowSource] = useState(false);
  // Full screen needs the frame: none while it loads or after it was stopped.
  const [frameUp, setFrameUp] = useState(false);

  const tools: HeaderTool[] = [
    {
      key: 'full-screen',
      label: 'Full screen',
      icon: <Expand />,
      disabled: showSource || !frameUp,
      onSelect: () => {
        const frame = frameRef.current;
        if (!frame) return;
        frame
          .requestFullscreen()
          .then(() => frame.focus())
          .catch(() => toast.error('Full screen is not available here'));
      },
    },
    {
      key: 'replay',
      label: 'Replay from the start',
      icon: <RotateCcw />,
      disabled: showSource,
      // Replay also reads the canvas again: a save that came in since shows.
      onSelect: () => {
        setReplay((n) => n + 1);
        onReplay();
      },
    },
    {
      key: 'source',
      label: showSource ? 'Back to the canvas' : 'Source (read only)',
      icon: <Code />,
      pressed: showSource,
      onSelect: () => setShowSource((v) => !v),
    },
  ];

  return {
    tools,
    showSource,
    frame: {
      frameRef,
      // A new save (rev) or Replay starts the canvas again.
      reloadKey: `${rev}:${replay}`,
      onReady: () => setFrameUp(true),
      // Reloading (a save, Replay) or stopped: no frame to fill the screen
      // with until it is ready again.
      onDown: () => setFrameUp(false),
    },
  };
}

/** A canvas's source, read only, in place of the canvas. */
export function CanvasSource({ children }: { children: string }) {
  return (
    <pre
      tabIndex={0}
      aria-label="Canvas source (read only)"
      className="absolute inset-0 m-0 overflow-auto p-6 font-mono text-xs leading-relaxed whitespace-pre-wrap text-foreground scrollbar-thin"
    >
      {children}
    </pre>
  );
}
