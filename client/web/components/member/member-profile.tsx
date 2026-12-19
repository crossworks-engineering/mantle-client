'use client';

import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { apiFetch } from '@mantle/web-ui/api-fetch';
import { Button } from '@mantle/web-ui/ui/button';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { MemberPersonal } from '@/components/member/member-personal';
import { MemberPasswordDialog } from '@/components/member/member-password-dialog';
import { ProfileDescriptionControl } from '@/components/profile-description-control';
import { useViewerLogin } from '@/components/workspaces/use-shell-workspaces';
import { changePasswordOffered } from '@/lib/oidc/flow';
import { useOidcStatusKnown } from '@/lib/oidc/use-oidc';
import { tokenFromCompanySignIn } from '@mantle/web-ui/token-claims';
import { tokenStore } from '@mantle/web-ui/token-store';
import type { PersonCard } from '@/lib/messenger/dto';

/**
 * The Profile screen of a login with no Admin seat (a member): what is
 * about that login only. Its description (its own card, GET
 * /api/people/:id; PUT /api/profile/description) and its password (POST
 * /api/auth/change-password), and its own time zone, language and avatar
 * (GET/PUT /api/profile/personal). Every route here serves every login. The
 * memory core's own settings (the site name, the purpose, the reminders)
 * are on the Admin user's Profile screen, never here.
 */
export function MemberProfile() {
  const me = useViewerLogin()?.loginId;
  const card = useQuery({
    queryKey: ['people', me],
    queryFn: () => apiFetch<{ person: PersonCard }>(`/api/people/${me}`),
    enabled: !!me,
  });
  const oidcKnown = useOidcStatusKnown();
  const [companySession, setCompanySession] = useState(false);
  useEffect(() => {
    setCompanySession(tokenFromCompanySignIn(tokenStore.get() ?? ''));
  }, []);
  const [passwordOpen, setPasswordOpen] = useState(false);

  return (
    <>
      <SectionCard
        title="Your description"
        description="A line on your card so the team and its agents know who you are."
        data-testid="member-profile-description"
      >
        {card.isPending ? (
          <div className="flex justify-center py-6">
            <Spinner />
          </div>
        ) : (
          <ProfileDescriptionControl
            // Remounted per card read, so it starts from what is stored.
            key={card.dataUpdatedAt}
            initial={card.data?.person.description ?? ''}
          />
        )}
      </SectionCard>
      <MemberPersonal name={card.data?.person.name ?? ''} />
      {changePasswordOffered(oidcKnown, companySession) ? (
        <SectionCard
          title="Password"
          description="A change signs your other devices out."
          data-testid="member-profile-password"
          actions={
            <Button variant="outline" size="sm" onClick={() => setPasswordOpen(true)}>
              <KeyRound className="size-4" /> Change password
            </Button>
          }
        />
      ) : null}
      <MemberPasswordDialog open={passwordOpen} onOpenChange={setPasswordOpen} />
    </>
  );
}
