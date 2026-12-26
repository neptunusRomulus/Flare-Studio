/**
 * Sidebar target groups: several real layers shown as ONE sidebar row with a target switch (UI-only merge).
 * Map = Ground/Object/Collision, Entities = NPC/Enemy/Event.
 */
import { MAP_TARGETS, MAP_TARGET_LABEL, MAP_TAB_HELP } from '@/components/mapTargets';

export type TargetGroupId = 'map' | 'entities' | 'content' | 'settings' | 'character';
export type TargetGroup = {
  id: TargetGroupId;
  label: string;
  targets: string[];
  labels: Record<string, string>;
  help: string;
  /** false: not map layers; mini icons only select the target (no visibility/opacity). */
  hasVisibility?: boolean;
};

export const MAP_GROUP: TargetGroup = { id: 'map', label: 'Map', targets: MAP_TARGETS, labels: MAP_TARGET_LABEL, help: MAP_TAB_HELP };
export const ENTITY_GROUP: TargetGroup = {
  id: 'entities',
  label: 'Entities',
  targets: ['npc', 'enemy', 'event'],
  labels: { npc: 'NPC', enemy: 'Enemy', event: 'Event' },
  help: 'Tab: switch NPC, Enemy and Event. Shift+Tab: switch main layers.',
};
export const CONTENT_GROUP: TargetGroup = {
  id: 'content',
  label: 'Content',
  targets: ['items', 'skills', 'books', 'status', 'rules'],
  labels: { items: 'Items', skills: 'Skills', books: 'Books', status: 'Statuses', rules: 'Quests' },
  help: 'Tab: switch Items, Skills, Books, Statuses and Quests. Shift+Tab: switch main layers.',
  hasVisibility: false,
};
export const SETTINGS_GROUP: TargetGroup = {
  id: 'settings',
  label: 'Settings',
  targets: ['gameSettings', 'worldSettings'],
  labels: { gameSettings: 'UI Settings', worldSettings: 'World Settings' },
  help: 'Tab: switch UI Settings and World Settings. Shift+Tab: switch main layers.',
  hasVisibility: false,
};
export const CHARACTER_GROUP: TargetGroup = {
  id: 'character',
  label: 'Character',
  targets: ['titles', 'stats', 'powerTree'],
  labels: { titles: 'Titles', stats: 'Stats', powerTree: 'Power Tree' },
  help: 'Tab: switch Titles, Stats and Power Tree. Shift+Tab: switch main layers.',
  hasVisibility: false,
};
export const TARGET_GROUPS: TargetGroup[] = [MAP_GROUP, ENTITY_GROUP, CONTENT_GROUP, SETTINGS_GROUP, CHARACTER_GROUP];

/** Localization lives inside UI Settings; Tab treats it as that card. */
export function railTypeOf(type: string | null | undefined): string | null | undefined {
  return type === 'strings' ? 'gameSettings' : type;
}

export function groupOfType(t: string | null | undefined): TargetGroup | null {
  return (t && TARGET_GROUPS.find(g => g.targets.includes(t))) || null;
}

export function cycleInGroup(g: TargetGroup, cur: string, reverse = false): string {
  const i = Math.max(0, g.targets.indexOf(cur));
  const n = g.targets.length;
  return g.targets[(i + (reverse ? n - 1 : 1)) % n];
}

type TabKey = { key: string; shiftKey?: boolean; ctrlKey?: boolean; altKey?: boolean; metaKey?: boolean };
type TabTarget = { tagName?: string; isContentEditable?: boolean; closest?: (s: string) => unknown } | null;

/** Tab/Shift+Tab are ours only outside text fields and dialogs, without Ctrl/Alt/Meta. */
function tabAllowed(e: TabKey, target: TabTarget): boolean {
  if (e.key !== 'Tab' || e.ctrlKey || e.altKey || e.metaKey) return false;
  if (target) {
    const tag = (target.tagName || '').toUpperCase();
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable) return false;
    if (typeof target.closest === 'function' && target.closest('[role="dialog"],[role="alertdialog"]')) return false;
  }
  return true;
}

/** Tab (forward only) cycles targets inside the group of the active layer. Shift+Tab is for main layers. */
export function tabTargetFor(e: TabKey, activeType: string | null | undefined, target: TabTarget): string | null {
  if (e.shiftKey || !tabAllowed(e, target)) return null;
  const type = railTypeOf(activeType);
  const g = groupOfType(type);
  if (!g || !type) return null;
  return cycleInGroup(g, type, false);
}

/** Shift+Tab cycles main layers Map → Entities → Content → Settings → Character → Map (skipping unavailable ones). */
export function mainTabTargetFor(e: TabKey, activeType: string | null | undefined, target: TabTarget, available: string[]): string | null {
  if (!e.shiftKey || !tabAllowed(e, target) || available.length === 0) return null;
  const cur = mainLayerOf(activeType);
  const i = cur ? available.indexOf(cur) : -1;
  return available[(i + 1) % available.length];
}

