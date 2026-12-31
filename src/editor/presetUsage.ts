import { importMapText } from '@/adapters/flare/flareAdapter.cjs';
import { loadProjectTextMap } from '@/editor/projectFiles';
import {
  npcInstancesFromMapProject,
  npcInstancesFromMapText,
  type NpcInstance,
} from '@/editor/npcInstances';
import {
  presetIdentityKey,
  presetIdentityOfObject,
  presetIdentityOfRecord,
  presetMatchesMapRecord,
  presetMatchesObject,
} from '@/editor/presetDeletion';
import { enemyPresetIdentityOfValues } from '@/editor/actorPresetIdentity';

export type PresetKind = 'npc' | 'enemy' | 'event';

export type PresetLiveMap = { name: string; objects: Array<Record<string, unknown>> };

export type PresetPlacement = {
  mapFile: string;
  mapTitle: string;
  x: number;
  y: number;
};

type ElectronFsApi = {
  listMaps?: (projectPath: string) => Promise<string[]>;
  readFile?: (path: string) => Promise<string | null>;
  readMapFile?: (projectPath: string, filename: string) => Promise<string | null>;
};

function normalizePath(value: unknown): string {
  return String(value ?? '').trim().replace(/\\/g, '/').toLowerCase();
}

function placementXY(record: Record<string, unknown>): { x: number; y: number } {
  if (typeof record.x === 'number' && Number.isFinite(record.x)) {
    return { x: Math.trunc(record.x), y: typeof record.y === 'number' && Number.isFinite(record.y) ? Math.trunc(record.y) : 0 };
  }
  const location = String(record.location ?? '0,0,1,1').split(',').map((part) => Number(part.trim()));
  return {
    x: Number.isFinite(location[0]) ? Math.trunc(location[0]) : 0,
    y: Number.isFinite(location[1]) ? Math.trunc(location[1]) : 0,
  };
}

function mapTitleOf(text: string, file: string): string {
  try {
    const parsed = JSON.parse(text) as { name?: unknown; title?: unknown };
    return String(parsed.name ?? parsed.title ?? file.replace(/\.(json|txt)$/i, ''));
  } catch {
    return file.replace(/\.(json|txt)$/i, '');
  }
}

/**
 * Every placement of one preset across the project.
 * Used before a preset save so the UI can say how many instances will change.
 */
export async function findPresetPlacements(
  projectPath: string | null | undefined,
  kind: PresetKind,
  identity: string,
  liveMaps: PresetLiveMap[] = [],
): Promise<PresetPlacement[]> {
  if (!projectPath || !identity) return [];
  const api = typeof window !== 'undefined' ? (window.electronAPI as ElectronFsApi | undefined) : undefined;
  if (!api?.listMaps || !api.readFile) return [];

  let files: string[] = [];
  try {
    files = await api.listMaps(projectPath);
  } catch {
    return [];
  }

  const wanted = presetIdentityKey(kind, identity);
  if (!wanted) return [];
  const placements: PresetPlacement[] = [];
  const liveNames = new Set(liveMaps.map((map) => normalizePath(map.name.replace(/\.(json|txt)$/i, ''))));

  for (const file of files || []) {
    if (!/\.(json|txt)$/i.test(file)) continue;
    if (liveNames.has(normalizePath(file.replace(/\.(json|txt)$/i, '')))) continue;
    try {
      const text = /\.txt$/i.test(file)
        ? await api.readMapFile?.(projectPath, file) ?? await api.readFile(`${projectPath}/${file}`)
        : await api.readFile(`${projectPath}/${file}`);
      if (!text) continue;

      if (kind === 'npc') {
        const instances: NpcInstance[] = /\.json$/i.test(file)
          ? npcInstancesFromMapProject(text, file)
          : npcInstancesFromMapText(text, file);
        for (const instance of instances) {
          if (presetIdentityKey('npc', instance.file) !== wanted) continue;
          placements.push({ mapFile: file, mapTitle: instance.mapTitle, x: instance.x, y: instance.y });
        }
        continue;
      }

      const isJson = /\.json$/i.test(file);
      const jsonParsed = isJson
        ? JSON.parse(text) as { name?: string; objects?: Array<Record<string, unknown>> }
        : null;
      const textParsed = isJson
        ? null
        : importMapText(text) as { title?: string; events?: Array<Record<string, unknown>>; enemies?: Array<Record<string, unknown>> };
      const title = mapTitleOf(text, file);

      if (kind === 'enemy') {
        const records = jsonParsed
          ? (jsonParsed.objects ?? []).filter((object) => object.type === 'enemy')
          : textParsed?.enemies ?? [];
        for (const record of records) {
          if (!presetMatchesMapRecord(kind, record, wanted)) continue;
          placements.push({ mapFile: file, mapTitle: title, ...placementXY(record) });
        }
        continue;
      }

      const records = jsonParsed
        ? (jsonParsed.objects ?? []).filter((object) => object.type === 'event')
        : textParsed?.events ?? [];
      for (const record of records) {
        if (!presetMatchesMapRecord(kind, record, wanted)) continue;
        placements.push({ mapFile: file, mapTitle: title, ...placementXY(record) });
      }
    } catch {
      // A map that cannot be read contributes no placements.
    }
  }

  for (const map of liveMaps) {
    for (const record of map.objects) {
      if (!presetMatchesObject(kind, record, wanted)) continue;
      placements.push({ mapFile: `live:${map.name}`, mapTitle: map.name, ...placementXY(record) });
    }
  }

  return placements;
}

