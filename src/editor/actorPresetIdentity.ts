import type { MapObject } from '@/types';

function normalize(value: unknown): string {
  return String(value ?? '').trim().replace(/\\/g, '/').replace(/^\.?\//, '').toLowerCase();
}

/** Stable identity of the preset an enemy placement points at. */
export function enemyPresetIdentity(object: MapObject): string {
  const props = (object.properties || {}) as Record<string, unknown>;
  const explicit = normalize(props.enemyFilename || props.sourcePath);
  if (explicit) return explicit;
  const category = normalize(props.category || object.category);
  if (category) return normalize(category.startsWith('enemies/') ? category : `enemies/${category}.txt`);
  return normalize(`enemies/${object.name || object.id}.txt`);
}

export function actorPresetIdentity(object: MapObject): string {
  if (object.type === 'enemy') return enemyPresetIdentity(object);
  const props = (object.properties || {}) as Record<string, unknown>;
  return normalize(props.npcFilename || props.filename || object.name);
}
