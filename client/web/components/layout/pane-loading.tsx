import { Spinner } from '@mantle/web-ui/ui/spinner';

/**
 * What a pane shows while its code loads: the editors and grids are split
 * out of a screen's first load (dynamic()), so the list paints first and
 * the pane's code arrives a moment later. The pane keeps its size, so
 * nothing shifts when the code lands.
 */
export function PaneLoading() {
  return (
    <div className="flex h-full items-center justify-center" aria-busy="true">
      <Spinner />
    </div>
  );
}
