import type { DialogueReward, DialogueWorldEffect } from '@/types';

export type DialogActionKind =
  | { group: 'reward'; type: DialogueReward['type'] }
  | { group: 'effect'; type: DialogueWorldEffect['type'] };

export type DialogActionCatalogEntry = {
  id: string;
  group: 'reward' | 'effect';
  type: string;
  label: string;
  flareKey: string;
  description: string;
};

export type DialogActionChip = {
  id: string;
  group: 'reward' | 'effect';
  type: string;
  value: string;
  quantity?: number;
  index: number;
};

const humanize = (value: string) => value.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();

export const DIALOG_ACTION_CATALOG: DialogActionCatalogEntry[] = [
  { id: 'reward:xp', group: 'reward', type: 'xp', label: 'XP', flareKey: 'reward_xp', description: 'Give experience.' },
  { id: 'reward:gold', group: 'reward', type: 'gold', label: 'Currency', flareKey: 'reward_currency', description: 'Give currency.' },
  { id: 'reward:item', group: 'reward', type: 'item', label: 'Give item', flareKey: 'reward_item', description: 'Give an item.' },
  { id: 'reward:remove_gold', group: 'reward', type: 'remove_gold', label: 'Take currency', flareKey: 'remove_currency', description: 'Take currency.' },
  { id: 'reward:remove_item', group: 'reward', type: 'remove_item', label: 'Take item', flareKey: 'remove_item', description: 'Take an item.' },
  { id: 'reward:restore', group: 'reward', type: 'restore', label: 'Restore', flareKey: 'restore', description: 'Restore HP, MP, or both.' },
  { id: 'reward:loot', group: 'reward', type: 'loot', label: 'Loot', flareKey: 'reward_loot', description: 'Drop loot.' },
  { id: 'reward:msg', group: 'reward', type: 'msg', label: 'Message', flareKey: 'msg', description: 'Show a message.' },
  { id: 'effect:set_status', group: 'effect', type: 'set_status', label: 'Set status', flareKey: 'set_status', description: 'Set a status.' },
  { id: 'effect:unset_status', group: 'effect', type: 'unset_status', label: 'Clear status', flareKey: 'unset_status', description: 'Clear a status.' },
  { id: 'effect:random_status', group: 'effect', type: 'random_status', label: 'Random status', flareKey: 'random_status', description: 'Set or clear a random status.' },
  { id: 'effect:teleport', group: 'effect', type: 'teleport', label: 'Teleport', flareKey: 'intermap', description: 'Teleport to a map.' },
  { id: 'effect:intermap_id', group: 'effect', type: 'intermap_id', label: 'Spawn point', flareKey: 'intermap_id', description: 'Identifier of an alternate spawn point for a teleport to this map.' },
  { id: 'effect:intramap', group: 'effect', type: 'intramap', label: 'Move in map', flareKey: 'intramap', description: 'Teleport inside this map.' },
  { id: 'effect:intermap_random', group: 'effect', type: 'intermap_random', label: 'Random map', flareKey: 'intermap_random', description: 'Teleport to a random map.' },
  { id: 'effect:mapmod', group: 'effect', type: 'mapmod', label: 'Change tiles', flareKey: 'mapmod', description: 'Change map tiles: layer, x, y, tile ID.' },
  { id: 'effect:mapmod_toggle', group: 'effect', type: 'mapmod_toggle', label: 'Toggle tiles', flareKey: 'mapmod_toggle', description: 'Alternate between two tile IDs: layer, x, y, tile ID A, tile ID B.' },
  { id: 'effect:parallax_layers', group: 'effect', type: 'parallax_layers', label: 'Parallax background', flareKey: 'parallax_layers', description: 'Load a parallax layers definition.' },
  { id: 'effect:spawn', group: 'effect', type: 'spawn', label: 'Spawn enemy', flareKey: 'spawn', description: 'Spawn an enemy.' },
  { id: 'effect:spawn_level', group: 'effect', type: 'spawn_level', label: 'Spawn level', flareKey: 'spawn_level', description: 'Level of spawned entities: mode, multiplier, primary stat.' },
  { id: 'effect:cutscene', group: 'effect', type: 'cutscene', label: 'Cutscene', flareKey: 'cutscene', description: 'Play a cutscene.' },
  { id: 'effect:sound', group: 'effect', type: 'sound', label: 'Sound', flareKey: 'soundfx', description: 'Play a sound.' },
  { id: 'effect:music', group: 'effect', type: 'music', label: 'Music', flareKey: 'music', description: 'Change music.' },
  { id: 'effect:npc', group: 'effect', type: 'npc', label: 'NPC dialog', flareKey: 'npc', description: 'Open another NPC dialog.' },
  { id: 'effect:visual_effect', group: 'effect', type: 'visual_effect', label: 'Visual effect', flareKey: 'visual_effect', description: 'Trigger a visual effect defined on this NPC by its ID.' },
  { id: 'effect:stash', group: 'effect', type: 'stash', label: 'Open stash', flareKey: 'stash', description: 'Open the stash.' },
  { id: 'effect:book', group: 'effect', type: 'book', label: 'Open book', flareKey: 'book', description: 'Open a book.' },
  { id: 'effect:respec', group: 'effect', type: 'respec', label: 'Respec', flareKey: 'respec', description: 'Respec the hero.' },
  { id: 'effect:save_game', group: 'effect', type: 'save_game', label: 'Save game', flareKey: 'save_game', description: 'Save the game.' },
  { id: 'effect:repeat', group: 'effect', type: 'repeat', label: 'Can run again', flareKey: 'repeat', description: 'Allow this event to trigger again.' },
  { id: 'effect:show_on_minimap', group: 'effect', type: 'show_on_minimap', label: 'Show on minimap', flareKey: 'show_on_minimap', description: 'Show this event on the minimap when its type allows it.' },
  { id: 'effect:script', group: 'effect', type: 'script', label: 'Script', flareKey: 'script', description: 'Run a script.' },
  { id: 'effect:tooltip', group: 'effect', type: 'tooltip', label: 'Hover text', flareKey: 'tooltip', description: 'Text shown when hovering the event.' },
  { id: 'effect:loot', group: 'effect', type: 'loot', label: 'Drop loot', flareKey: 'loot', description: 'Drop loot.' },
  { id: 'effect:shakycam', group: 'effect', type: 'shakycam', label: 'Shake camera', flareKey: 'shakycam', description: 'Shake the camera.' },
  { id: 'effect:power', group: 'effect', type: 'power', label: 'Cast power', flareKey: 'power', description: 'Cast a power.' },
  { id: 'effect:power_path', group: 'effect', type: 'power_path', label: 'Power path', flareKey: 'power_path', description: 'Source X, source Y, and a destination point or the hero.' },
  { id: 'effect:power_damage', group: 'effect', type: 'power_damage', label: 'Power damage', flareKey: 'power_damage', description: 'Minimum and maximum damage of the event power.' },
  { id: 'effect:power_stats', group: 'effect', type: 'power_stats', label: 'Power stats', flareKey: 'power_stats', description: 'Entity stat file used by the event power spawner.' },
  { id: 'effect:power_level', group: 'effect', type: 'power_level', label: 'Power level', flareKey: 'power_level', description: 'Level of the event power spawner: mode, multiplier, primary stat.' },
  { id: 'effect:chance_exec', group: 'effect', type: 'chance_exec', label: 'Chance to run', flareKey: 'chance_exec', description: 'Percentage chance that the event executes when triggered.' },
  { id: 'effect:procgen_filename', group: 'effect', type: 'procgen_filename', label: 'Generate a map', flareKey: 'procgen_filename', description: 'Procedural map generation rules file.' },
  { id: 'effect:procgen_link', group: 'effect', type: 'procgen_link', label: 'Link dungeon edge', flareKey: 'procgen_link', description: 'North, south, west or east direction for procedural link chunks.' },
  { id: 'effect:procgen_door_level', group: 'effect', type: 'procgen_door_level', label: 'Door level', flareKey: 'procgen_door_level', description: 'Only active on this door level in procedural chunks.' },
];

