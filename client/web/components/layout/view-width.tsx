'use client';

import type { ReactNode } from 'react';
import {
  AlignHorizontalJustifyCenter,
  AlignHorizontalJustifyStart,
  StretchHorizontal,
} from 'lucide-react';
import { MeasurePane } from '@mantle/web-ui/ui/measure-pane';
import { ToggleGroup, ToggleGroupItem } from '@mantle/web-ui/ui/toggle-group';
import { useShellWorkspaces } from '@/components/workspaces/use-shell-workspaces';
import { usePersistedState } from '@/lib/use-persisted-state';
import { VIEW_WIDTHS, parseViewWidth, viewWidthKey, type ViewWidth } from '@/lib/view-width';

const CHOICES = {
  centred: { label: 'Centred', icon: AlignHorizontalJustifyCenter },
  left: { label: 'Left, with a width handle', icon: AlignHorizontalJustifyStart },
  full: { label: 'Full width', icon: StretchHorizontal },
} as const;

/** The width the login chose for a view (`id`), kept in this browser. */
export function useViewWidth(id: string) {
  const loginId = useShellWorkspaces()?.loginId ?? null;
  return usePersistedState<ViewWidth>(viewWidthKey(id, loginId), 'centred', parseViewWidth);
}

/** Centred, left or full width. Not on a phone: a view fills it anyway. */
export function ViewWidthSwitch({
  width,
  onWidth,
}: {
  width: ViewWidth;
  onWidth: (w: ViewWidth) => void;
}) {
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={width}
      onValueChange={(v) => v && onWidth(v as ViewWidth)}
      aria-label="Width"
      className="hidden shrink-0 md:flex"
    >
      {VIEW_WIDTHS.map((w) => {
        const { label, icon: Icon } = CHOICES[w];
        return (
          <ToggleGroupItem key={w} value={w} aria-label={label} title={label}>
            <Icon />
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

/**
 * The room of a view with a `ViewWidthSwitch`. Left is the column of
 * `MeasurePane`, with its handle and its lock; full width is that column,
 * locked, so the lock and the switch are one choice. Centred, the children
 * set their own width. They stay mounted through a change.
 */
export function ViewWidthPane({
  id,
  width,
  onWidth,
  defaultSize,
  children,
}: {
  id: string;
  width: ViewWidth;
  onWidth: (w: ViewWidth) => void;
  /** The first width of the column: the view's centred width. */
  defaultSize: string;
  children: ReactNode;
}) {
  return (
    <MeasurePane
      id={id}
      defaultSize={defaultSize}
      off={width === 'centred'}
      locked={width === 'full'}
      onLockedChange={(locked) => onWidth(locked ? 'full' : 'left')}
    >
      {children}
    </MeasurePane>
  );
}
