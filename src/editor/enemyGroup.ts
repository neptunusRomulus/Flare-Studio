export type EnemyIntRange = {
  min: number;
  max: number;
};

/**
 * Parse Flare map-enemy `level` / `number` values. The engine accepts one int
 * or two ints separated by a comma; a max below the min is clamped to the min.
 */
export function parseEnemyIntRange(value: unknown): EnemyIntRange | null {
  const raw = String(value ?? '').trim();
  if (!raw) return null;
  const parts = raw.split(',').map((part) => part.trim());
  if (parts.length > 2) return null;
  const [minPart, maxPart] = parts;
  if (!/^\d+$/.test(minPart) || (maxPart !== undefined && !/^\d+$/.test(maxPart))) return null;
  const min = Number(minPart);
  if (!Number.isSafeInteger(min)) return null;
  const max = maxPart === undefined ? min : Number(maxPart);
  if (!Number.isSafeInteger(max)) return null;
  return { min, max: Math.max(min, max) };
}

/** Canonical display form for a valid range; null when the value is not one. */
export function formatEnemyIntRange(value: unknown): string | null {
  const range = parseEnemyIntRange(value);
  if (!range) return null;
  return range.min === range.max ? `${range.min}` : `${range.min},${range.max}`;
}

/** Clamp a spawn chance to 0-100; blank and non-numeric input is left alone. */
export function clampEnemyChance(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const parsed = Number(raw);
  if (!Number.isFinite(parsed)) return raw;
  const clamped = Math.min(100, Math.max(0, parsed));
  return String(clamped);
}
