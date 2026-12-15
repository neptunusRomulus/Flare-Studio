import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  exportCutsceneFile,
  exportEffectFile,
  exportEngineText,
  exportFogMask,
  exportItemQualitiesFile,
  exportItemSetsFile,
  exportItemTypesFile,
  exportLanguagePot,
  exportLootFile,
  exportMapText,
  exportParallaxFile,
  exportProcgenRules,
  exportQuestFile,
  importEngineText,
  importLootText,
  importMapText,
  importQuestText,
  mergeItemText,
  mergeLootText,
  importEffectText,
  importPowerText,
  mergeEffectText,
  mergePowerText,
  mergeQuestText,
  normalizeEnemyText,
  validateText,
} from './flareAdapter.cjs';
import { clipboardFromTiles, pasteTileGrid } from '../../editor/tileClipboard';
import { collectStatusReferences } from '../../editor/statusIndex';

const fixture = (name: string) => readFileSync(new URL(`../../../tests/fixtures/export/${name}`, import.meta.url), 'utf8');

describe('content editor exports', () => {
  it('writes a loot table to the engine loot format', () => {
    const text = exportLootFile({
      id: 'loot_chest',
      name: 'Loot Chest',
      description: 'Test loot group',
      loot_chance_value: '0.75',
      requires_status: 'gold_key',
      requires_level: '2,5',
      quantity_per_level: '1,2',
      loot_contents: { '1': 2 },
    });
    expect(text).toBe(fixture('chest.loot.txt'));
    expect(validateText('loot', text, 'loot/chest.txt')).toEqual([]);
  });

  it('writes every quest field and reads it back', () => {
    const text = exportQuestFile({
      name: 'Find the Key',
      complete_status: 'key_found',
      requires_status: 'talked_to_guard',
      requires_not_status: 'key_found',
      requires_level: '2',
      requires_not_level: '99',
      requires_currency: '10',
      requires_not_currency: '0',
      requires_class: 'warrior',
      requires_not_class: 'mage',
      quest_text: 'Find the cellar key.',
      itemRequirements: [
        { type: 'requires_item', itemId: 'gold_key', itemQuantity: 2 },
        { type: 'requires_not_item', itemId: 'fake_key', itemQuantity: 1 },
      ],
    });
    expect(text).toBe(fixture('find_the_key.quest.txt'));
    expect(validateText('quests', text, 'quests/find_the_key.txt')).toEqual([]);
    const imported = importQuestText(text) as { itemRequirements: Array<{ itemId: string; itemQuantity: number }> };
    expect(imported.itemRequirements[0]).toMatchObject({ itemId: 'gold_key', itemQuantity: 2 });
  });

  it('merges quest journal fields without dropping hand-written content', () => {
    const existing = [
      '# my notes',
      'name=Old Name',
      'complete_status=old_done',
      '',
      '[quest]',
      'requires_status=old_started',
      'requires_item=gold_key:2',
      'quest_text=Old text.',
      'custom_key=keep me',
      '',
      '[quest]',
      'requires_status=second',
      'quest_text=Second step.',
    ].join('\n');
    const merged = mergeQuestText(existing, {
      name: 'New Name',
      complete_status: 'new_done',
      requires_status: 'new_started',
      quest_text: 'New text.',
    });
    const lines = merged.split('\n');
    expect(lines).toContain('# my notes');
    expect(lines).toContain('name=New Name');
    expect(lines).toContain('complete_status=new_done');
    expect(lines).toContain('requires_status=new_started');
    expect(lines).toContain('quest_text=New text.');
    expect(lines).toContain('requires_item=gold_key:2');
    expect(lines).toContain('custom_key=keep me');
    expect(lines.filter((line) => line === 'quest_text=Second step.')).toHaveLength(1);
    expect(merged.indexOf('[quest]')).toBeLessThan(merged.indexOf('custom_key=keep me'));
  });

  it('writes first-stage journal requires and show_status without touching later stages', () => {
    const existing = [
      'name=Old Name',
      'complete_status=old_done',
      '',
      '[quest]',
      'requires_status=old_started',
      'requires_item=gold_key:2',
      'quest_text=Old text.',
      '',
      '[quest]',
      'requires_status=second',
      'requires_level=10',
      'quest_text=Second step.',
    ].join('\n');
    const merged = mergeQuestText(existing, {
      name: 'Old Name',
      complete_status: 'old_done',
      requires_status: 'old_started',
      quest_text: 'Old text.',
      requires_level: '3',
      requires_not_class: 'mage',
      requires_currency: '50',
      show_status: 'show_this',
    });
    expect(merged).toContain('requires_level=3');
    expect(merged).toContain('requires_not_class=mage');
    expect(merged).toContain('requires_currency=50');
    expect(merged).toContain('show_status=show_this');
    expect(merged).toContain('requires_item=gold_key:2');
    expect(merged).toContain('requires_status=second');
    expect(merged).toContain('requires_level=10');
    expect(merged).toContain('quest_text=Second step.');
    expect(merged.indexOf('requires_level=3')).toBeLessThan(merged.indexOf('requires_status=second'));
    const cleared = mergeQuestText(merged, {
      name: 'Old Name',
      complete_status: 'old_done',
      requires_status: 'old_started',
      quest_text: 'Old text.',
      requires_level: '',
    });
    expect(cleared).not.toContain('requires_level=3');
    expect(cleared).toContain('requires_level=10');
  });


  it('imports every [quest] block as a step and round-trips a real multi-stage journal unchanged', () => {
    const text = readFileSync(new URL('../../../tests/fixtures/flare-quests/0010_krolan.txt', import.meta.url), 'utf8');
    const imported = importQuestText(text) as { name: string; complete_status: string; quest_text: string; steps: Array<Record<string, unknown>> };
    expect(imported.name).toBe("Krolan's Missing");
    expect(imported.complete_status).toBe('emp_krolan_finish');
    expect(imported.steps).toHaveLength(3);
    expect(imported.steps[0].quest_text).toBe('Travel to the Perdition Mines and look for Krolan.');
    expect(imported.steps[1].requires_status).toBe('emp_krolan_key');
    expect(imported.steps[2].requires_not_status).toBe('emp_krolan_finish');
    expect(imported.quest_text).toBe(imported.steps[0].quest_text);
    expect(mergeQuestText(text, imported)).toBe(text);
    expect(exportQuestFile(imported).split('[quest]')).toHaveLength(4);
  });

  it('round-trips alchemy (items, trailing blank) and keeps unknown keys, comments and blanks', () => {
    const alchemy = readFileSync(new URL('../../../tests/fixtures/flare-quests/0011_alchemy.txt', import.meta.url), 'utf8');
    const imported = importQuestText(alchemy) as { steps: Array<Record<string, unknown>> };
    expect(imported.steps).toHaveLength(5);
    expect(imported.steps[4].requires_item).toBe('751:1,752:1,754:1');
    expect(mergeQuestText(alchemy, imported)).toBe(alchemy);

    const annotated = readFileSync(new URL('../../../tests/fixtures/flare-quests/krolan_annotated.txt', import.meta.url), 'utf8');
    const parsed = importQuestText(annotated) as { steps: Array<Record<string, unknown>> };
    const unchanged = mergeQuestText(annotated, parsed);
    expect(unchanged).toBe(annotated);
    expect(unchanged).toContain('# authored note');
    expect(unchanged).toContain('custom_header=keep');
    expect(unchanged).toContain('# first stage');
    expect(unchanged).toContain('custom_key=keep me');

    const reordered = {
      ...parsed,
      steps: [parsed.steps[2], parsed.steps[0], parsed.steps[1]],
    };
    const moved = mergeQuestText(annotated, reordered);
    expect(moved.indexOf('Return to Udana')).toBeLessThan(moved.indexOf('Travel to the Perdition Mines'));
    expect(moved).toContain('custom_key=keep me');
    expect(moved).toContain('# first stage');
    expect(moved).toContain('custom_header=keep');

    const trimmed = {
      ...parsed,
      steps: [parsed.steps[0], parsed.steps[1]],
    };
    const dropped = mergeQuestText(annotated, trimmed);
    expect(dropped).not.toContain('Return to Udana');
    expect(dropped).toContain('Use Krolan');
    expect(dropped).toContain('custom_key=keep me');

    const added = mergeQuestText(annotated, {
      ...parsed,
      steps: [
        ...parsed.steps,
        { quest_text: 'A fourth step.', requires_status: 'emp_krolan_finish', requires_not_status: 'emp_krolan_epilogue' },
      ],
    });
    expect(added).toContain('quest_text=A fourth step.');
    expect(added).toContain('custom_key=keep me');
  });

  it('creates a quest section for a new journal entry', () => {
    expect(mergeQuestText('', { name: 'Fresh', complete_status: 'done', quest_text: 'Do it.' }))
      .toBe(exportQuestFile({ name: 'Fresh', complete_status: 'done', quest_text: 'Do it.' }));
    const merged = mergeQuestText('APPEND\n', { name: 'Fresh', quest_text: 'Do it.' });
    expect(merged.startsWith('APPEND\n')).toBe(true);
    expect(merged).toContain('[quest]');
    expect(merged).toContain('quest_text=Do it.');
  });

  it('keeps repeated requires_* lines on real empyrean journals', () => {
    const journal = readFileSync(new URL('../../../tests/fixtures/flare-quests/0020_journal.txt', import.meta.url), 'utf8');
    const imported = importQuestText(journal) as { steps: Array<Record<string, unknown>> };
    expect(imported.steps).toHaveLength(3);
    expect(imported.steps[0].requires_not_status).toBe('emp_journal_found,emp_journal_later');
    expect(imported.steps[1].requires_status).toBe('emp_journal_init,emp_journal_later');
    expect(mergeQuestText(journal, imported)).toBe(journal);

    const empyrean = readFileSync(new URL('../../../tests/fixtures/flare-quests/0000_empyrean.txt', import.meta.url), 'utf8');
    const main = importQuestText(empyrean) as { steps: Array<Record<string, unknown>> };
    expect(main.steps[4].requires_status).toBe('emp_main_gravebloom,emp_main_info1');
    expect(mergeQuestText(empyrean, main)).toBe(empyrean);
  });

  it('round-trips shorthand loot tables and INCLUDE lines', () => {
    const chest = readFileSync(new URL('../../../tests/fixtures/flare-loot/chest_level_1.txt', import.meta.url), 'utf8');
    const imported = importLootText(chest);
    expect(imported.loot).toEqual([{ loot: 'currency,100,20,40' }]);
    expect(imported.includes).toEqual(['loot/chest_common.txt', 'loot/level_1.txt']);
    expect(mergeLootText(chest, imported)).toBe(chest);

    const common = readFileSync(new URL('../../../tests/fixtures/flare-loot/chest_common.txt', import.meta.url), 'utf8');
    expect(mergeLootText(common, importLootText(common))).toBe(common);
  });

  it('updates a shorthand loot chance and leaves comments and INCLUDE in place', () => {
    const chest = readFileSync(new URL('../../../tests/fixtures/flare-loot/chest_level_1.txt', import.meta.url), 'utf8');
    const edited = mergeLootText(chest, { loot: [{ loot: 'currency,50,20,40' }] });
    expect(edited).toContain('# guaranteed gold');
    expect(edited).toContain('loot=currency,50,20,40');
    expect(edited).not.toContain('loot=currency,100,20,40');
    expect(edited).toContain('INCLUDE loot/chest_common.txt');
    expect(edited).toContain('INCLUDE loot/level_1.txt');
  });

  it('merges one item without dropping INCLUDE, comments or later items', () => {
    const text = readFileSync(new URL('../../../tests/fixtures/flare-items/level_12_unique.txt', import.meta.url), 'utf8');
    const merged = mergeItemText(text, { id: 305, name: 'Lost Totem' });
    expect(merged).toBe(text);
    const renamed = mergeItemText(text, { id: 305, name: 'Relic Totem' });
    expect(renamed).toContain('name=Relic Totem');
    expect(renamed).toContain('INCLUDE items/base/misc/spellbook.txt');
    expect(renamed).toContain('# Mog Caverens');
    expect(renamed).toContain('name=Mog\'s Axe');
  });

  it('keeps mid-map layers after object when exporting a map', () => {
    const text = readFileSync(new URL('../../../tests/fixtures/flare-maps/snow_layers.txt', import.meta.url), 'utf8');
    const imported = importMapText(text) as { layers: Array<{ type: string; rows: number[][] }> };
    const exported = exportMapText(imported);
    const again = importMapText(exported.text) as { layers: Array<{ type: string }> };
    expect(imported.layers.map((layer) => layer.type)).toEqual(['background', 'object', 'snowtop', 'collision']);
    expect(again.layers.map((layer) => layer.type)).toEqual(['background', 'object', 'snowtop', 'collision']);
  });

  it('preserves background-like layers after object and only appends a missing collision layer', () => {
    const text = `[header]
width=2
height=2
hero_pos=0,0
title=Order test

[layer]
type=background
data=
1,1
1,1

[layer]
type=object
data=
2,0
0,2

[layer]
type=background_fringe
data=
0,3
3,0
`;
    const imported = importMapText(text) as { layers: Array<{ type: string }> };
    const exported = exportMapText(imported);
    const again = importMapText(exported.text) as { layers: Array<{ type: string }> };
    expect(again.layers.map((layer) => layer.type)).toEqual([
      'background',
      'object',
      'background_fringe',
      'collision',
    ]);
  });

  it('does not invent an object layer when exporting a map without one', () => {
    const text = `[header]
width=2
height=2
hero_pos=0,0
title=No object

[layer]
type=background
data=
1,1
1,1
`;
    const imported = importMapText(text) as { layers: Array<{ type: string }> };
    const exported = exportMapText(imported);
    const again = importMapText(exported.text) as { layers: Array<{ type: string }> };
    expect(again.layers.map((layer) => layer.type)).toEqual(['background', 'collision']);
  });

  it('preserves indented enemy comments when normalizing', () => {
    const text = readFileSync(new URL('../../../tests/fixtures/flare-enemies/indented_comments.txt', import.meta.url), 'utf8');
    const normalized = normalizeEnemyText(text);
    expect(normalized.text).toBe(text);
    expect(normalized.warnings).toEqual([]);
  });

  it('writes powers/effects.txt, item types, qualities and sets', () => {
    const effect = exportEffectFile([{ id: 'burn', type: 'damage', name: 'Burn', can_stack: true, max_stacks: 3 }]);
    expect(effect).toBe(fixture('burn.effect.txt'));
    expect(validateText('effects', effect, 'powers/effects.txt')).toEqual([]);

    const types = exportItemTypesFile({ sortOrder: 'consumable,gem', types: [{ id: 'gem', name: 'Gem', auto_pickup: true }] });
    expect(types).toBe(fixture('gem.types.txt'));
    expect(validateText('item_types', types, 'items/types.txt')).toEqual([]);

    const qualities = exportItemQualitiesFile({ sortOrder: 'normal,magic', qualities: [{ id: 'magic', name: 'Magic', color: '80,80,255' }] });
    expect(qualities).toBe(fixture('magic.qualities.txt'));
    expect(validateText('items', qualities, 'items/qualities.txt')).toEqual([]);

    const sets = exportItemSetsFile([{ id: 1, name: 'Twin Blades', items: 'sword,dagger', color: '255,255,255', bonus: ['2,dmg,5'], bonus_power_level: ['2,12,1'] }]);
    expect(sets).toBe(fixture('twin_blades.sets.txt'));
    expect(validateText('item_sets', sets, 'items/sets.txt')).toEqual([]);
  });

  it('keeps an existing power block when appending another', () => {
    const merged = mergePowerText('# authored\nAPPEND\n\n[power]\nid=1\nname=Old\ncustom_note=keep\n', [{ id: '2', name: 'New', type: 'fixed' }]);
    expect(merged).toContain('custom_note=keep');
    expect(merged).toContain('id=2');
    expect(merged).toContain('name=New');
    expect(merged.startsWith('APPEND')).toBe(false);
    expect(merged).toContain('APPEND');
  });

  it('leaves a power file byte-identical when the form values did not change', () => {
    const quest = readFileSync(new URL('../../../tests/fixtures/flare-powers/quest.txt', import.meta.url), 'utf8');
    expect(mergePowerText(quest, importPowerText(quest))).toBe(quest);
    expect(mergePowerText(quest, [{ id: '238', name: 'Sacrifice', type: 'fixed', speed: '' }])).toBe(quest);
    const renamed = mergePowerText(quest, [{ id: '238', name: 'Offering' }]);
    expect(renamed).toContain('name=Offering');
    expect(renamed).toContain('post_effect=hp_regen,200,0');
    expect(renamed).toContain('post_effect=mp_regen,20,0');
    expect(renamed).toContain('post_effect=sacrifice_icon,0,0');

    const powers = readFileSync(new URL('../../../tests/fixtures/flare-powers/powers.txt', import.meta.url), 'utf8');
    expect(mergePowerText(powers, importPowerText(powers))).toBe(powers);
    expect(mergePowerText(powers, [{ id: '501', name: 'Turn Invisible', type: 'fixed', speed: '' }])).toBe(powers);
    expect(powers.startsWith('APPEND')).toBe(false);

    const effects = readFileSync(new URL('../../../tests/fixtures/flare-powers/effects.txt', import.meta.url), 'utf8');
    expect(mergeEffectText(effects, importEffectText(effects))).toBe(effects);
  });

  it('does not prepend APPEND when adding a power to a file that lacks it', () => {
    const existing = '# authored\n\n[power]\nid=1\nname=Old\ncustom_note=keep\n';
    const merged = mergePowerText(existing, [{ id: '2', name: 'New', type: 'fixed' }]);
    expect(merged.startsWith('APPEND')).toBe(false);
    expect(merged).not.toContain('APPEND');
    expect(merged).toContain('custom_note=keep');
    expect(merged).toContain('id=2');
  });

  it('round-trips a sectionless engine file without inventing a section', () => {
    const original = fixture('playtest.engine.txt');
    expect(exportEngineText(importEngineText(original))).toBe(original);
    expect(exportEngineText(importEngineText(original))).not.toContain('[]');
  });

  it('writes cutscene, language pot, parallax, fog and procgen files', () => {
    const cutscene = exportCutsceneFile({
      caption_margins: '10,10',
      music: 'music/intro.ogg',
      scenes: [{ caption: 'Hello', image: 'images/intro.png,2', pause: '2s' }],
      vscroll: [{ text: 'The end', image: 'images/credits.png', separator: 8 }],
    });
    expect(cutscene).toBe(fixture('intro.cutscene.txt'));
    expect(validateText('cutscenes', cutscene)).toEqual([]);

    expect(exportLanguagePot(['Find the Key', 'Find the cellar key.', 'Find the Key'])).toBe(fixture('project.pot'));

    const parallax = exportParallaxFile([{ image: 'images/sky.png', speed: '0.2', map_layer: 'background' }]);
    expect(parallax).toBe(fixture('sky.parallax.txt'));
    expect(validateText('parallax', parallax)).toEqual([]);

    const fog = exportFogMask({
      radius: 4,
      bits_per_tile: 4,
      bits: ['BIT_0,0', 'BIT_N,1'],
      tiles: ['ALL,BIT_0,BIT_N'],
      data: 'ALL,ALL\nALL,ALL',
    });
    expect(fog).toBe(fixture('mask.fow.txt'));
    expect(validateText('fog', fog)).toEqual([]);

    const rules = exportProcgenRules({
      doors_max: 3,
      main_path_length_min: 4,
      main_path_length_max: 8,
      chunks: ['maps/chunks/start.txt', 'maps/chunks/hall.txt'],
    });
    expect(rules).toBe(fixture('dungeon.procgen.txt'));
    expect(validateText('procgen', rules)).toEqual([]);
  });

  it('writes fog of war keys on the map header', () => {
    const exported = exportMapText({ width: 1, height: 1, heroX: 0, heroY: 0, fogofwar: 1, save_fogofwar: true, layers: [] });
    expect(exported.text).toContain('fogofwar=1');
    expect(exported.text).toContain('save_fogofwar=true');
    expect(exported.errors).toEqual([]);
  });
});