export function filterActionCatalog(query: string): DialogActionCatalogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return DIALOG_ACTION_CATALOG.slice();
  return DIALOG_ACTION_CATALOG.filter((entry) => {
    const hay = `${entry.label} ${entry.flareKey} ${entry.description} ${entry.type}`.toLowerCase();
    return hay.includes(q) || q.split(/\s+/).every((part) => hay.includes(part));
  });
}

export function chipsFromActions(rewards: DialogueReward[] = [], effects: DialogueWorldEffect[] = []): DialogActionChip[] {
  const chips: DialogActionChip[] = [];
  rewards.forEach((reward, index) => {
    chips.push({
      id: reward.id || `reward-${index}`,
      group: 'reward',
      type: reward.type,
      value: reward.value || '',
      quantity: reward.quantity,
      index,
    });
  });
  effects.forEach((effect, index) => {
    chips.push({
      id: effect.id || `effect-${index}`,
      group: 'effect',
      type: effect.type,
      value: effect.value || '',
      index,
    });
  });
  return chips;
}

export function actionChipLabel(chip: DialogActionChip, itemName?: (id: string) => string): string {
  const value = (chip.value || '').trim();
  const name = chip.type.includes('item') ? (itemName?.(value) || value || 'item') : value;
  const qty = chip.quantity && chip.quantity > 1 ? ` ×${chip.quantity}` : '';
  switch (chip.type) {
    case 'xp':
      return value ? `+${value} XP` : 'XP';
    case 'gold':
      return value ? `+${value} Gold` : 'Gold';
    case 'remove_gold':
      return value ? `−${value} Gold` : 'Take gold';
    case 'item':
      return `Gives ${name}${qty}`;
    case 'remove_item':
      return `Takes ${name}${qty}`;
    case 'restore':
      return value ? `Restores ${humanize(value)}` : 'Restore';
    case 'loot':
      return value ? `Loot ${humanize(value)}` : 'Loot';
    case 'msg':
      return value ? `Message: ${value}` : 'Message';
    case 'set_status':
      return value ? `Sets ${humanize(value)}` : 'Set status';
    case 'unset_status':
      return value ? `Clears ${humanize(value)}` : 'Clear status';
    case 'random_status':
      return value ? `Random: ${humanize(value)}` : 'Random status';
    case 'teleport':
    case 'intermap_random':
    case 'intermap_id':
      return value ? `Teleports to ${humanize(value)}` : 'Teleports to …';
    case 'intramap':
      return value ? `Moves to ${value}` : 'Move in map';
    default: {
      const entry = DIALOG_ACTION_CATALOG.find((item) => item.type === chip.type && item.group === chip.group);
      const label = entry?.label || humanize(chip.type);
      return value ? `${label}: ${humanize(value)}` : label;
    }
  }
}

export function actionChipTooltip(chip: DialogActionChip): string {
  const entry = DIALOG_ACTION_CATALOG.find((item) => item.type === chip.type && item.group === chip.group);
  const key = entry?.flareKey || chip.type;
  const qty = chip.quantity && chip.quantity > 1 ? `:${chip.quantity}` : '';
  return `${key}=${chip.value}${qty}`;
}
