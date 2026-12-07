import { describe, expect, it } from 'vitest';
import {
  presetIdentityKey,
  presetMatchesObject,
  removePresetFromMapJson,
  removePresetFromMapText,
} from './presetDeletion';

const MAP = `[header]
width=6
height=6
tileset=tilesetdefs/tileset_test.txt
hero_pos=0,0

[npc]
filename=npcs/guard.txt
location=1,1,1,1

[npc]
filename=npcs/merchant.txt
location=2,2,1,1
`;

describe('preset identity keys', () => {
  it('normalizes NPC file references', () => {
    expect(presetIdentityKey('npc', 'content/NPCs/Guard.txt')).toBe('npcs/guard.txt');
    expect(presetIdentityKey('npc', 'guard')).toBe('npcs/guard.txt');
  });

  it('normalizes enemy categories and files', () => {
    expect(presetIdentityKey('enemy', 'Goblin')).toBe('enemies/goblin.txt');
    expect(presetIdentityKey('enemy', 'enemies/Goblin.txt')).toBe('enemies/goblin.txt');
  });

  it('normalizes event script paths', () => {
    expect(presetIdentityKey('event', 'quest.txt')).toBe('scripts/quest.txt');
    expect(presetIdentityKey('event', 'scripts/Quest.txt')).toBe('scripts/quest.txt');
  });
});

describe('removePresetFromMapText', () => {
  it('removes only the matching [npc] section', () => {
    const result = removePresetFromMapText(MAP, 'npc', 'npcs/guard.txt');
    expect(result.removed).toBe(1);
    expect(result.text).not.toContain('filename=npcs/guard.txt');
    expect(result.text).toContain('filename=npcs/merchant.txt');
    expect(result.text).toContain('[header]');
  });

  it('matches case and content/ prefixes', () => {
    const result = removePresetFromMapText(MAP, 'npc', 'content/NPCs/Guard.txt');
    expect(result.removed).toBe(1);
    expect(result.text).not.toContain('npcs/guard.txt');
  });

  it('leaves unrelated maps untouched', () => {
    const result = removePresetFromMapText(MAP, 'npc', 'npcs/other.txt');
    expect(result.removed).toBe(0);
    expect(result.text).toBe(MAP);
  });

  it('drops the studio instance metadata entry for the preset', () => {
    const meta = `# studio-instances:${JSON.stringify({
      version: 1,
      entries: [
        { id: 'a', type: 'npc', preset: 'npcs/guard.txt', presetId: 'one', name: 'Guard' },
        { id: 'b', type: 'npc', preset: 'npcs/merchant.txt', presetId: 'two', name: 'Merchant' },
      ],
    })}`;
    const result = removePresetFromMapText(`${meta}\n${MAP}`, 'npc', 'npcs/guard.txt');
    expect(result.removed).toBe(1);
    expect(result.text).not.toContain('"preset":"npcs/guard.txt"');
    expect(result.text).toContain('"preset":"npcs/merchant.txt"');
  });

  it('removes an event script section and keeps other events', () => {
    const events = `[header]
width=4
height=4

[event]
script=scripts/quest.txt
location=1,1,1,1

[event]
script=scripts/shop.txt
location=2,2,1,1
`;
    const result = removePresetFromMapText(events, 'event', 'scripts/quest.txt');
    expect(result.removed).toBe(1);
    expect(result.text).not.toContain('scripts/quest.txt');
    expect(result.text).toContain('scripts/shop.txt');
  });
});

describe('removePresetFromMapJson', () => {
  const json = JSON.stringify(
    {
      name: 'Map',
      objects: [
        { id: 1, type: 'enemy', name: 'Goblin', properties: { category: 'goblin' } },
        { id: 2, type: 'enemy', name: 'Goblin Chief', properties: { category: 'goblin_chief' } },
        { id: 3, type: 'npc', name: 'Guard', properties: { npcFilename: 'npcs/guard.txt' } },
      ],
    },
    null,
    2,
  );

  it('removes every enemy object using the category', () => {
    const result = removePresetFromMapJson(json, 'enemy', 'Goblin');
    expect(result.removed).toBe(1);
    const parsed = JSON.parse(result.text) as { objects: Array<{ name: string }> };
    expect(parsed.objects.map((object) => object.name)).toEqual(['Goblin Chief', 'Guard']);
  });

  it('removes NPC objects by filename', () => {
    const result = removePresetFromMapJson(json, 'npc', 'npcs/guard.txt');
    expect(result.removed).toBe(1);
    expect(result.text).not.toContain('npcs/guard.txt');
  });

  it('leaves unrelated presets alone', () => {
    const result = removePresetFromMapJson(json, 'enemy', 'enemies/orc.txt');
    expect(result.removed).toBe(0);
    expect(result.text).toBe(json);
  });

  it('rejects malformed JSON without throwing', () => {
    expect(removePresetFromMapJson('{oops', 'npc', 'npcs/guard.txt')).toEqual({
      text: '{oops',
      removed: 0,
    });
  });
});

describe('presetMatchesObject', () => {
  it('matches an NPC by its placement filename', () => {
    const object = { type: 'npc', name: 'Guard', properties: { npcFilename: 'npcs/Guard.txt' } };
    expect(presetMatchesObject('npc', object, 'npcs/guard.txt')).toBe(true);
  });

  it('matches an enemy by filename when it has no category', () => {
    const object = { type: 'enemy', name: 'Goblin', properties: { enemyFilename: 'enemies/goblin.txt' } };
    expect(presetMatchesObject('enemy', object, 'Goblin')).toBe(true);
  });

  it('does not match another object type', () => {
    const object = { type: 'npc', name: 'Guard', properties: { npcFilename: 'npcs/guard.txt' } };
    expect(presetMatchesObject('event', object, 'scripts/quest.txt')).toBe(false);
  });
});
