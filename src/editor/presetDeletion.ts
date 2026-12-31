/**
 * Remove every instance of one NPC/enemy/event preset from maps: both the
 * editor's live objects and the on-disk Flare map files. Deletion itself is
 * driven by `usePresetDeletion`; the helpers here are pure so they can be
 * unit-tested and reused by the matching logic in `presetUsage`.
 */
import type { MapObject } from '@/types';
import { normalizeEventScriptPath } from '@/editor/eventScripts';
import { normalizeNpcFile, npcFileForActor } from '@/editor/npcInstances';
import {
  STUDIO_INSTANCE_META_PREFIX,
  readStudioInstanceMeta,
  writeStudioInstanceMeta,
} from '@/editor/studioInstanceIds';
import type { PresetKind } from '@/editor/presetUsage';

type LooseObject = Record<string, unknown>;

function text(value: unknown): string {
  if (Array.isArray(value)) return text(value[0]);
  return value == null ? '' : String(value);
}

/** Canonical `enemies/...txt` identity for a category or file reference. */
export function enemyPresetKey(value: unknown): string {
  const raw = text(value).trim().replace(/\\/g, '/').replace(/^\.\//, '').toLowerCase();
  if (!raw) return '';
  const relative = raw.startsWith('content/') ? raw.slice('content/'.length) : raw;
  const withFolder = relative.includes('/') ? relative : `enemies/${relative}`;
  return withFolder.endsWith('.txt') ? withFolder : `${withFolder}.txt`;
}

/** One comparison key per preset kind (always project-relative). */
export function presetIdentityKey(kind: PresetKind, value: unknown): string {
  if (kind === 'npc') return normalizeNpcFile(value);
  if (kind === 'enemy') return enemyPresetKey(value);
  return normalizeEventScriptPath(value);
}

/** Does a Studio map object (current map / JSON map) place this preset? */
export function presetMatchesObject(
  kind: PresetKind,
  object: LooseObject,
  identity: unknown,
): boolean {
  const wanted = presetIdentityKey(kind, identity);
  if (!wanted) return false;
  if (text(object.type) !== kind) return false;
  const properties = (object.properties && typeof object.properties === 'object'
    ? object.properties
    : {}) as LooseObject;

  if (kind === 'npc') {
    const file = npcFileForActor({
      name: text(object.name),
      properties: properties as MapObject['properties'],
    });
    return presetIdentityKey('npc', file) === wanted;
  }
  if (kind === 'enemy') {
    const value = properties.enemyFilename
      ?? properties.sourcePath
      ?? properties.category
      ?? object.category
      ?? object.name;
    return presetIdentityKey('enemy', value) === wanted;
  }
  return presetIdentityKey('event', properties.script ?? object.script) === wanted;
}

/** Does a parsed Flare text-map section (`[npc]`, `[enemy]`, `[event]`) place it? */
export function presetMatchesMapRecord(
  kind: PresetKind,
  record: LooseObject,
  identity: unknown,
): boolean {
  const wanted = presetIdentityKey(kind, identity);
  if (!wanted) return false;
  const properties = (record.properties && typeof record.properties === 'object'
    ? record.properties
    : {}) as LooseObject;
  if (kind === 'npc') {
    return presetIdentityKey(
      'npc',
      properties.filename ?? properties.npcFilename ?? record.filename ?? record.npcFilename,
    ) === wanted;
  }
  if (kind === 'enemy') {
    return presetIdentityKey(
      'enemy',
      properties.category
        ?? properties.enemyFilename
        ?? properties.sourcePath
        ?? record.category
        ?? record.enemyFilename
        ?? record.sourcePath
        ?? record.name,
    ) === wanted;
  }
  return presetIdentityKey('event', properties.script ?? record.script) === wanted;
}

/** Canonical identity of the preset a Studio map object places (empty if not this kind). */
export function presetIdentityOfObject(kind: PresetKind, object: LooseObject): string {
  if (text(object.type) !== kind) return '';
  const properties = (object.properties && typeof object.properties === 'object'
    ? object.properties
    : {}) as LooseObject;
  if (kind === 'npc') {
    return presetIdentityKey('npc', npcFileForActor({
      name: text(object.name),
      properties: properties as MapObject['properties'],
    }));
  }
  if (kind === 'enemy') {
    return presetIdentityKey(
      'enemy',
      properties.enemyFilename ?? properties.sourcePath ?? properties.category ?? object.category ?? object.name,
    );
  }
  return presetIdentityKey('event', properties.script ?? object.script);
}

/** Canonical identity of the preset a parsed Flare text-map section places. */
export function presetIdentityOfRecord(kind: PresetKind, record: LooseObject): string {
  const properties = (record.properties && typeof record.properties === 'object'
    ? record.properties
    : {}) as LooseObject;
  if (kind === 'npc') {
    return presetIdentityKey('npc', properties.filename ?? properties.npcFilename ?? record.filename ?? record.npcFilename);
  }
  if (kind === 'enemy') {
    return presetIdentityKey(
      'enemy',
      properties.category ?? properties.enemyFilename ?? properties.sourcePath
        ?? record.category ?? record.enemyFilename ?? record.sourcePath ?? record.name,
    );
  }
  return presetIdentityKey('event', properties.script ?? record.script);
}

const SECTION_HEADER = /^\s*\[([^\]]+)\]\s*$/;

