'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Compass } from 'lucide-react';
import { apiFetch, apiSend } from '@mantle/web-ui/api-fetch';
import { Avatar, AvatarFallback } from '@mantle/web-ui/ui/avatar';
import { Button } from '@mantle/web-ui/ui/button';
import { RowButton } from '@mantle/web-ui/ui/row-button';
import { Input } from '@mantle/web-ui/ui/input';
import { Label } from '@mantle/web-ui/ui/label';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { useToast } from '@mantle/web-ui/ui/toast';
import type { AvatarParts } from '@mantle/web-ui/avatar-parts';
import { AvatarPicker, type AvatarValue } from '@/components/avatar-picker';
import { TimezoneSelect } from '@/components/ui/timezone-select';
import { useViewerLogin } from '@/components/workspaces/use-shell-workspaces';
import { agentInitials } from '@/lib/agent-color';

type Personal = {
  timezone: string;
  locale: string;
  avatarSeed: string | null;
  avatarParts: AvatarParts | null;
  userId: string;
};

const PERSONAL_KEY = ['profile', 'personal'] as const;

/**
 * A member's own time zone, language and avatar (GET/PUT
 * /api/profile/personal). The route writes only these keys, and only to the
 * login's own row: nothing here changes the memory core for the others.
 */
export function MemberPersonal({ name }: { name: string }) {
  const personal = useQuery({
    queryKey: PERSONAL_KEY,
    queryFn: () => apiFetch<Personal>('/api/profile/personal'),
  });
  return (
    <SectionCard
      title="Time, language and avatar"
      description="Your own settings. They change nothing for the others."
      data-testid="member-profile-personal"
    >
      {personal.data ? (
        <PersonalForm key={personal.dataUpdatedAt} initial={personal.data} name={name} />
      ) : personal.isError ? (
        <p className="text-sm text-destructive-ink">Could not read your settings.</p>
      ) : (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}
    </SectionCard>
  );
}

function PersonalForm({ initial, name }: { initial: Personal; name: string }) {
  const viewer = useViewerLogin();
  const queryClient = useQueryClient();
  const toast = useToast();
  const [tz, setTz] = useState(initial.timezone);
  const [loc, setLoc] = useState(initial.locale);
  const [avatar, setAvatar] = useState<AvatarValue | null>(
    initial.avatarSeed
      ? { seed: initial.avatarSeed, ...(initial.avatarParts ? { parts: initial.avatarParts } : {}) }
      : null,
  );
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: () =>
      apiSend('/api/profile/personal', 'PUT', {
        timezone: tz,
        locale: loc,
        avatarSeed: avatar?.seed ?? '',
        avatarParts: avatar?.parts ?? {},
        loginId: viewer?.loginId,
      }),
    onSuccess: () => {
      setError(null);
      toast.success('Saved');
      void queryClient.invalidateQueries({ queryKey: PERSONAL_KEY });
      // The header avatar reads the shell payload.
      void queryClient.invalidateQueries({ queryKey: ['shell'] });
      void queryClient.invalidateQueries({ queryKey: ['people'] });
    },
    onError: (err) => setError(err instanceof Error ? err.message : String(err)),
  });

  const detect = () => {
    setTz(Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC');
    if (typeof navigator !== 'undefined' && navigator.language) setLoc(navigator.language);
  };

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="member-timezone">Time zone</Label>
          <RowButton
            onClick={detect}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
          >
            <Compass className="size-3" /> Detect from browser
          </RowButton>
        </div>
        <TimezoneSelect id="member-timezone" value={tz} onValueChange={setTz} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="member-locale">Language and date format</Label>
        <Input
          id="member-locale"
          value={loc}
          onChange={(e) => setLoc(e.target.value)}
          placeholder="en-GB"
        />
      </div>
      <div className="space-y-2">
        <Label>Avatar</Label>
        <AvatarPicker
          value={avatar}
          onChange={setAvatar}
          fallbackSeed={initial.userId}
          emptyPreview={
            <Avatar className="size-16 border">
              <AvatarFallback className="text-lg">{agentInitials(name || 'You')}</AvatarFallback>
            </Avatar>
          }
        />
      </div>
      {error ? <p className="text-sm text-destructive-ink">{error}</p> : null}
      <Button type="submit" size="sm" disabled={save.isPending || !viewer?.loginId}>
        {save.isPending ? 'Saving' : 'Save'}
      </Button>
    </form>
  );
}
