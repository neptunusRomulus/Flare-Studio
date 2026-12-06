import { importMapText } from '@/adapters/flare/flareAdapter.cjs';
import { normalizeEventScriptPath } from '@/editor/eventScripts';
import { loadProjectTextMap } from '@/editor/projectFiles';
import {
  npcInstancesFromMapProject,
  npcInstancesFromMapText,
  type NpcInstance,
} from '@/editor/npcInstances';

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

  const wanted = normalizePath(identity);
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
          if (normalizePath(instance.file) !== wanted) continue;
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
          const category = normalizePath((record.category as string | undefined) ?? (record.properties as Record<string, unknown> | undefined)?.category);
          if (!category || category !== wanted) continue;
          placements.push({ mapFile: file, mapTitle: title, ...placementXY(record) });
        }
        continue;
      }

      const records = jsonParsed
        ? (jsonParsed.objects ?? []).filter((object) => object.type === 'event')
        : textParsed?.events ?? [];
      for (const record of records) {
        const script = normalizeEventScriptPath(String(record.script ?? (record.properties as Record<string, unknown> | undefined)?.script ?? ''));
        if (!script || normalizePath(script) !== wanted) continue;
        placements.push({ mapFile: file, mapTitle: title, ...placementXY(record) });
      }
    } catch {
      // A map that cannot be read contributes no placements.
    }
  }

  for (const map of liveMaps) {
    for (const record of map.objects) {
      if (kind === 'npc') {
        if (record.type !== 'npc') continue;
        const props = (record.properties || {}) as Record<string, unknown>;
        const file = props.npcFilename ?? props.filename;
        if (normalizePath(file) !== wanted) continue;
      } else if (kind === 'enemy') {
        if (record.type !== 'enemy') continue;
        const props = (record.properties || {}) as Record<string, unknown>;
        if (normalizePath(props.category ?? record.category) !== wanted) continue;
      } else {
        if (record.type !== 'event') continue;
        const props = (record.properties || {}) as Record<string, unknown>;
        if (normalizePath(normalizeEventScriptPath(String(props.script ?? record.script ?? ''))) !== wanted) continue;
      }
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
