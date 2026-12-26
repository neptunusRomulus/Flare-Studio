import type { MapObject } from '@/types';
import { enemyCategoryForObject } from '@/editor/enemyReadiness';

/** Map-level keys that make one placement different from another. */
const NPC_INSTANCE_PROPERTY_KEYS = [
  'direction',
  'map_direction',
  'spawn_direction',
  'waypoints',
  'wander_radius',
  'requires_status',
  'requires_not_status',
  'requires_level',
  'requires_not_level',
  'requires_currency',
  'requires_not_currency',
  'requires_item',
  'requires_not_item',
  'requires_class',
  'requires_not_class',
] as const;

const ENEMY_INSTANCE_PROPERTY_KEYS = [
  'direction',
  'waypoints',
  'wander_radius',
  'number',
  'chance',
  'location',
  'map_level',
  'requires_status',
  'requires_not_status',
  'requires_level',
  'requires_not_level',
  'requires_currency',
  'requires_not_currency',
  'requires_item',
  'requires_not_item',
  'requires_class',
  'requires_not_class',
  'invincible_requires_status',
  'invincible_requires_not_status',
  'spawn_level',
] as const;

/**
 * Fields for a *new* placement of a preset. Keep the shared preset reference and
 * definition-side properties, but drop the source placement's overrides so the
 * new instance starts from the preset defaults instead of copying its sibling.
 */
export function presetDefaultsForNewInstance(source: MapObject): Partial<MapObject> {
  const {
    id: _id,
    x: _x,
    y: _y,
    wander_radius: _wanderRadius,
    number: _number,
    ...rest
  } = source;

  const properties: Record<string, string | string[]> = { ...(source.properties ?? {}) };
  const instanceKeys = source.type === 'enemy'
    ? ENEMY_INSTANCE_PROPERTY_KEYS
    : source.type === 'npc'
      ? NPC_INSTANCE_PROPERTY_KEYS
      : [];
  for (const key of instanceKeys) delete properties[key];

  if (source.type === 'enemy') {
    // A single-enemy placement, not a copy of a legacy group.
    return {
      ...rest,
      category: enemyCategoryForObject(source),
      properties,
      number: 1,
      width: 1,
      height: 1,
    };
  }
  return { ...rest, properties };
}
