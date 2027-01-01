import type { ChoiceOption } from '@/components/ui/choice-popover';
import { classOptions, fileOptions, itemOptions, readStoryFlagOptions, statOptions } from './npcPropertyValues';
import { CLASSES_PATH } from './heroClasses';
import { CORE_STATS, DAMAGE_TYPES_PATH, HERO_STATS_PATH, PRIMARY_STATS_PATH, RESOURCE_STATS_PATH, parseDamageTypes, parseHeroStats, parsePrimaryStats, parseResourceStats } from './statsTitles';
import { loadEngineFileWithFallback } from './engineFileFallback';
import { parseItemQualities } from './itemQualities';
import { parseClassesFile } from './heroClasses';
import { buildPowerProject } from './powers/powerProject';
import { ITEM_RANDOM_DIR } from './itemRandomizer';

export type ProjectReferenceKind =
  | 'statuses' | 'items' | 'sounds' | 'portraits' | 'lootTables' | 'animations'
  | 'powers' | 'effects' | 'classes' | 'cutscenes' | 'mapLists' | 'images' | 'music' | 'books'
  | 'primaryStats' | 'itemTypes' | 'itemQualities' | 'equipFlags' | 'stats' | 'damageTypes' | 'resourceStats'
  | 'itemRandomizers';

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

function storedFlarePath(api: ReferenceApi): string | null {
  try {
    return api.getFlarePath ? api.getFlarePath() : localStorage.getItem('flarePath');
  } catch {
    return null;
  }
}

/** Project and its required mod roots (project first, then dependencies). */
async function assetRoots(api: ReferenceApi, projectPath: string): Promise<string[]> {
  const flarePath = storedFlarePath(api);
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

/** Effective project/mod/default text for a base game data file (respects APPEND and required mods). */
async function effectiveText(api: ReferenceApi, projectPath: string, relative: string): Promise<string> {
  if (!api.readFile) return '';
  try {
    if (api.listProjectAssetRoots) {
      await api.listProjectAssetRoots(projectPath, storedFlarePath(api)).catch(() => []);
    }
    const source = await loadEngineFileWithFallback({
      projectPath,
      relative,
      flarePath: storedFlarePath(api),
      fs: { readFile: (path) => api.readFile!(path) },
    });
    return source.text || '';
  } catch {
    return (await readFirst(api, [projectPath], relative)) || '';
  }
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

/** `[type]` / `[flag]` definitions with readable names and their engine id as hint. */
function blockDefs(text: string, section: 'type' | 'flag'): ChoiceOption[] {
  const out: ChoiceOption[] = [];
  const seen = new Set<string>();
  let currentSection = '';
  let current: { id: string; name: string } | null = null;
  const flush = () => {
    if (!current || !current.id || seen.has(current.id)) return;
    seen.add(current.id);
    out.push({ value: current.id, label: current.name || current.id, hint: current.id });
  };
  for (const raw of (text || '').split(/\r?\n/)) {
    const line = raw.replace(/^\uFEFF/, '').trim();
    if (!line || line.startsWith('#')) continue;
    const header = /^\[([^\]]+)\]$/.exec(line);
    if (header) {
      flush();
      current = null;
      currentSection = header[1].trim().toLowerCase();
      if (currentSection === section) current = { id: '', name: '' };
      continue;
    }
    if (!current || currentSection !== section) continue;
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1).trim();
    if (key === 'id') current.id = value;
    else if (key === 'name') current.name = value;
  }
  flush();
  return out.sort((a, b) => a.label.localeCompare(b.label));
}

async function loadPowers(api: ReferenceApi, roots: string[], section: 'power' | 'effect'): Promise<ChoiceOption[]> {
  if (!api.readFile) return [];
  const files = textFiles(await walkRoots(api, roots, 'powers'));
  if (section === 'power') {
    const texts: Array<{ path: string; text: string }> = [];
    for (const file of files) {
      const text = await readFirst(api, roots, file);
      if (text) texts.push({ path: file, text });
    }
    // Power names often live in included files, so reuse the project index that resolves them through INCLUDE.
    const seen = new Set<string>();
    const options: ChoiceOption[] = [];
    for (const power of buildPowerProject(texts).powers) {
      if (seen.has(power.id)) continue;
      seen.add(power.id);
      const named = Boolean(power.name) && power.name.toLowerCase() !== power.id.toLowerCase();
      options.push({
        value: power.id,
        label: named ? `${power.name} (${power.id})` : power.name || power.id,
      });
    }
    return options.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true }));
  }
  const ids = new Set<string>();
  for (const file of files) {
    const text = await readFirst(api, roots, file);
    if (!text) continue;
    for (const id of sectionIds(text, section)) ids.add(id);
  }
  return [...ids].sort((a, b) => a.localeCompare(b)).map((id) => ({ value: id, label: id }));
}

