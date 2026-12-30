import { SetPageTitle } from '@/components/layout/page-title';
import { SecwallClient } from './secwall-client';

/** Control Center > Secwall: what the edge guard of each box refused, from
 *  the company's own secwall server. Data-free: the client reads the brain. */
export default function FleetSecwallPage() {
  return (
    <>
      <SetPageTitle title="Secwall" />
      <SecwallClient />
    </>
  );
}
