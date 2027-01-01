/** Field metadata and value parsers for items/types.txt, items/qualities.txt and items/sets.txt. */

export type ItemMetaSectionKey = 'type' | 'quality' | 'set' | 'settings';

export type ItemMetaFieldKind =
  | 'id'
  | 'text'
  | 'number'
  | 'bool'
  | 'color'
  | 'icon'
  | 'items'
  | 'setBonus'
  | 'powerBonus'
  | 'sortOrder';

export type ItemMetaFieldDef = {
  key: string;
  label: string;
  kind: ItemMetaFieldKind;
  repeatable?: boolean;
  hint?: string;
};

export const ITEM_META_FIELDS: Record<ItemMetaSectionKey, Record<string, ItemMetaFieldDef>> = {
  type: {
    id: { key: 'id', label: 'ID', kind: 'id', hint: 'Internal id items use in item_type=.' },
    name: { key: 'name', label: 'Name', kind: 'text', hint: 'Name shown in item menus.' },
    auto_pickup: {
      key: 'auto_pickup',
      label: 'Auto pickup',
      kind: 'bool',
      hint: 'Items of this type are picked up automatically.',
    },
    auto_actionbar: {
      key: 'auto_actionbar',
      label: 'Auto actionbar',
      kind: 'bool',
      hint: 'Items of this type are added to the action bar when obtained. The consumable type defaults to on.',
    },
  },
  quality: {
    id: { key: 'id', label: 'ID', kind: 'id', hint: 'Internal id items use in quality=.' },
    name: { key: 'name', label: 'Name', kind: 'text', hint: 'Name shown in tooltips.' },
    color: {
      key: 'color',
      label: 'Color',
      kind: 'color',
      hint: 'Rarity color used for the item name and tooltip.',
    },
    overlay_icon: {
      key: 'overlay_icon',
      label: 'Overlay icon',
      kind: 'icon',
      hint: 'Icon drawn over the item icon for this quality.',
    },
  },
  set: {
    id: { key: 'id', label: 'ID', kind: 'number', hint: 'Numeric set id.' },
    name: { key: 'name', label: 'Name', kind: 'text', hint: 'Name shown in tooltips.' },
    color: {
      key: 'color',
      label: 'Color',
      kind: 'color',
      hint: 'Color used for the set name and tooltip.',
    },
    items: {
      key: 'items',
      label: 'Items',
      kind: 'items',
      hint: 'Items that belong to this set.',
    },
    bonus: {
      key: 'bonus',
      label: 'Stat bonus',
      kind: 'setBonus',
      repeatable: true,
      hint: 'Required item count, stat id and value.',
    },
    bonus_power_level: {
      key: 'bonus_power_level',
      label: 'Bonus skill level',
      kind: 'powerBonus',
      repeatable: true,
      hint: 'Required item count, skill id and bonus levels.',
    },
  },
  settings: {
    sort_order: {
      key: 'sort_order',
      label: 'Sort order',
      kind: 'sortOrder',
      hint: 'Order used when sorting items. Ids missing from this list follow in file order.',
    },
  },
};

export const ITEM_META_SECTION_LABELS: Record<ItemMetaSectionKey, string> = {
  type: 'Type',
  quality: 'Quality',
  set: 'Set',
  settings: 'Settings',
};

export function itemMetaSectionKey(type: string | undefined): ItemMetaSectionKey | null {
  const key = (type ?? '').trim().toLowerCase();
  return key in ITEM_META_FIELDS ? (key as ItemMetaSectionKey) : null;
}

const ADD_VALUES: Record<string, string> = {
  id: '',
  name: '',
  auto_pickup: 'false',
  auto_actionbar: 'false',
  color: '255,255,255',
  overlay_icon: '-1',
  items: '',
  bonus: '2,hp,10',
  bonus_power_level: '2,,1',
  sort_order: '',
};

/** Initial value for an optional key added from the field menu. */
export function metaDefaultValue(key: string): string {
  return ADD_VALUES[key] ?? '';
}

export function metaBool(value: string): boolean {
  const normalized = String(value).trim().toLowerCase();
  return normalized === 'true' || normalized === 'yes' || normalized === '1';
}

export type SetBonusParts = { requirement: string; target: string; value: string };

/** A set bonus line is `required_items,stat_id,value`; the value may have level-scaled parts. */
export function parseSetBonus(raw: string): SetBonusParts {
  const parts = String(raw ?? '').split(',');
  return {
    requirement: (parts[0] ?? '').trim(),
    target: (parts[1] ?? '').trim(),
    value: parts.slice(2).join(',').trim(),
  };
}

export function serializeSetBonus(parts: SetBonusParts): string {
  const head = [parts.requirement.trim(), parts.target.trim()];
  const value = parts.value.trim();
  return [...head, ...(value ? [value] : [])].join(',');
}

/** Sort order accepts comma/semicolon/whitespace separated ids; Studio writes commas. */
export function parseSortOrder(raw: string): string[] {
  const ids: string[] = [];
  for (const id of String(raw ?? '').split(/[,\s;]+/)) {
    if (id && !ids.includes(id)) ids.push(id);
  }
  return ids;
}

export function serializeSortOrder(ids: string[]): string {
  return ids.filter(Boolean).join(',');
}
