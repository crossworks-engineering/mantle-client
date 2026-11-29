/**
 * The oldest brain this client supports: one floor in place of a guess per
 * feature (product audit T13, owner's word 2026-11-29). Every box in the
 * field runs this brain or a newer one, so the client keeps no code for a
 * brain below it. A brain below the floor shows the update banner.
 *
 * Raise it once every box runs a newer brain, and remove the code that
 * guards a field or route the new floor always has.
 */
export const BRAIN_FLOOR = '0.712.38';

/** A version as [major, minor, patch], or null when it is not one (a mock, a
 *  dev build with no number). A suffix such as `-dev` is ignored. */
function parts(version: string): [number, number, number] | null {
  const m = /^v?(\d+)\.(\d+)\.(\d+)/.exec(version.trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** Whether the brain's `/api/version` names a version below the floor. False
 *  for no version or one that is not a number: unknown is not old. */
export function belowFloor(version: unknown): boolean {
  if (typeof version !== 'string') return false;
  const got = parts(version);
  const floor = parts(BRAIN_FLOOR);
  if (!got || !floor) return false;
  const [major, minor, patch] = got;
  const [floorMajor, floorMinor, floorPatch] = floor;
  if (major !== floorMajor) return major < floorMajor;
  if (minor !== floorMinor) return minor < floorMinor;
  return patch < floorPatch;
}

/** Which side must update, from the brain's `/api/version` answer: `brain`
 *  when it is below the floor or speaks an older wire contract, `interface`
 *  when it speaks a newer one, null when they work together (or while the
 *  answer is not in). */
export function updateNeeded(
  server: { version?: string; contractVersion?: number } | null | undefined,
  contractVersion: number,
): 'brain' | 'interface' | null {
  if (!server) return null;
  if (typeof server.contractVersion === 'number' && server.contractVersion !== contractVersion) {
    return server.contractVersion < contractVersion ? 'brain' : 'interface';
  }
  return belowFloor(server.version) ? 'brain' : null;
}
