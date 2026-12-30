import { SetPageTitle } from '@/components/layout/page-title';
import { FleetSecurityClient } from './security-client';

/** Control Center > Security: how the machine of each box is protected.
 *  Data-free: the client reads the fleet matrix and this box's own status. */
export default function FleetSecurityPage() {
  return (
    <>
      <SetPageTitle title="Security" />
      <FleetSecurityClient />
    </>
  );
}
