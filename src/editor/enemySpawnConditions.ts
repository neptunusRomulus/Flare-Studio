/** Map [enemy] placement conditions; they are not StatBlock keys. */
export const SPAWN_CONDITION_KEYS = [
  'requires_status', 'requires_not_status', 'requires_level', 'requires_not_level',
  'requires_currency', 'requires_not_currency', 'requires_item', 'requires_not_item',
  'requires_class', 'requires_not_class',
  'invincible_requires_status', 'invincible_requires_not_status', 'spawn_level',
] as const;

export type SpawnConditionKey = typeof SPAWN_CONDITION_KEYS[number];

/** Map [enemy] spawn_level, matching flare-engine/src/Map.cpp. */
export const SPAWN_LEVEL_MODES = [
  { value: 'default', label: "Enemy's level" },
  { value: 'fixed', label: 'Fixed level' },
  { value: 'source_level', label: 'Source level ×' },
  { value: 'source_stat', label: 'Source stat ×' },
  { value: 'hero_level', label: 'Hero level ×' },
  { value: 'hero_stat', label: 'Hero stat ×' },
] as const;

export type SpawnLevelMode = typeof SPAWN_LEVEL_MODES[number]['value'];

export type SpawnLevelParts = { mode: SpawnLevelMode; amount: string; stat: string };

export function parseSpawnLevel(value: string | null | undefined): SpawnLevelParts {
  const [rawMode = '', rawAmount = '', rawStat = ''] = String(value || '').split(',');
  const mode = SPAWN_LEVEL_MODES.find((entry) => entry.value === rawMode)?.value;
  if (!mode || mode === 'default') return { mode: 'default', amount: '', stat: '' };
  return { mode, amount: rawAmount, stat: rawMode === 'source_stat' || rawMode === 'hero_stat' ? rawStat : '' };
}

/** Null clears the key, so the spawned enemy uses its own level. */
export function formatSpawnLevel(mode: SpawnLevelMode, amount: string, stat: string): string | null {
  if (mode === 'default') return null;
  if (mode === 'source_stat' || mode === 'hero_stat') return `${mode},${amount},${stat}`;
  return `${mode},${amount}`;
}
