import { SetPageTitle } from '@/components/layout/page-title';
import { AgentsClient } from './agents-client';

/** Debug → Agents: configured agents and their activity. Data-free
 *  — AgentsClient fetches GET /api/debug/agents. */
export default async function DebugAgentsPage() {
  return (
    <div className="space-y-4 p-4 md:p-6">
      <SetPageTitle title="Agents" />
      <AgentsClient />
    </div>
  );
}