/** Other project files that name this preset (outside map placement lines). */
export async function findPresetReferences(
  projectPath: string | null | undefined,
  kind: PresetKind,
  identity: string,
): Promise<Array<{ file: string; line: string }>> {
  if (!projectPath || !identity) return [];
  const files = await loadProjectTextMap(projectPath);
  const wanted = normalizePath(identity);
  const wantedStem = wanted.split('/').pop()?.replace(/\.txt$/i, '') || wanted;
  const key = kind === 'npc' ? 'filename' : kind === 'enemy' ? 'category' : 'script';
  const out: Array<{ file: string; line: string }> = [];
  for (const [file, text] of Object.entries(files)) {
    if (file.startsWith('maps/')) continue;
    if (kind !== 'event' && normalizePath(file) === wanted) continue;
    for (const line of String(text || '').split(/\r?\n/)) {
      const match = new RegExp(`^\\s*${key}\\s*=\\s*(.+?)\\s*$`, 'i').exec(line);
      if (!match) continue;
      const value = normalizePath(match[1]);
      if (value === wanted || normalizePath(value.replace(/\.txt$/i, '')) === wantedStem) {
        out.push({ file, line: line.trim() });
      }
    }
  }
  return out;
}

/** Human sentence for the preset-save confirmation. */
export function presetImpactMessage(placements: PresetPlacement[]): string {
  if (placements.length === 0) return '';
  const titles = Array.from(new Set(placements.map((placement) => placement.mapTitle).filter(Boolean)));
  const maps = titles.length || new Set(placements.map((placement) => placement.mapFile)).size;
  const named = titles.slice(0, 4).join(', ') + (titles.length > 4 ? ', …' : '');
  return `This preset has ${placements.length} placement${placements.length === 1 ? '' : 's'} across ${maps} map${maps === 1 ? '' : 's'}${named ? ` (${named})` : ''}. Saving will update every one of them.`;
}

/** One placement of one preset, uniform across NPC / enemy / event. */
export type PresetInstance = {
  kind: PresetKind;
  /** Canonical preset identity this placement points at (`npcFileForActor`, enemy preset identity, or normalized script path). */
  file: string;
  /** Map file the placement lives in; `__current_map__` for the live editor map. */
  mapFile: string;
  /** Display title of that map. */
  mapTitle: string;
  x: number;
  y: number;
  /** Editor object id when the instance is a live object on the current map. */
  objectId?: number;
  /** Name the placement carries on the map, when the map stores one. */
  name?: string;
  /** Short descriptor that explains the placement: event activation, enemy level. */
  detail?: string;
};

function textOf(value: unknown): string {
  if (Array.isArray(value)) return textOf(value[0]);
  return value == null ? '' : String(value);
}

const EVENT_ACTIVATION_LABELS: Record<string, string> = {
  on_interact: 'Interact',
  on_trigger: 'Trigger',
  on_leave: 'Leave',
  on_load: 'Load',
  on_mapexit: 'MapExit',
  on_clear: 'MapClear',
  static: 'Loop',
};

function eventActivationLabel(value: unknown): string {
  return EVENT_ACTIVATION_LABELS[textOf(value).trim().toLowerCase()] ?? '';
}

function instanceFieldsOfObject(
  kind: PresetKind,
  obj: Record<string, unknown>,
): { name?: string; detail?: string } {
  const properties = (obj.properties && typeof obj.properties === 'object'
    ? obj.properties
    : {}) as Record<string, unknown>;
  const name = textOf(obj.name).trim();
  let detail = '';
  if (kind === 'event') {
    detail = eventActivationLabel(obj.activate ?? properties.activate);
  } else if (kind === 'enemy') {
    const level = textOf(obj.level ?? properties.level).trim();
    if (level) detail = `Lv ${level}`;
  }
  return { name: name || undefined, detail: detail || undefined };
}

function instanceFieldsOfRecord(
  kind: PresetKind,
  record: Record<string, unknown>,
): { name?: string; detail?: string } {
  const name = textOf(record.name).trim();
  let detail = '';
  if (kind === 'event') {
    detail = eventActivationLabel(record.activate);
  } else if (kind === 'enemy') {
    const level = textOf(record.level).trim();
    if (level) detail = `Lv ${level}`;
  }
  return { name: name || undefined, detail: detail || undefined };
}

/** Full placement summary for tooltips: name, map, detail, instance number and coordinates. */
export function presetInstanceDescription(instance: PresetInstance): string {
  return [
    instance.name,
    instance.mapTitle,
    instance.detail,
    instance.objectId != null ? `Instance ${instance.objectId}` : '',
    `${instance.x}, ${instance.y}`,
  ]
    .filter(Boolean)
    .join(' · ');
}

