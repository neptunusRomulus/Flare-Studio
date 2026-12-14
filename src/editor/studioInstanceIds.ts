/**
 * Stable Studio instance IDs live in a comment line at the top of Flare map
 * text files. Flare ignores `#` lines, so the map stays engine-compatible
 * while Studio can recognise the same placement across reloads.
 */

export const STUDIO_INSTANCE_META_PREFIX = '# studio-instances:';

export interface StudioInstanceMetaEntry {
  id: string;
  type: string;
  preset: string;
  /** Stable identity of the shared preset (same across its placements). */
  presetId: string;
  name: string;
  /** Studio-only fighter link shared by every instance of the NPC preset. */
  fighterId?: string;
  canJoinParty?: boolean;
  enemyPresetId?: string;
}

interface StudioInstanceMeta {
  version: 1;
  entries: StudioInstanceMetaEntry[];
}

export function newStudioInstanceId(): string {
  const cryptoObj = globalThis.crypto as Crypto | undefined;
  if (cryptoObj?.randomUUID) return cryptoObj.randomUUID();
  return `inst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

export function readStudioInstanceMeta(text: string): StudioInstanceMetaEntry[] {
  const line = String(text || '')
    .split(/\r?\n/)
    .find((entry) => entry.trimStart().startsWith(STUDIO_INSTANCE_META_PREFIX));
  if (!line) return [];
  const payload = line.trimStart().slice(STUDIO_INSTANCE_META_PREFIX.length).trim();
  try {
    const parsed = JSON.parse(payload) as Partial<StudioInstanceMeta>;
    return Array.isArray(parsed.entries)
      ? parsed.entries.filter((entry): entry is StudioInstanceMetaEntry =>
          !!entry && typeof entry.id === 'string' && typeof entry.type === 'string')
      : [];
  } catch {
    return [];
  }
}

export function writeStudioInstanceMeta(
  text: string,
  entries: StudioInstanceMetaEntry[],
): string {
  const body = String(text || '')
    .split(/\r?\n/)
    .filter((line) => !line.trimStart().startsWith(STUDIO_INSTANCE_META_PREFIX))
    .join('\n');
  const payload = JSON.stringify({ version: 1, entries } satisfies StudioInstanceMeta);
  return `${STUDIO_INSTANCE_META_PREFIX}${payload}\n${body}`;
}

/**
 * Match saved IDs to current objects by type + preset + name, in order.
 * Coordinates are deliberately not part of the key so moving an instance
 * keeps its ID.
 */
export function assignStudioInstanceIds(
  objects: Array<{ type?: string; name?: string; studioId?: string; presetId?: string }>,
  entries: StudioInstanceMetaEntry[],
  presetOf: (object: { type?: string; name?: string }) => string,
): void {
  const remaining = entries.slice();
  const presetIds = new Map<string, string>();
  for (const entry of entries) {
    if (entry.presetId && !presetIds.has(entry.preset)) presetIds.set(entry.preset, entry.presetId);
  }
  for (const object of objects) {
    if (object.studioId) continue;
    const type = String(object.type || '');
    if (type !== 'npc' && type !== 'enemy' && type !== 'event') continue;
    const preset = presetOf(object);
    const name = String(object.name || '');
    const index = remaining.findIndex((entry) =>
      entry.type === type && entry.preset === preset && entry.name === name);
    if (index >= 0) {
      object.studioId = remaining[index].id;
      object.presetId ||= remaining[index].presetId || presetIds.get(preset) || newStudioInstanceId();
      presetIds.set(preset, object.presetId);
      remaining.splice(index, 1);
      continue;
    }
    object.studioId = newStudioInstanceId();
    object.presetId ||= presetIds.get(preset) || newStudioInstanceId();
    presetIds.set(preset, object.presetId);
  }
}

export function studioInstanceEntries(
  objects: Array<{ type?: string; name?: string; studioId?: string; presetId?: string }>,
  presetOf: (object: { type?: string; name?: string }) => string,
): StudioInstanceMetaEntry[] {
  const presetIds = new Map<string, string>();
  return objects
    .filter((object) => object.type === 'npc' || object.type === 'enemy' || object.type === 'event')
    .map((object) => {
      const preset = presetOf(object);
      let presetId = object.presetId || presetIds.get(preset);
      if (!presetId) {
        presetId = newStudioInstanceId();
        presetIds.set(preset, presetId);
      }
      object.presetId = presetId;
      object.studioId ||= newStudioInstanceId();
      return {
        id: object.studioId,
        type: String(object.type || ''),
        preset,
        presetId,
        name: String(object.name || ''),
      };
    });
}
