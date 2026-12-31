import type { MapObject } from '@/types';

function normalize(value: unknown): string {
  return String(value ?? '').trim().replace(/\\/g, '/').replace(/^\.?\//, '').toLowerCase();
}

/** Stable identity of the preset an enemy placement points at, from raw field values. */
export function enemyPresetIdentityOfValues(values: {
  enemyFilename?: unknown;
  sourcePath?: unknown;
  category?: unknown;
  name?: unknown;
}): string {
  const explicit = normalize(values.enemyFilename || values.sourcePath);
  if (explicit) return explicit;
  const category = normalize(values.category);
  if (category) return normalize(category.startsWith('enemies/') ? category : `enemies/${category}.txt`);
  const name = String(values.name ?? '').trim();
  return name ? normalize(`enemies/${name}.txt`) : '';
}

/** Stable identity of the preset an enemy placement points at. */
export function enemyPresetIdentity(object: MapObject): string {
  const props = (object.properties || {}) as Record<string, unknown>;
  return enemyPresetIdentityOfValues({
    enemyFilename: props.enemyFilename,
    sourcePath: props.sourcePath,
    category: props.category ?? object.category,
    name: object.name || object.id,
  });
}

export function actorPresetIdentity(object: MapObject): string {
  if (object.type === 'enemy') return enemyPresetIdentity(object);
  const props = (object.properties || {}) as Record<string, unknown>;
  return normalize(props.npcFilename || props.filename || object.name);
}
