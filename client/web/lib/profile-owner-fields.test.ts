import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (rel: string) => readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');

describe("the brain owner's prompt text (W7a)", () => {
  it('lives on the Style card, which shows it to the owner only', () => {
    const src = read('../components/settings/brain-style-card.tsx');
    expect(src).toContain('const owner = useIsBrainOwner();');
    expect(src).toMatch(/\{!owner \? \(\s*<p[^>]*data-testid="profile-owner-only"/);
    expect(src).toContain('save.mutate({ purposeArchetype: archetype, purpose, houseStyle })');
  });

  it("the Profile screen sends none of it, nor the memory core's names (owner, 2026-12-19)", () => {
    const src = read('../app/(app)/settings/(hub)/profile/profile-client.tsx');
    for (const key of ['purpose', 'purposeArchetype', 'houseStyle', 'siteName', 'peerName']) {
      expect(src).not.toMatch(new RegExp(`\\b${key}\\b`));
    }
  });
});

describe('onboarding: the purpose and persona steps are the owner’s (W7a)', () => {
  const src = read('../app/onboarding/onboarding-client.tsx');

  it('anyone else continues past them without a save', () => {
    expect(src).toContain('owner={isOwnerShell(shellQuery.data)}');
    expect(src).toContain("{step === 'purpose' && owner && (");
    expect(src).toContain("{step === 'personality' && owner && (");
    expect(src).toMatch(
      /case 'purpose':\s*return owner\s*\? \{ label: 'Save & continue', onClick: onSavePurpose \}\s*: \{ label: 'Continue'/,
    );
    expect(src).toMatch(
      /case 'personality':\s*return owner\s*\? \{ label: 'Save & continue', onClick: onSavePersona \}\s*: \{ label: 'Continue'/,
    );
  });
});
