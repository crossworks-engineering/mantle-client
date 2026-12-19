/**
 * The brain's own prompt text: what the brain is for (`purpose`), its
 * speciality (`purposeArchetype`) and the house style (`houseStyle`). They
 * ride every agent's prompt, so every heartbeat's turn, and only the brain
 * owner (its anchor login) changes them (W7a: PUT /api/profile answers 403
 * for anyone else when one of them changes; the onboarding purpose and
 * persona steps likewise). They live on Settings > Agents, Style tab
 * (components/settings/brain-style-card.tsx), never on the Profile screen
 * (owner's word, 2026-12-19). Another login neither sees nor sends them.
 *
 * Pinned by profile-owner-fields.test.ts.
 */

/** What a login that is not the brain owner reads where those fields are. */
export const OWNER_ONLY_PROMPT_TEXT =
  "What this memory core is for, its speciality and the house style are the memory core owner's to set.";