type MapSection = { name: string; lines: string[] };

function splitSections(source: string): { preamble: string[]; sections: MapSection[] } {
  const preamble: string[] = [];
  const sections: MapSection[] = [];
  let current: MapSection | null = null;
  for (const line of source.split('\n')) {
    const match = SECTION_HEADER.exec(line);
    if (match) {
      current = { name: match[1].trim().toLowerCase(), lines: [line] };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    } else {
      preamble.push(line);
    }
  }
  return { preamble, sections };
}

function sectionRecord(lines: string[]): LooseObject {
  const record: LooseObject = {};
  for (const line of lines.slice(1)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const equals = trimmed.indexOf('=');
    if (equals <= 0) continue;
    record[trimmed.slice(0, equals).trim()] = trimmed.slice(equals + 1).trim();
  }
  return record;
}

/**
 * Drop every `[kind]` section that places the preset, plus its studio-instance
 * metadata entry. Everything else in the file is preserved byte for byte.
 */
export function removePresetFromMapText(
  text: string,
  kind: PresetKind,
  identity: unknown,
): { text: string; removed: number } {
  const source = String(text ?? '');
  const wanted = presetIdentityKey(kind, identity);
  if (!wanted) return { text: source, removed: 0 };

  const { preamble, sections } = splitSections(source);
  const kept: MapSection[] = [];
  let removed = 0;
  for (const section of sections) {
    if (section.name === kind && presetMatchesMapRecord(kind, sectionRecord(section.lines), wanted)) {
      removed += 1;
      continue;
    }
    kept.push(section);
  }
  if (!removed) return { text: source, removed: 0 };

  let next = [...preamble, ...kept.flatMap((section) => section.lines)].join('\n');
  if (source.includes(STUDIO_INSTANCE_META_PREFIX)) {
    const entries = readStudioInstanceMeta(source);
    const remaining = entries.filter(
      (entry) => !(entry.type === kind && presetIdentityKey(kind, entry.preset) === wanted),
    );
    if (remaining.length !== entries.length) next = writeStudioInstanceMeta(next, remaining);
  }
  return { text: next, removed };
}

/** Drop every object that places the preset from an editor JSON map. */
export function removePresetFromMapJson(
  text: string,
  kind: PresetKind,
  identity: unknown,
): { text: string; removed: number } {
  const source = String(text ?? '');
  const wanted = presetIdentityKey(kind, identity);
  if (!wanted) return { text: source, removed: 0 };
  let data: LooseObject;
  try {
    data = JSON.parse(source) as LooseObject;
  } catch {
    return { text: source, removed: 0 };
  }
  if (!data || !Array.isArray(data.objects)) return { text: source, removed: 0 };
  const objects = data.objects as LooseObject[];
  const kept = objects.filter((object) => !presetMatchesObject(kind, object, wanted));
  const removed = objects.length - kept.length;
  if (!removed) return { text: source, removed: 0 };
  data.objects = kept;
  const ending = source.endsWith('\n') ? '\n' : '';
  return { text: `${JSON.stringify(data, null, 2)}${ending}`, removed };
}
