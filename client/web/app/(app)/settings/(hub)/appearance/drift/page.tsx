import { SetPageTitle } from '@/components/layout/page-title';
import { DriftLab } from '@/components/appearance/drift-lab';

/**
 * The Drift lab: every option of the brain's background, live in the current
 * theme, saved through the generator's path.
 * Reached from the background generator on the Appearance screen.
 */
export default function DriftLabPage() {
  return (
    <div className="p-4 md:p-6">
      <SetPageTitle title="Drift lab" />
      <DriftLab />
    </div>
  );
}
