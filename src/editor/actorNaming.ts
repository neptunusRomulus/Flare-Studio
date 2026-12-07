import type { MapObject } from '@/types';

/** Names Studio used to generate for blank actors (`npc_9_9`, `npc_12`, `enemy_3_4`). */
const GENERATED_ACTOR_NAME = /^(npc|enemy|event)_(\d+)(?:_(\d+))?$/i;

const ACTOR_LABEL = { npc: 'New NPC', enemy: 'New Enemy', event: 'New Event' } as const;

type ActorKind = keyof typeof ACTOR_LABEL;

function actorKind(type: string): ActorKind {
  return type === 'enemy' || type === 'event' ? type : 'npc';
}

/** True for the coordinate/id placeholder names older Studio versions wrote. */
export function isGeneratedActorName(name: string | undefined | null): boolean {
  return GENERATED_ACTOR_NAME.test(String(name ?? '').trim());
}

/**
 * A readable, map-unique default for a blank actor. Two unnamed NPCs on one map
 * become "New NPC" and "New NPC 2" instead of "npc_9_9" / "npc_4_7".
 */
export function defaultActorName(
  type: ActorKind,
  objects: ReadonlyArray<Pick<MapObject, 'name'>>,
): string {
  const base = ACTOR_LABEL[actorKind(type)];
  const used = new Set(
    objects
      .map((object) => String(object.name ?? '').trim().toLowerCase())
      .filter(Boolean),
  );
  if (!used.has(base.toLowerCase())) return base;
  let suffix = 2;
  while (used.has(`${base} ${suffix}`.toLowerCase())) suffix += 1;
  return `${base} ${suffix}`;
}

/**
 * The rail label for an actor. Older maps still carry placeholder names, so
 * render those as "New NPC (9, 9)" / "New NPC #12" without rewriting the file.
 */
export function displayActorName(
  object: Pick<MapObject, 'name' | 'type' | 'x' | 'y' | 'id'>,
): string {
  const name = String(object.name ?? '').trim();
  const kind = actorKind(String(object.type ?? 'npc'));
  const base = ACTOR_LABEL[kind];
  if (!name) return `${base} #${object.id}`;
  const match = GENERATED_ACTOR_NAME.exec(name);
  if (!match) return name;
  const hasCoordinates = match[3] !== undefined;
  const x = Number(object.x);
  const y = Number(object.y);
  if (hasCoordinates && Number.isFinite(x) && Number.isFinite(y) && x >= 0 && y >= 0) {
    return `${base} (${x}, ${y})`;
  }
  return `${base} #${object.id}`;
}
