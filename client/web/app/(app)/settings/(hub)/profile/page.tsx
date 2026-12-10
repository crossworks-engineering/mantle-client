import { SetPageTitle } from '@/components/layout/page-title';
import { ProfileClient } from './profile-client';
import { SoundSettings } from '@/components/settings/sound-settings';
import { CompanySignInSection } from '@/components/oidc/company-sign-in-section';

/**
 * /settings/profile — the operator's own preferences (auth gate only).
 *
 * Preferences, the reminder-capable agent list, and the owner id are fetched
 * client-side via `GET /api/profile` (Phase 2 · Task 4), so the screen carries
 * no in-process DB read. The "now in your settings" sample is computed live in
 * the client from the chosen tz/locale.
 */
export default async function ProfilePage() {
  return (
    <div className="space-y-4 p-4 md:p-6">
      <SetPageTitle title="Profile" />
      <ProfileClient />
      <CompanySignInSection card />
      <SoundSettings />
    </div>
  );
}
