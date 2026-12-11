/**
 * The maths of `MeasurePane`'s handle, kept apart so it can be tested.
 *
 * The column sits at the LEFT of its room; its right edge is the handle. The
 * handle never comes closer than `LOCK_ZONE` to the room's right edge, which
 * is where the Activity column starts: there it would slip under Activity's
 * own handle. A drag that reaches that zone asks to LOCK instead: the column
 * then fills the room, its edge and Activity's edge are one, and Activity's
 * handle moves both. Unlocking puts the handle `UNLOCK_STEP` back from the
 * edge, outside the zone, so it does not lock again at once.
 */

/** How close (px) the handle may come to the room's right edge. */
export const LOCK_ZONE = 16;

/** How far (px) from the room's right edge an unlocked handle lands. */
export const UNLOCK_STEP = 20;

/** Where a drag (or a key) leaves the column: its width, and whether it
 *  asks to lock. `room` is the width the column may fill. */
export function measureAt(
  wanted: number,
  room: number,
  min: number,
): { width: number; lock: boolean } {
  const max = Math.max(min, room - LOCK_ZONE);
  if (wanted >= max) return { width: max, lock: true };
  return { width: Math.max(min, wanted), lock: false };
}

/** The width an unlocked column takes: just back from the room's edge. */
export function unlockedWidth(room: number, min: number): number {
  return Math.max(min, room - UNLOCK_STEP);
}