describe('status cross-reference and tile paste', () => {
  it('lists who sets and who reads a status', () => {
    const index = collectStatusReferences([
      { source: 'quest:key', value: { complete_status: 'key_found', requires_status: 'talked_to_guard' } },
      { source: 'event:door', value: { set_status: 'door_open', requires_status: 'key_found' } },
    ]);
    expect(index.key_found.setBy).toEqual(['quest:key']);
    expect(index.key_found.readBy).toEqual(['event:door']);
    expect(index.talked_to_guard.readBy).toEqual(['quest:key']);
    expect(index.door_open.setBy).toEqual(['event:door']);
  });

  it('pastes a copied tile region onto another origin', () => {
    const clipboard = clipboardFromTiles([
      { x: 2, y: 1, gid: 4, tilesetKey: 'ground.png' },
      { x: 3, y: 1, gid: 5, tilesetKey: null },
    ]);
    expect(clipboard).not.toBeNull();
    const pasted = pasteTileGrid([0, 0, 0, 0, 0, 0], 3, 2, clipboard!, 0, 0);
    expect(pasted.data).toEqual([4, 5, 0, 0, 0, 0]);
    expect(pasted.tilesetWrites).toEqual([
      { index: 0, key: 'ground.png' },
      { index: 1, key: null },
    ]);
  });
});
