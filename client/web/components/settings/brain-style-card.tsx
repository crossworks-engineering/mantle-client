'use client';

import { useState } from 'react';
import { Button } from '@mantle/web-ui/ui/button';
import { Label } from '@mantle/web-ui/ui/label';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@mantle/web-ui/ui/select';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import { Textarea } from '@mantle/web-ui/ui/textarea';
import type { ProfilePreferences } from '@mantle/client-types';
// The browser-safe LEAF, not the @mantle/content barrel (that pulls server
// code into the client bundle).
import { PURPOSE_ARCHETYPES } from '@mantle/content-core/onboarding-questions';
import { PurposeFieldNote } from '@/components/purpose-field-note';
import { useIsBrainOwner } from '@/components/workspaces/use-shell-workspaces';
import { OWNER_ONLY_PROMPT_TEXT } from '@/lib/profile-owner-fields';
import { checkPurpose } from '@/lib/purpose-input';
import { useBrainPreferences, useBrainPreferencesSave } from './brain-profile-save';

/**
 * What every assistant is told about this memory core: its speciality, what
 * it is for and the house style (Settings > Agents, Style tab; owner's word
 * 2026-12-19: they are the memory core's, so they left the Profile screen).
 * Only the brain owner sets them (W7a: PUT /api/profile answers 403 for
 * anyone else); another login reads why.
 */
export function BrainStyleCard() {
  const owner = useIsBrainOwner();
  const prefs = useBrainPreferences();
  return (
    <SectionCard
      title="Style"
      description={owner ? 'What every assistant is told about this memory core.' : undefined}
      data-testid="brain-style"
    >
      {!owner ? (
        <p className="text-xs text-muted-foreground" data-testid="profile-owner-only">
          {OWNER_ONLY_PROMPT_TEXT}
        </p>
      ) : prefs.data ? (
        <StyleForm key={prefs.dataUpdatedAt} initial={prefs.data.preferences} />
      ) : prefs.isError ? (
        <p className="text-sm text-destructive-ink">Could not read the style.</p>
      ) : (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}
    </SectionCard>
  );
}

function StyleForm({ initial }: { initial: ProfilePreferences }) {
  const [archetype, setArchetype] = useState(
    initial.purposeArchetype ?? PURPOSE_ARCHETYPES[0]!.key,
  );
  const [purpose, setPurpose] = useState(initial.purpose ?? '');
  const [houseStyle, setHouseStyle] = useState(initial.houseStyle ?? '');
  const [error, setError] = useState<string | null>(null);
  const purposeCheck = checkPurpose(purpose);
  const save = useBrainPreferencesSave(setError);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        // The server refuses an over-long purpose (400); stop here with the reason.
        if (purposeCheck.over) {
          setError('“What this memory core is for” is too long. Keep it to one or two sentences.');
          return;
        }
        save.mutate({ purposeArchetype: archetype, purpose, houseStyle });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="purposeArchetype">Speciality</Label>
        <Select value={archetype} onValueChange={setArchetype}>
          <SelectTrigger id="purposeArchetype">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PURPOSE_ARCHETYPES.map((a) => (
              <SelectItem key={a.key} value={a.key}>
                {a.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="purpose">What this memory core is for</Label>
        <Textarea
          id="purpose"
          name="purpose"
          rows={3}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="A sentence or two on what this memory core is mainly used for."
          aria-invalid={purposeCheck.over || undefined}
          aria-describedby="purpose-note purpose-help"
        />
        <PurposeFieldNote id="purpose-note" check={purposeCheck} />
        <p id="purpose-help" className="text-xs text-muted-foreground">
          Added at the top of every conversation. Blank clears it.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="houseStyle">House style</Label>
        <Textarea
          id="houseStyle"
          name="houseStyle"
          rows={4}
          value={houseStyle}
          maxLength={2000}
          onChange={(e) => setHouseStyle(e.target.value)}
          placeholder={
            'e.g. Never use em dashes (\u2014). Use a comma, a colon, or parentheses instead.'
          }
        />
        <p className="text-xs text-muted-foreground">
          Your writing rules, added to every agent&apos;s prompt. Blank clears it.
        </p>
      </div>
      {error ? <p className="text-sm text-destructive-ink">{error}</p> : null}
      <Button type="submit" size="sm" disabled={save.isPending}>
        {save.isPending ? 'Saving' : 'Save'}
      </Button>
    </form>
  );
}
