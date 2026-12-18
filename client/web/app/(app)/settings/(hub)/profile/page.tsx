import { SetPageTitle } from '@/components/layout/page-title';
import { ProfileScreen } from './profile-screen';
import { SoundSettings } from '@/components/settings/sound-settings';
import { CompanySignInSection } from '@/components/oidc/company-sign-in-section';

/**
 * /settings/profile — the login's own preferences (auth gate only). Open to
 * every login: an Admin user gets the full form, any other login its own
 * things only (profile-screen.tsx).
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
      <ProfileScreen />
      <CompanySignInSection card />
      <SoundSettings />
    </div>
  );
}
