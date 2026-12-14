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
};

const ROOT = (projectPath: string) => projectPath.replace(/\\/g, '/').replace(/\/+$/, '');

const path = (projectPath: string, rel: string) => `${ROOT(projectPath)}/${rel}`;

async function walk(api: ReferenceApi, projectPath: string, dir: string, depth = 0): Promise<string[]> {
  if (!api.readDir || depth > 4) return [];
  const entries = await api.readDir(path(projectPath, dir)).catch(() => []);
  const out: string[] = [];
  for (const entry of entries) {
    const child = `${dir}/${entry.name}`;
    if (entry.isDirectory) out.push(...(await walk(api, projectPath, child, depth + 1)));
    else out.push(child);
  }
  return out;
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

async function loadPowers(api: ReferenceApi, projectPath: string, section: 'power' | 'effect'): Promise<ChoiceOption[]> {
  if (!api.readFile) return [];
  const files = textFiles(await walk(api, projectPath, 'powers'));
  const ids = new Set<string>();
  for (const file of files) {
    const text = await api.readFile(path(projectPath, file)).catch(() => null);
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
  if (kind === 'sounds') return fileOptions(soundFiles(await walk(api, projectPath, 'soundfx')));
  if (kind === 'portraits') return fileOptions(imageFiles(await walk(api, projectPath, 'images/portraits')));
  if (kind === 'lootTables') return fileOptions(textFiles(await walk(api, projectPath, 'loot')));
  if (kind === 'animations') return fileOptions(textFiles(await walk(api, projectPath, 'animations')));
  if (kind === 'cutscenes') return fileOptions(textFiles(await walk(api, projectPath, 'cutscenes')));
  if (kind === 'mapLists') return fileOptions(textFiles(await walk(api, projectPath, 'maps/random/lists')));
  if (kind === 'images') return fileOptions(imageFiles(await walk(api, projectPath, 'images')));
  if (kind === 'music') return fileOptions(soundFiles(await walk(api, projectPath, 'music')));
  if (kind === 'classes') {
    const text = api.readFile ? await api.readFile(path(projectPath, CLASSES_PATH)).catch(() => '') : '';
    return classOptions(text || '');
  }
  if (kind === 'primaryStats') {
    const text = api.readFile ? await api.readFile(path(projectPath, PRIMARY_STATS_PATH)).catch(() => '') : '';
    return parsePrimaryStats(text || '').map((stat) => ({ value: stat.id, label: stat.name || stat.id }));
  }
  return loadPowers(api, projectPath, kind === 'effects' ? 'effect' : 'power');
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
