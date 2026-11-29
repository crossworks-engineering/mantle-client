/**
 * A workspace's look (task 5edc9149): its colour and its icon, picked on
 * the workspace screen the way a folder's are (one palette, one icon set),
 * and shown in the switcher, on the workspace screens and on the share
 * marks of the lists and the item tree. The brain sends `color` and `icon`
 * (null = not picked) and the workspace's `kind`; this module says what is
 * drawn when nothing is picked, so every surface draws the same.
 *
 * Pure, so the node test runner covers it (workspace-look.test.ts).
 */
import { isAppTint, type AppTint } from '@mantle/client-types/app-nav';
import type { WorkspaceKind, WorkspaceLook } from './contract/workspaces';

/** The icon a workspace shows when none is picked, by its kind. Each is in
 *  the curated set (components/app-nav/app-icons.ts). */
export const WORKSPACE_DEFAULT_ICONS: Readonly<Record<WorkspaceKind, string>> = {
  admin: 'lucide:shield-check',
  team: 'lucide:users',
  private: 'lucide:lock',
  other: 'lucide:layers',
};

const KINDS = Object.keys(WORKSPACE_DEFAULT_ICONS) as WorkspaceKind[];

/** What a look is read from: a workspace row, a switcher entry or a chip. */
export type LookSource = WorkspaceLook;

/** A look ready to draw: a tint or null (the neutral colour), and an icon. */
export type ResolvedLook = { color: AppTint | null; icon: string; kind: WorkspaceKind };

/** The workspace's kind: the brain's, else other (none known). */
export function workspaceKindOf(w: LookSource | null | undefined): WorkspaceKind {
  return w?.kind && KINDS.includes(w.kind) ? w.kind : 'other';
}

/** The look to draw: the picked colour and icon, else the defaults. */
export function resolveWorkspaceLook(w: LookSource | null | undefined): ResolvedLook {
  const kind = workspaceKindOf(w);
  const icon = typeof w?.icon === 'string' && w.icon.trim() ? w.icon : null;
  return {
    kind,
    color: isAppTint(w?.color) ? w.color : null,
    icon: icon ?? WORKSPACE_DEFAULT_ICONS[kind],
  };
}

/** Workspace looks by id, from every list the client holds (the shell's
 *  workspaces, GET /api/workspaces): a surface whose rows carry only a
 *  workspace id and name (the grant panel) draws each row's face from here.
 *  A later list wins for the same id. */
export function looksById(
  ...lists: (readonly (LookSource & { id: string })[] | undefined)[]
): ReadonlyMap<string, LookSource> {
  const out = new Map<string, LookSource>();
  for (const list of lists) for (const w of list ?? []) out.set(w.id, w);
  return out;
}
