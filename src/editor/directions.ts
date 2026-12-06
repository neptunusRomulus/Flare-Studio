/**
 * Flare's direction numbering.
 *
 * The engine maps names as SW=0, W=1, NW=2, N=3, NE=4, E=5, SE=6, S=7
 * (`Parse::toDirection` in flare-engine/src/UtilsParsing.cpp) and reads numeric
 * map/animation directions unchanged. Studio must use the same numbers in the
 * instance inspector and when picking a map pawn's facing.
 */
export const FLARE_DIRECTIONS = ['SW', 'W', 'NW', 'N', 'NE', 'E', 'SE', 'S'] as const;

export type FlareDirection = (typeof FLARE_DIRECTIONS)[number];

const DIRECTION_BY_NAME: Record<FlareDirection, number> = {
  SW: 0,
  W: 1,
  NW: 2,
  N: 3,
  NE: 4,
  E: 5,
  SE: 6,
  S: 7,
};

/** Parse a Flare direction (numeric id or compass name) into 0..7, or null when unset/invalid. */
export function directionNumber(value: unknown): number | null {
  if (value == null) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  if (/^[0-7]$/.test(raw)) return Number(raw);
  return DIRECTION_BY_NAME[raw.toUpperCase() as FlareDirection] ?? null;
}
