import type { ChoiceOption } from '@/components/ui/choice-popover';
import { CLASSES_PATH, parseClassesFile } from '@/editor/heroClasses';
import { CORE_STATS, HERO_STATS_PATH, parseHeroStats } from '@/editor/statsTitles';
import { STORY_FLAG_LIST_ID, type FlagSuggestion } from '@/editor/powers/storyFlags';

export type NpcValueOptions = {
  statuses: ChoiceOption[];
  items: ChoiceOption[];
  classes: ChoiceOption[];
  sounds: ChoiceOption[];
  npcs: ChoiceOption[];
  effects: ChoiceOption[];
  stats: ChoiceOption[];
};

export const EMPTY_NPC_VALUE_OPTIONS: NpcValueOptions = {
  statuses: [],
  items: [],
  classes: [],
  sounds: [],
  npcs: [],
  effects: [],
  stats: [],
};

const projectFile = (root: string, rel: string) =>
  `${root.replace(/\\/g, '/')}/${rel.replace(/\\/g, '/').replace(/^\//, '')}`;

const stem = (path: string) => path.replace(/\\/g, '/').split('/').pop()?.replace(/\.[^.]+$/, '') || path;

export function statusOptions(flags: Array<Pick<FlagSuggestion, 'value' | 'label'>>): ChoiceOption[] {
  return flags
    .filter((flag) => flag.value)
    .map((flag) => ({ value: flag.value, label: flag.value, hint: flag.label || undefined }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

/** Read the app-wide status list that AppMain already mounted; avoids a second project scan. */
export function readStoryFlagOptions(): ChoiceOption[] {
  if (typeof document === 'undefined') return [];
  const list = document.getElementById(STORY_FLAG_LIST_ID) as HTMLDataListElement | null;
  if (!list) return [];
  return statusOptions(Array.from(list.options).map((option) => ({
    value: option.value,
    label: option.label || option.value,
  })));
}

export function itemOptions(items: Array<{ id: number | string; name?: string; category?: string; role?: string }>): ChoiceOption[] {
  return items
    .filter((item) => String(item.id ?? '') !== '' && item.role !== 'loot_groups')
    .map((item) => ({
      value: String(item.id),
      label: item.name?.trim() || `Item ${item.id}`,
      hint: [String(item.id), item.category].filter(Boolean).join(' · '),
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function itemId(value: string): string {
  return value.split(':')[0]?.trim() || '';
}

/** Replace the item id and keep an existing `:qty` suffix. */
export function withItemId(value: string, id: string): string {
  const qty = value.includes(':') ? value.slice(value.indexOf(':') + 1).trim() : '';
  return qty ? `${id}:${qty}` : id;
}

export function classOptions(text: string): ChoiceOption[] {
  const file = parseClassesFile(text || '');
  return file.classes
    .map((entry) => entry.scalars?.name?.trim() || '')
    .filter(Boolean)
    .sort()
    .map((name) => ({ value: name, label: name }));
}

export function fileOptions(paths: string[]): ChoiceOption[] {
  const seen = new Set<string>();
  const options: ChoiceOption[] = [];
  for (const raw of paths) {
    const path = raw.replace(/\\/g, '/');
    if (!path || seen.has(path)) continue;
    seen.add(path);
    options.push({ value: path, label: stem(path), hint: path });
  }
  return options.sort((a, b) => a.label.localeCompare(b.label) || a.value.localeCompare(b.value));
}

export function effectOptions(text: string): ChoiceOption[] {
  const ids = new Set<string>();
  let inEffect = false;
  for (const raw of (text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const section = line.match(/^\[([^\]]+)\]$/);
    if (section) {
      inEffect = section[1].trim() === 'effect';
      continue;
    }
    if (!inEffect) continue;
    const match = line.match(/^id\s*=\s*(.+)$/i);
    if (match) ids.add(match[1].trim());
  }
  return [...ids].sort().map((id) => ({ value: id, label: id, hint: 'effect' }));
}

export function statOptions(heroStatsText?: string): ChoiceOption[] {
  const values = new Map<string, ChoiceOption>();
  for (const stat of CORE_STATS) values.set(stat.key, { value: stat.key, label: stat.key, hint: 'core' });
  if (heroStatsText) {
    const file = parseHeroStats(heroStatsText);
    for (const id of new Set([...Object.keys(file.base), ...Object.keys(file.perLevel)])) {
      if (!values.has(id)) values.set(id, { value: id, label: id, hint: 'project' });
    }
  }
  return [...values.values()].sort((a, b) => a.label.localeCompare(b.label));
}

const isSound = (name: string) => /\.(ogg|wav|opus|flac)$/i.test(name);

async function listFilesUnder(root: string, rel: string, keep: (name: string) => boolean): Promise<string[]> {
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  if (!root || !api?.readDir) return [];
  const out: string[] = [];
  const walk = async (dir: string) => {
    const entries = (await api.readDir(projectFile(root, dir)).catch(() => [])) || [];
    for (const entry of entries) {
      if (!entry?.name || entry.name === '.' || entry.name === '..') continue;
      const next = `${dir}/${entry.name}`;
      if (entry.isDirectory) await walk(next);
      else if (keep(entry.name)) out.push(next);
    }
  };
  await walk(rel);
  return out.sort();
}

export async function loadNpcValueOptions(
  projectPath: string | null | undefined,
  currentNpcFile?: string,
): Promise<NpcValueOptions> {
  const root = (projectPath || '').replace(/\\/g, '/');
  if (!root) return { ...EMPTY_NPC_VALUE_OPTIONS, statuses: readStoryFlagOptions() };
  const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
  if (!api) return EMPTY_NPC_VALUE_OPTIONS;

  const [items, classesText, sounds, npcFiles, effectsText, heroStatsText] = await Promise.all([
    api.listItems ? api.listItems(root).then((result) => result?.success ? result.items : []).catch(() => []) : Promise.resolve([]),
    api.readFile ? api.readFile(projectFile(root, CLASSES_PATH)).catch(() => '') : Promise.resolve(''),
    listFilesUnder(root, 'soundfx', isSound),
    listFilesUnder(root, 'npcs', (name) => name.toLowerCase().endsWith('.txt')),
    api.readFile ? api.readFile(projectFile(root, 'powers/effects.txt')).catch(() => '') : Promise.resolve(''),
    api.readFile ? api.readFile(projectFile(root, HERO_STATS_PATH)).catch(() => '') : Promise.resolve(''),
  ]);

  const current = (currentNpcFile || '').replace(/\\/g, '/').replace(/^npcs\//, '');
  return {
    statuses: readStoryFlagOptions(),
    items: itemOptions(items || []),
    classes: classOptions(classesText || ''),
    sounds: fileOptions(sounds),
    npcs: fileOptions(npcFiles.filter((path) => path.replace(/^npcs\//, '') !== current)),
    effects: effectOptions(effectsText || ''),
    stats: statOptions(heroStatsText || ''),
  };
}
