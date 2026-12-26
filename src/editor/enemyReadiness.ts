import type { MapObject } from '@/types';

export const ENEMY_RARITIES = ['common', 'uncommon', 'rare'] as const;
export type EnemyRarity = (typeof ENEMY_RARITIES)[number];

export type EnemyRequirementKey = 'appearance' | 'health' | 'category' | 'rarity' | 'level' | 'power';

export type EnemyRequirementIssue = {
  key: EnemyRequirementKey;
  label: string;
  message: string;
};

function firstText(value: unknown): string {
  if (Array.isArray(value)) return firstText(value[0]);
  return value == null ? '' : String(value).trim();
}

function firstCategory(value: unknown): string {
  return firstText(value).split(/[,\n]/)[0].trim();
}

function categorySlug(value: string): string {
  const stem = String(value || '').replace(/\\/g, '/').split('/').pop()?.replace(/\.txt$/i, '') || '';
  const slug = stem
    .toLowerCase()
    .replace(/[<>:"/\\|?*\s]+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  return slug || 'enemy';
}

function statValue(props: Record<string, unknown>, id: string): string {
  const direct = firstText(props[id]);
  if (direct) return direct;
  for (const line of firstText(props.stat).split(/\r?\n/)) {
    const comma = line.indexOf(',');
    if (comma <= 0) continue;
    if (line.slice(0, comma).trim() === id) return line.slice(comma + 1).trim();
  }
  return '';
}

/** Flare only accepts common, uncommon and rare; the engine defaults missing rarity to common. */
export function normalizeEnemyRarity(value: unknown): EnemyRarity | '' {
  const rarity = firstText(value).toLowerCase();
  return (ENEMY_RARITIES as readonly string[]).includes(rarity) ? (rarity as EnemyRarity) : '';
}

/**
 * The category an enemy placement must carry for Flare to spawn it.
 * Uses the existing category, otherwise the enemy definition file stem,
 * otherwise the enemy name. This keeps newly created enemies out of whichever
 * unrelated category happened to be first in the project.
 */
export function enemyCategoryForObject(
  object: Pick<MapObject, 'name' | 'category' | 'properties'>,
): string {
  const props = (object.properties || {}) as Record<string, unknown>;
  const explicit = firstCategory(props.category) || firstCategory(object.category) || firstCategory(props.categories);
  if (explicit) return explicit;

  const file = firstText(props.enemyFilename) || firstText(props.sourcePath);
  return categorySlug(file || object.name || 'enemy');
}

export type EnemyPowerEntry = { state: string; id: string; chance: number };

function parseEnemyPowerLines(raw: string): EnemyPowerEntry[] {
  const entries: EnemyPowerEntry[] = [];
  for (const line of raw.split(/\r?\n/)) {
    let text = line.trim();
    if (!text) continue;
    if (text.startsWith('power=')) text = text.slice('power='.length).trim();
    const parts = text.split(',').map((part) => part.trim());
    if (parts.length < 2) continue;
    const [state, id, chanceText] = parts;
    if (!id) continue;
    const chance = Number(chanceText);
    entries.push({ state: state || 'melee', id, chance: Number.isFinite(chance) ? chance : 100 });
  }
  return entries;
}

/** Engine attack powers from either Studio's JSON list or Flare's power= lines. */
export function enemyPowerEntries(
  object: Pick<MapObject, 'properties'>,
): EnemyPowerEntry[] {
  const props = (object.properties || {}) as Record<string, unknown>;
  const powersRaw = firstText(props.powers);
  if (powersRaw) {
    if (powersRaw.startsWith('[')) {
      try {
        const parsed = JSON.parse(powersRaw) as Array<{ state?: string; id?: string; chance?: string | number }>;
        const entries = parsed
          .filter((entry) => entry && String(entry.id || '').trim())
          .map((entry) => {
            const chance = Number(entry.chance);
            return {
              state: String(entry.state || 'melee'),
              id: String(entry.id || '').trim(),
              chance: Number.isFinite(chance) ? chance : 100,
            };
          });
        if (entries.length) return entries;
      } catch {
        /* fall through to raw line parsing */
      }
    }
    const parsedLines = parseEnemyPowerLines(powersRaw);
    if (parsedLines.length) return parsedLines;
  }
  const rawPower = firstText(props.power);
  return rawPower ? parseEnemyPowerLines(rawPower) : [];
}

/** All definition categories of an enemy, including multiple comma-separated ones. */
export function enemyDefinitionCategories(
  object: Pick<MapObject, 'category' | 'properties'>,
): string[] {
  const props = (object.properties || {}) as Record<string, unknown>;
  const raw = firstText(props.categories) || firstText(object.category);
  return raw.split(/[,\n]/).map((part) => part.trim()).filter(Boolean);
}

/** True when the enemy definition points at an animation the engine can draw. */
export function enemyHasAssignedAppearance(
  object: Pick<MapObject, 'properties'>,
): boolean {
  const props = (object.properties || {}) as Record<string, unknown>;
  return Boolean(firstText(props.animations) || firstText(props.gfx));
}

/**
 * The fields Flare needs before a drag-and-dropped enemy can appear and spawn:
 * appearance, positive health, a category, a valid rarity, a positive level
 * and an attack power. INCLUDE can provide these from a base definition.
 */
export function enemyRequiredIssues(
  object: Pick<MapObject, 'name' | 'category' | 'properties'>,
): EnemyRequirementIssue[] {
  const props = (object.properties || {}) as Record<string, unknown>;
  const issues: EnemyRequirementIssue[] = [];
  const hasInclude = Boolean(firstText(props.include));

  if (!hasInclude && !enemyHasAssignedAppearance(object)) {
    issues.push({
      key: 'appearance',
      label: 'Appearance',
      message: 'Assign a sprite sheet or Animations (or INCLUDE a base enemy) so the enemy is visible.',
    });
  }

  const hpText = statValue(props, 'hp');
  const hp = Number(hpText);
  if (!(hpText !== '' && Number.isFinite(hp) && hp > 0) && !(hasInclude && !hpText)) {
    issues.push({
      key: 'health',
      label: 'Health',
      message: 'Enter a positive Health value (stat=hp) or INCLUDE a base enemy with health.',
    });
  }

  const category = firstCategory(props.categories) || firstCategory(props.category) || firstCategory(object.category);
  if (!category) {
    issues.push({ key: 'category', label: 'Category', message: 'Add at least one category so map spawns can select this enemy.' });
  }

  if (!hasInclude && enemyPowerEntries(object).length === 0) {
    issues.push({
      key: 'power',
      label: 'Attack power',
      message: 'Add at least one power (power=state,id,chance) so the enemy can attack, or INCLUDE a base enemy.',
    });
  }

  const rarityRaw = firstText(props.rarity);
  if (rarityRaw && !normalizeEnemyRarity(rarityRaw)) {
    issues.push({ key: 'rarity', label: 'Rarity', message: 'Choose Common, Uncommon or Rare.' });
  }

  const levelText = firstText(props.level);
  const level = Number(levelText);
  if (!(levelText !== '' && /^\d+$/.test(levelText) && Number.isInteger(level) && level > 0)) {
    issues.push({ key: 'level', label: 'Enemy level', message: 'Enter a whole number of 1 or more; the map spawn level must match it.' });
  }

  return issues;
}

export function enemyRequiredSummary(issues: EnemyRequirementIssue[]): string {
  return issues.map((issue) => issue.label).join(', ');
}

export function enemyRequiredMessage(issues: EnemyRequirementIssue[]): string {
  return issues.map((issue) => issue.message).join(' ');
}
