'use client';

import { useState } from 'react';
import { Button } from '@mantle/web-ui/ui/button';
import { Input } from '@mantle/web-ui/ui/input';
import { Label } from '@mantle/web-ui/ui/label';
import { SectionCard } from '@mantle/web-ui/ui/section-card';
import { Spinner } from '@mantle/web-ui/ui/spinner';
import type { ProfilePreferences } from '@mantle/client-types';
import { useBrainPreferences, useBrainPreferencesSave } from './brain-profile-save';

/**
 * The names in the top bar of this memory core: the site name and the peer
 * name (Settings > Appearance, owner's word 2026-12-19: they are the memory
 * core's, not one login's, so they left the Profile screen).
 */
export function BrainNamesCard() {
  const prefs = useBrainPreferences();
  return (
    <SectionCard
      title="Header"
      description="The names in the top bar of this memory core."
      data-testid="brain-names"
    >
      {prefs.data ? (
        <NamesForm key={prefs.dataUpdatedAt} initial={prefs.data.preferences} />
      ) : prefs.isError ? (
        <p className="text-sm text-destructive-ink">Could not read the names.</p>
      ) : (
        <div className="flex justify-center py-6">
          <Spinner />
        </div>
      )}
    </SectionCard>
  );
}

function NamesForm({ initial }: { initial: ProfilePreferences }) {
  const [siteName, setSiteName] = useState(initial.siteName ?? '');
  const [peerName, setPeerName] = useState(initial.peerName ?? '');
  const [error, setError] = useState<string | null>(null);
  const save = useBrainPreferencesSave(setError);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        setError(null);
        save.mutate({ siteName, peerName });
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="siteName">Site name</Label>
        <Input
          id="siteName"
          name="siteName"
          value={siteName}
          maxLength={40}
          onChange={(e) => setSiteName(e.target.value)}
          placeholder="mantle"
        />
        <p className="text-xs text-muted-foreground">
          Replaces the &ldquo;mantle&rdquo; wordmark at the top left.
        </p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="peerName">Peer name</Label>
        <Input
          id="peerName"
          name="peerName"
          value={peerName}
          maxLength={40}
          onChange={(e) => setPeerName(e.target.value)}
          placeholder="e.g. Refinery North"
        />
        <p className="text-xs text-muted-foreground">Shown in the centre of the header.</p>
      </div>
      {error ? <p className="text-sm text-destructive-ink">{error}</p> : null}
      <Button type="submit" size="sm" disabled={save.isPending}>
        {save.isPending ? 'Saving' : 'Save'}
      </Button>
    </form>
  );
}