export type SidebarEntry<L> = { kind: 'layer'; layer: L } | { kind: 'group'; group: TargetGroup; targets: L[] };
/** Collapse each group's layers into one entry at the position of its first layer. */
export function collapseTargetGroups<L extends { type?: string }>(layers: L[]): Array<SidebarEntry<L>> {
  const out: Array<SidebarEntry<L>> = [];
  const placed = new Set<string>();
  for (const l of layers) {
    const g = groupOfType(l.type);
    if (!g) { out.push({ kind: 'layer', layer: l }); continue; }
    if (placed.has(g.id)) continue;
    const targets = g.targets.map(t => layers.find(x => x.type === t)).filter(Boolean) as L[];
    out.push({ kind: 'group', group: g, targets });
    placed.add(g.id);
  }
  return out;
}

const last: Record<string, string> = { map: 'background', entities: 'npc', content: 'items', settings: 'gameSettings', character: 'titles' };
export function rememberGroupTarget(g: TargetGroup, t: string): void { last[g.id] = t; }
export function lastGroupTarget(g: TargetGroup): string { return last[g.id] ?? g.targets[0]; }

/** Normalise a dragged tile rectangle (any corner order) into x,y,width,height clamped to the map. */
export function normalizeTileRect(a: { x: number; y: number }, b: { x: number; y: number }, mapW: number, mapH: number): { x: number; y: number; width: number; height: number } {
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max - 1, v));
  const x1 = clamp(Math.min(a.x, b.x), mapW), x2 = clamp(Math.max(a.x, b.x), mapW);
  const y1 = clamp(Math.min(a.y, b.y), mapH), y2 = clamp(Math.max(a.y, b.y), mapH);
  return { x: x1, y: y1, width: x2 - x1 + 1, height: y2 - y1 + 1 };
}

/** Main layers shown at the top of the right dock / cycled with Shift+Tab. */
export const MAIN_LAYERS: Array<{ id: string; label: string }> = [
  { id: 'map', label: 'Map' },
  { id: 'entities', label: 'Entities' },
  { id: 'content', label: 'Content' },
  { id: 'settings', label: 'Settings' },
  { id: 'character', label: 'Character' },
];

/** Main layer of a real layer type (unknown non-group types count as Map, like the old sidebar grouping). */
export function mainLayerOf(type: string | null | undefined): string | null {
  if (!type) return null;
  if (type === 'strings') return 'settings';
  return groupOfType(type)?.id ?? 'map';
}

/** Real layer id to activate for a main layer: the group's last-used target, else its first existing target. */
export function mainLayerTargetId(main: string, layers: Array<{ id: number; type: string }>): number | null {
  const g = TARGET_GROUPS.find(x => x.id === main);
  if (!g) return null;
  const want = lastGroupTarget(g);
  const l = layers.find(x => x.type === want) ?? g.targets.map(t => layers.find(x => x.type === t)).find(Boolean);
  return l ? l.id : null;
}

/** Rail value for a real layer type: every map layer shares the single "map" icon. */
export function railSelectionType(type: string | null | undefined): string {
  const t = railTypeOf(type);
  if (!t) return '';
  return mainLayerOf(t) === 'map' ? 'map' : t;
}

/** Tabs shown on the vertical right-sidebar rail; the Map group is one merged "Map" icon. */
export function railGroups(layers: Array<{ type: string }>): Array<{
  id: string;
  label: string;
  help: string;
  targets: Array<{ type: string; label: string }>;
}> {
  const out: Array<{ id: string; label: string; help: string; targets: Array<{ type: string; label: string }> }> = [];
  for (const g of TARGET_GROUPS) {
    if (g.id === 'map') {
      if (layers.some((l) => mainLayerOf(l.type) === 'map')) {
        out.push({ id: g.id, label: g.label, help: g.help, targets: [{ type: 'map', label: g.label }] });
      }
      continue;
    }
    const targets = g.targets
      .filter((t) => layers.some((l) => l.type === t))
      .map((t) => ({ type: t, label: g.labels[t] }));
    if (targets.length) out.push({ id: g.id, label: g.label, help: g.help, targets });
  }
  return out;
}

/** Layers that still have visibility / opacity controls (Map + Entities). */
export function visibilityTargets(layers: Array<{ type: string }>): Array<{ type: string; label: string }> {
  const out: Array<{ type: string; label: string }> = [];
  for (const g of TARGET_GROUPS) {
    if (g.hasVisibility === false) continue;
    for (const t of g.targets) {
      if (layers.some((l) => l.type === t)) out.push({ type: t, label: g.labels[t] });
    }
  }
  return out;
}

export const VISIBILITY_HELP_LINES = [
  'Ctrl+Click: hide/unhide',
  'Mouse wheel: adjust opacity',
] as const;

/** Bottom ? tip: the active group's Tab/Shift+Tab help, plus the Map/Entities visibility gestures. */
export function railHelpFor(activeType: string | null | undefined): string {
  const groupHelp = mainLayerOf(activeType) === 'map'
    ? MAP_GROUP.help
    : groupOfType(railTypeOf(activeType))?.help
      ?? 'Tab: switch targets. Shift+Tab: switch main layers.';
  return [groupHelp, ...VISIBILITY_HELP_LINES].join('\n');
}
