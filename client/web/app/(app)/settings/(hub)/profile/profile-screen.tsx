'use client';

import { MemberProfile } from '@/components/member/member-profile';
import { useViewerAreas } from '@/components/workspaces/use-shell-workspaces';
import { holdsAdminSeat } from '@/lib/workspaces';
import { ProfileClient } from './profile-client';

/**
 * Which Profile a login gets (owner's word, 2026-12-18: Profile is every
 * login's). An Admin user gets the full form (GET and PUT /api/profile,
 * which the memory core answers for an Admin user only). A login with no
 * Admin seat gets its own things only (MemberProfile). A memory core that
 * names no areas: an admin, as everywhere (holdsAdminSeat).
 */
export function ProfileScreen() {
  return holdsAdminSeat(useViewerAreas()) ? <ProfileClient /> : <MemberProfile />;
}