function enemyIdentityOfObject(obj: Record<string, unknown>): string {
  const properties = (obj.properties && typeof obj.properties === 'object'
    ? obj.properties
    : {}) as Record<string, unknown>;
  return enemyPresetIdentityOfValues({
    enemyFilename: properties.enemyFilename,
    sourcePath: properties.sourcePath,
    category: properties.category ?? obj.category,
    name: obj.name || obj.id,
  });
}

function enemyIdentityOfRecord(record: Record<string, unknown>): string {
  return enemyPresetIdentityOfValues({
    enemyFilename: record.enemyFilename,
    sourcePath: record.sourcePath,
    category: record.category,
    name: record.name,
  });
}

/** Canonical preset identity of a Studio-style map object (JSON map / live map). */
export function presetInstanceIdentityOfObject(kind: PresetKind, obj: Record<string, unknown>): string {
  if (kind === 'enemy') return enemyIdentityOfObject(obj);
  return presetIdentityOfObject(kind, obj);
}

/** Canonical preset identity of a parsed Flare text-map section. */
export function presetInstanceIdentityOfRecord(kind: PresetKind, record: Record<string, unknown>): string {
  if (kind === 'enemy') return enemyIdentityOfRecord(record);
  return presetIdentityOfRecord(kind, record);
}

export const LIVE_MAP_FILE = '__current_map__';

/** Every placement of any preset on the live (current) map. */
export function collectLivePresetInstances(
  currentMapName: string | null | undefined,
  currentObjects: Array<Record<string, unknown>> = [],
): PresetInstance[] {
  const title = String(currentMapName ?? '').trim() || 'Current map';
  const out: PresetInstance[] = [];
  for (const obj of currentObjects) {
    const kind = textOf(obj.type) as PresetKind;
    if (kind !== 'npc' && kind !== 'enemy' && kind !== 'event') continue;
    const xy = placementXY(obj);
    if (xy.x < 0 || xy.y < 0) continue;
    const file = presetInstanceIdentityOfObject(kind, obj);
    if (!file) continue;
    out.push({
      kind,
      file,
      mapFile: LIVE_MAP_FILE,
      mapTitle: title,
      x: xy.x,
      y: xy.y,
      objectId: typeof obj.id === 'number' ? obj.id : undefined,
      ...instanceFieldsOfObject(kind, obj),
    });
  }
  return out;
}

/** Every placement in one JSON map file (`objects` list of Studio-style objects). */
export function presetInstancesFromMapProject(text: string, file: string): PresetInstance[] {
  const parsed = JSON.parse(text) as {
    name?: unknown;
    title?: unknown;
    objects?: Array<Record<string, unknown>>;
  };
  const title = String(parsed.name ?? parsed.title ?? file.replace(/\.(json|txt)$/i, ''));
  const out: PresetInstance[] = [];
  for (const [index, obj] of (parsed.objects ?? []).entries()) {
    const kind = textOf(obj.type) as PresetKind;
    if (kind !== 'npc' && kind !== 'enemy' && kind !== 'event') continue;
    const identity = presetInstanceIdentityOfObject(kind, obj);
    if (!identity) continue;
    const xy = placementXY(obj);
    const objectId = typeof obj.id === 'number' && Number.isFinite(obj.id) ? Math.trunc(obj.id) : index + 1;
    out.push({
      kind,
      file: identity,
      mapFile: file,
      mapTitle: title,
      x: xy.x,
      y: xy.y,
      objectId,
      ...instanceFieldsOfObject(kind, obj),
    });
  }
  return out;
}

/** Every placement in one Flare text map (`[npc]` / `[enemy]` / `[event]` sections). */
export function presetInstancesFromMapText(text: string, file: string): PresetInstance[] {
  const parsed = importMapText(text) as {
    title?: string;
    npcs?: Array<Record<string, unknown>>;
    enemies?: Array<Record<string, unknown>>;
    events?: Array<Record<string, unknown>>;
  };
  const title = String(parsed.title ?? file.replace(/\.(json|txt)$/i, ''));
  const out: PresetInstance[] = [];
  // Editor instance ids are assigned in the same order the map loader places
  // sections (events, enemies, npcs) starting from 1.
  let nextId = 1;
  const collect = (kind: PresetKind, records: Array<Record<string, unknown>> | undefined) => {
    for (const record of records ?? []) {
      const objectId = nextId++;
      const identity = presetInstanceIdentityOfRecord(kind, record);
      if (!identity) continue;
      const xy = placementXY(record);
      out.push({
        kind,
        file: identity,
        mapFile: file,
        mapTitle: title,
        x: xy.x,
        y: xy.y,
        objectId,
        ...instanceFieldsOfRecord(kind, record),
      });
    }
  };
  collect('event', parsed.events);
  collect('enemy', parsed.enemies);
  collect('npc', parsed.npcs);
  return out;
}
