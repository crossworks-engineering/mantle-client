import { SetPageTitle } from '@/components/layout/page-title';
import { SpendClient } from './spend-client';

/** Debug → Spend: token spend by model and by agent (7d). Data-free —
 *  SpendClient fetches GET /api/debug/spend. */
export default async function DebugSpendPage() {
  return (
    <div className="space-y-4 p-4 md:p-6">
      <SetPageTitle title="Spend" />
      <SpendClient />
    </div>
  );
}
