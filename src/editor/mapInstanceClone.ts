import type { MapObject } from '@/types';
import { keysFor } from '@/adapters/flare/flareAdapter.cjs';
import { npcFileForActor } from '@/editor/npcInstances';
import { EVENT_INSTANCE_KEYS, EVENT_INSTANCE_KEY_SET } from '@/editor/eventScripts';

function text(value: unknown): string {
  if (value == null) return '';
  if (Array.isArray(value)) return value.map(text).filter(Boolean).join(',');
  return String(value);
}

/**
 * Build the engine map-file record for a placed instance. Only keys Flare reads
 * on the map are emitted; preset/definition fields stay in the preset file.
 */
export function mapInstanceRecord(
  object: MapObject,
  x: number,
  y: number,
): Record<string, string> {
  const props = { ...(object.properties || {}) } as Record<string, unknown>;
  const location = `${x},${y},${Math.max(1, object.width || 1)},${Math.max(1, object.height || 1)}`;
  const record: Record<string, string> = { location };

  if (object.type === 'event') {
    for (const key of EVENT_INSTANCE_KEYS) {
      if (key === 'location' || key === 'script') continue;
      const value = text(props[key]);
      if (value) record[key] = value;
    }
    const script = text(props.script || object.properties?.script);
    if (script) record.script = script;
    if (!script) {
      // Legacy inline-action events have no script yet; keep their action keys.
      for (const [key, value] of Object.entries(props)) {
        if (EVENT_INSTANCE_KEY_SET.has(key) || key.startsWith('_') || key === 'type') continue;
        const raw = text(value);
        if (raw) record[key] = raw;
      }
    }
    if (!record.activate) record.activate = 'on_trigger';
    if (!record.hotspot) record.hotspot = 'location';
    return record;
  }

  if (object.type === 'npc') {
    record.filename = npcFileForActor(object);
    const mapDirection = text(props.direction) || text(props.map_direction) || text(props.spawn_direction);
    delete props.map_direction;
    delete props.spawn_direction;
    if (mapDirection) props.direction = mapDirection;
    else delete props.direction;
    const waypoints = text(props.waypoints);
    if (waypoints) props.waypoints = waypoints.split(/\r?\n/).map((p) => p.trim()).filter(Boolean).join(',');
    for (const key of keysFor('maps', 'npc') || []) {
      if (key === 'location' || key === 'filename' || key === 'type') continue;
      const value = text(props[key]);
      if (value) record[key] = value;
    }
    return record;
  }

  if (object.type === 'enemy') {
    const mapLevel = text(props.map_level);
    delete props.map_level;
    const level = mapLevel || text(props.level) || (object.level != null ? String(object.level) : '');
    if (level) record.level = level;
    const category = text(props.category) || text(object.category);
    if (category) record.category = category;
    record.number = text(props.number) || (object.number != null ? String(object.number) : '1');
    const wander = object.wander_radius ?? props.wander_radius;
    if (wander != null && text(wander)) record.wander_radius = text(wander);
    for (const key of keysFor('maps', 'enemy') || []) {
      if (key === 'location' || key === 'level' || key === 'category' || key === 'number' || key === 'wander_radius' || key === 'type') continue;
      const value = text(props[key]);
      if (value) record[key] = value;
    }
    return record;
  }

  return record;
}

/** Append one instance section to an existing Flare map text, preserving the rest. */
export function appendMapInstanceToText(
  mapText: string,
  object: MapObject,
  x: number,
  y: number,
): string {
  const section = object.type === 'event' ? 'event' : object.type === 'enemy' ? 'enemy' : 'npc';
  const record = mapInstanceRecord(object, x, y);
  const order = Array.from(keysFor('maps', section) || []);
  const lines = [`[${section}]`];
  const seen = new Set<string>();
  for (const key of order) {
    if (key === 'type') continue;
    const value = record[key];
    if (value == null || value === '') continue;
    lines.push(`${key}=${value}`);
    seen.add(key);
  }
  for (const [key, value] of Object.entries(record)) {
    if (seen.has(key) || !value) continue;
    lines.push(`${key}=${value}`);
  }
  const base = String(mapText || '').replace(/\s+$/, '');
  return `${base}${base ? '\n\n' : ''}${lines.join('\n')}\n`;
}
