import { loadEngineFileWithFallback } from '@/editor/engineFileFallback';
import { getStoredFlarePath } from '@/flare/flarePathStore';

/** One item quality from items/qualities.txt, as the engine renders it. */
export type ItemQuality = {
  id: string;
  name: string;
  /** CSS hex color, taken from the engine's `color=` RGB value. */
  color: string;
  overlayIcon: number | null;
};

/** Defaults match the base fantasycore items/qualities.txt used when a project has no quality file. */
export const DEFAULT_ITEM_QUALITIES: ItemQuality[] = [
  { id: '', name: 'None', color: '#ffffff', overlayIcon: null },
  { id: 'low', name: 'Low', color: '#7f7f7f', overlayIcon: 1024 },
  { id: 'normal', name: 'Normal', color: '#ffffff', overlayIcon: 1025 },
  { id: 'high', name: 'High', color: '#40ff40', overlayIcon: 1026 },
  { id: 'epic', name: 'Epic', color: '#4080ff', overlayIcon: 1027 },
  { id: 'rare', name: 'Rare', color: '#a040ff', overlayIcon: 1028 },
  { id: 'unique', name: 'Unique', color: '#ffc040', overlayIcon: 1029 },
  { id: 'one_time_use', name: 'One time use', color: '#40ffff', overlayIcon: 1030 },
  { id: 'currency', name: 'Currency', color: '#ffe89c', overlayIcon: 1031 },
];

const colorFromEngine = (value: string): string => {
  const parts = value.split(',').map((part) => Number(part.trim()));
  if (parts.length < 3 || parts.slice(0, 3).some((part) => !Number.isFinite(part))) return '#ffffff';
  return `#${parts.slice(0, 3).map((part) => Math.max(0, Math.min(255, Math.round(part))).toString(16).padStart(2, '0')).join('')}`;
};

/** Parse an effective items/qualities.txt (APPEND already merged) and apply [settings] sort_order like ItemManager. */
export function parseItemQualities(text: string): ItemQuality[] {
  const qualities: ItemQuality[] = [];
  let current: ItemQuality | null = null;
  let section = '';
  let sortOrder: string[] = [];

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/^\uFEFF/, '').trim();
    if (!line || line.startsWith('#') || line.toUpperCase() === 'APPEND') continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      section = header[1].trim().toLowerCase();
      current = null;
      if (section === 'quality') {
        current = { id: '', name: '', color: '#ffffff', overlayIcon: null };
        qualities.push(current);
      }
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1).trim();
    if (section === 'settings' && key === 'sort_order') {
      sortOrder = value.split(/[\s,]+/).filter(Boolean);
    } else if (section === 'quality' && current) {
      if (key === 'id') current.id = value;
      else if (key === 'name') current.name = value;
      else if (key === 'color') current.color = colorFromEngine(value);
      else if (key === 'overlay_icon') {
        const n = Number(value);
        current.overlayIcon = Number.isInteger(n) && n >= 0 ? n : null;
      }
    }
  }

  // The engine keeps an empty quality at index 0; sort_order lists the rest, with unlisted ones appended in file order.
  const byId = new Map<string, ItemQuality>();
  for (const quality of qualities) {
    if (!quality.id) continue;
    byId.set(quality.id, { ...quality, id: quality.id, name: quality.name || quality.id });
  }
  const ordered: ItemQuality[] = [];
  const seen = new Set<string>();
  for (const id of sortOrder) {
    const quality = byId.get(id);
    if (quality && !seen.has(id)) {
      ordered.push(quality);
      seen.add(id);
    }
  }
  for (const quality of byId.values()) {
    if (!seen.has(quality.id)) {
      ordered.push(quality);
      seen.add(quality.id);
    }
  }
  return [{ id: '', name: 'None', color: '#ffffff', overlayIcon: null }, ...ordered];
}

/** Load the project's effective item qualities, respecting INCLUDE/APPEND through required mods. */
export async function loadItemQualities(projectPath: string): Promise<ItemQuality[]> {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  if (!api?.readFile) return DEFAULT_ITEM_QUALITIES;
  const flarePath = getStoredFlarePath();
  try {
    // Grant read access to the required mod roots before reading mod quality files.
    if (api.listProjectAssetRoots) await api.listProjectAssetRoots(projectPath, flarePath).catch(() => []);
    const { text } = await loadEngineFileWithFallback({
      projectPath,
      relative: 'items/qualities.txt',
      flarePath,
      fs: { readFile: (path) => api.readFile(path) },
    });
    const parsed = parseItemQualities(text);
    return parsed.length > 1 ? parsed : DEFAULT_ITEM_QUALITIES;
  } catch {
    return DEFAULT_ITEM_QUALITIES;
  }
}
