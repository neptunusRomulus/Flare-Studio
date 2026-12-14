import { describe, expect, it } from 'vitest';
import { actionChipLabel, actionChipTooltip, chipsFromActions, DIALOG_ACTION_CATALOG, filterActionCatalog } from './dialogActionChips';
import { DIALOG_CONDITION_CATALOG } from './dialogueChat';
import { EVENT_COMPONENT_CATALOG } from './eventComponentCatalog';

describe('dialog action chips', () => {
  it('labels rewards and effects in player terms and keeps the raw key in the tooltip', () => {
    const chips = chipsFromActions(
      [
        { id: '1', type: 'xp', value: '50' },
        { id: '2', type: 'item', value: '1000', quantity: 1 },
      ],
      [
        { id: '3', type: 'teleport', value: 'maps/harbor.txt' },
        { id: '4', type: 'set_status', value: 'emp_krolan_init' },
      ],
    );
    const name = (id: string) => (id === '1000' ? 'Sword' : id);
    expect(chips.map((chip) => actionChipLabel(chip, name))).toEqual([
      '+50 XP',
      'Gives Sword',
      'Teleports to maps/harbor.txt',
      'Sets emp krolan init',
    ]);
    expect(actionChipTooltip(chips[0])).toBe('reward_xp=50');
    expect(actionChipTooltip(chips[2])).toBe('intermap=maps/harbor.txt');
    expect(filterActionCatalog('teleport').map((entry) => entry.type)).toContain('teleport');
  });

  it('offers an entry for every engine event key not handled by conditions or topic counts', () => {
    const actionKeys = new Set(DIALOG_ACTION_CATALOG.map((entry) => entry.flareKey));
    const conditionKeys = new Set(DIALOG_CONDITION_CATALOG.map((entry) => entry.flareKey));
    const topicWide = new Set(['loot_count', 'reward_loot_count']);
    const missing = EVENT_COMPONENT_CATALOG
      .map((entry) => entry.key)
      .filter((key) => !actionKeys.has(key) && !conditionKeys.has(key) && !topicWide.has(key));
    expect(missing).toEqual([]);
  });

  it('offers a palette entry for every dialogue world effect type', () => {
    const effectTypes = DIALOG_ACTION_CATALOG.filter((entry) => entry.group === 'effect').map((entry) => entry.type);
    const expected = [
      'set_status', 'unset_status', 'teleport', 'spawn', 'cutscene', 'sound', 'npc', 'intramap',
      'music', 'stash', 'book', 'respec', 'save_game', 'script', 'visual_effect', 'intermap_id',
      'intermap_random', 'mapmod', 'mapmod_toggle', 'loot', 'shakycam', 'power', 'power_path',
      'power_damage', 'power_stats', 'power_level', 'spawn_level', 'chance_exec', 'random_status',
      'repeat', 'tooltip', 'show_on_minimap', 'parallax_layers', 'procgen_filename', 'procgen_link',
      'procgen_door_level',
    ];
    expect([...effectTypes].sort()).toEqual([...expected].sort());
  });

  it('finds the newly exposed effects by player language and raw key', () => {
    expect(filterActionCatalog('generate a map').map((entry) => entry.type)).toContain('procgen_filename');
    expect(filterActionCatalog('parallax').map((entry) => entry.type)).toContain('parallax_layers');
    expect(filterActionCatalog('visual_effect').map((entry) => entry.type)).toContain('visual_effect');
  });
});