function mergeOptions(...groups: ChoiceOption[][]): ChoiceOption[] {
  const map = new Map<string, ChoiceOption>();
  for (const group of groups) for (const option of group) if (option.value && !map.has(option.value)) map.set(option.value, option);
  return [...map.values()];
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
  if (kind === 'itemRandomizers') return fileOptions(textFiles(await walkRoots(api, roots, ITEM_RANDOM_DIR)));
  if (kind === 'animations') return fileOptions(textFiles(await walkRoots(api, roots, 'animations')));
  if (kind === 'cutscenes') return fileOptions(textFiles(await walkRoots(api, roots, 'cutscenes')));
  if (kind === 'mapLists') return fileOptions(textFiles(await walkRoots(api, roots, 'maps/random/lists')));
  if (kind === 'images') return fileOptions(imageFiles(await walkRoots(api, roots, 'images')));
  if (kind === 'music') return fileOptions(soundFiles(await walkRoots(api, roots, 'music')));
  if (kind === 'books') return fileOptions(textFiles(await walkRoots(api, roots, 'books')));
  if (kind === 'classes') return classOptions((await effectiveText(api, projectPath, CLASSES_PATH)) || '');
  if (kind === 'primaryStats') {
    return parsePrimaryStats((await effectiveText(api, projectPath, PRIMARY_STATS_PATH)) || '').map((stat) => ({ value: stat.id, label: stat.name || stat.id }));
  }
  if (kind === 'itemTypes') return blockDefs((await effectiveText(api, projectPath, 'items/types.txt')) || '', 'type');
  if (kind === 'equipFlags') return blockDefs((await effectiveText(api, projectPath, 'engine/equip_flags.txt')) || '', 'flag');
  if (kind === 'itemQualities') {
    return parseItemQualities((await effectiveText(api, projectPath, 'items/qualities.txt')) || '')
      .filter((quality) => quality.id)
      .map((quality) => ({ value: quality.id, label: quality.name || quality.id, hint: quality.id }));
  }
  if (kind === 'stats') {
    const heroText = (await effectiveText(api, projectPath, HERO_STATS_PATH)) || '';
    const hero = parseHeroStats(heroText);
    const resources = parseResourceStats((await effectiveText(api, projectPath, RESOURCE_STATS_PATH)) || '');
    const resourceKeys = resources.flatMap((resource) => [
      resource.stat_base, resource.stat_regen, resource.stat_steal, resource.stat_resist_steal,
      resource.stat_heal, resource.stat_heal_percent,
    ]).filter(Boolean).map((id) => ({ value: id, label: id, hint: 'resource' }));
    const heroOptions = statOptions(heroText).map((option) => {
      const core = CORE_STATS.find((stat) => stat.key === option.value);
      const listed = [...Object.keys(hero.base), ...Object.keys(hero.perLevel)].includes(option.value);
      return { value: option.value, label: core?.name || option.value, hint: core ? core.key : listed ? 'hero stat' : undefined };
    });
    return mergeOptions(heroOptions, resourceKeys).sort((a, b) => a.label.localeCompare(b.label));
  }
  if (kind === 'damageTypes') {
    return parseDamageTypes((await effectiveText(api, projectPath, DAMAGE_TYPES_PATH)) || '')
      .filter((type) => type.id)
      .map((type) => ({ value: type.id, label: type.name || type.id, hint: type.id }));
  }
  if (kind === 'resourceStats') {
    return parseResourceStats((await effectiveText(api, projectPath, RESOURCE_STATS_PATH)) || '')
      .map((resource) => resource.stat_base)
      .filter(Boolean)
      .map((id) => ({ value: id, label: id, hint: 'resource' }));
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
