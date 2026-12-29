import type { ChoiceOption } from '@/components/ui/choice-popover';
import { classOptions, fileOptions, itemOptions, readStoryFlagOptions } from './npcPropertyValues';
import { CLASSES_PATH } from './heroClasses';
import { PRIMARY_STATS_PATH, parsePrimaryStats } from './statsTitles';

export type ProjectReferenceKind = 'statuses' | 'items' | 'sounds' | 'portraits' | 'lootTables' | 'animations' | 'powers' | 'effects' | 'classes' | 'cutscenes' | 'mapLists' | 'images' | 'music' | 'primaryStats';

export type ReferenceApi = {
  listItems?: (projectPath: string) => Promise<{
    success: boolean;
    items: Array<{ id: number | string; name?: string; role?: string; category?: string }>;
  }>;
  readDir?: (dir: string) => Promise<Array<{ name: string; isDirectory: boolean }>>;
  readFile?: (file: string) => Promise<string | null>;
  listProjectAssetRoots?: (projectPath: string, flarePath?: string | null) => Promise<string[]>;
  getFlarePath?: () => string | null;
};

const ROOT = (projectPath: string) => projectPath.replace(/\\/g, '/').replace(/\/+$/, '');

const absolute = (root: string, rel: string) => `${ROOT(root)}/${rel}`;

/** Project and its required mod roots (project first, then dependencies). */
async function assetRoots(api: ReferenceApi, projectPath: string): Promise<string[]> {
  let flarePath: string | null = null;
  try {
    flarePath = api.getFlarePath ? api.getFlarePath() : localStorage.getItem('flarePath');
  } catch {
    flarePath = null;
  }
  if (api.listProjectAssetRoots) {
    try {
      const roots = await api.listProjectAssetRoots(projectPath, flarePath);
      if (Array.isArray(roots) && roots.length > 0) return roots;
    } catch {
      /* fall back to the project alone */
    }
  }
  return [projectPath];
}

async function walkRoots(api: ReferenceApi, roots: string[], dir: string, depth = 0, seen = new Set<string>()): Promise<string[]> {
  if (!api.readDir || depth > 4) return [];
  const out: string[] = [];
  for (const root of roots) {
    const entries = await api.readDir(absolute(root, dir)).catch(() => []);
    for (const entry of entries) {
      const child = `${dir}/${entry.name}`;
      if (entry.isDirectory) out.push(...(await walkRoots(api, [root], child, depth + 1, seen)));
      else if (!seen.has(child.toLowerCase())) {
        seen.add(child.toLowerCase());
        out.push(child);
      }
    }
  }
  return out;
}

async function readFirst(api: ReferenceApi, roots: string[], rel: string): Promise<string | null> {
  if (!api.readFile) return null;
  for (const root of roots) {
    const text = await api.readFile(absolute(root, rel)).catch(() => null);
    if (text != null) return text;
  }
  return null;
}

const textFiles = (paths: string[]) => paths.filter((file) => /\.txt$/i.test(file));
const imageFiles = (paths: string[]) => paths.filter((file) => /\.(png|jpe?g|webp)$/i.test(file));
const soundFiles = (paths: string[]) => paths.filter((file) => /\.(ogg|wav|opus|flac)$/i.test(file));

/** Ids under [power] / [effect] sections, one per line, in project files. */
function sectionIds(text: string, section: 'power' | 'effect'): string[] {
  const ids: string[] = [];
  let current = '';
  for (const line of text.split(/\r?\n/)) {
    const header = /^\s*\[([^\]]+)\]\s*$/.exec(line);
    if (header) {
      current = header[1].trim().toLowerCase();
      continue;
    }
    if (current !== section) continue;
    const id = /^\s*id\s*=\s*(.+?)\s*$/.exec(line);
    if (id) ids.push(id[1]);
  }
  return ids;
}

async function loadPowers(api: ReferenceApi, roots: string[], section: 'power' | 'effect'): Promise<ChoiceOption[]> {
  if (!api.readFile) return [];
  const files = textFiles(await walkRoots(api, roots, 'powers'));
  const ids = new Set<string>();
  for (const file of files) {
    const text = await readFirst(api, roots, file);
    if (!text) continue;
    for (const id of sectionIds(text, section)) ids.add(id);
  }
  return [...ids].sort((a, b) => a.localeCompare(b)).map((id) => ({ value: id, label: id }));
}

async function loadKind(kind: ProjectReferenceKind, projectPath: string, api: ReferenceApi): Promise<ChoiceOption[]> {
  if (kind === 'statuses') return readStoryFlagOptions();
  if (kind === 'items') {
    if (!api.listItems) return [];
    const result = await api.listItems(projectPath).catch(() => null);
    return result?.success ? itemOptions(result.items) : [];
  }
  const roots = await assetRoots(api, projectPath);
  if (kind === 'sounds') return fileOptions(soundFiles(await walkRoots(api, roots, 'soundfx')));
  if (kind === 'portraits') return fileOptions(imageFiles(await walkRoots(api, roots, 'images/portraits')));
  if (kind === 'lootTables') return fileOptions(textFiles(await walkRoots(api, roots, 'loot')));
  if (kind === 'animations') return fileOptions(textFiles(await walkRoots(api, roots, 'animations')));
  if (kind === 'cutscenes') return fileOptions(textFiles(await walkRoots(api, roots, 'cutscenes')));
  if (kind === 'mapLists') return fileOptions(textFiles(await walkRoots(api, roots, 'maps/random/lists')));
  if (kind === 'images') return fileOptions(imageFiles(await walkRoots(api, roots, 'images')));
  if (kind === 'music') return fileOptions(soundFiles(await walkRoots(api, roots, 'music')));
  if (kind === 'classes') {
    const text = (await readFirst(api, roots, CLASSES_PATH)) || '';
    return classOptions(text);
  }
  if (kind === 'primaryStats') {
    const text = (await readFirst(api, roots, PRIMARY_STATS_PATH)) || '';
    return parsePrimaryStats(text).map((stat) => ({ value: stat.id, label: stat.name || stat.id }));
  }
  return loadPowers(api, roots, kind === 'effects' ? 'effect' : 'power');
}

const cache = new Map<string, Promise<ChoiceOption[]>>();

export function clearProjectReferenceCache(): void {
  cache.clear();
}

export function loadProjectList(
  projectPath: string | null | undefined,
  kind: ProjectReferenceKind,
  api: ReferenceApi = (window as unknown as { electronAPI?: ReferenceApi }).electronAPI || {},
  force = false,
): Promise<ChoiceOption[]> {
  if (!projectPath) return Promise.resolve([]);
  const key = `${ROOT(projectPath)}\u0000${kind}`;
  const hit = cache.get(key);
  if (hit && !force) return hit;
  const pending = loadKind(kind, projectPath, api).catch(() => []);
  cache.set(key, pending);
  return pending;
}
