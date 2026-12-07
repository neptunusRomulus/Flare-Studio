import { describe, expect, it } from 'vitest';
import { presetDefaultsForNewInstance } from './actorInstanceDefaults';
import type { MapObject } from '@/types';

function actor(overrides: Partial<MapObject>): MapObject {
  return {
    id: 7,
    name: 'Guard',
    type: 'npc',
    x: 3,
    y: 3,
    width: 1,
    height: 1,
    properties: {},
    ...overrides,
  };
}

describe('presetDefaultsForNewInstance', () => {
  it('drops NPC placement overrides but keeps the preset reference', () => {
    const source = actor({
      properties: {
        npcFilename: 'npcs/guard.txt',
        direction: '4',
        waypoints: '1,1\n2,2',
        wander_radius: '2',
        requires_item: 'key',
        talker: 'true',
      },
    });
    const result = presetDefaultsForNewInstance(source);
    expect(result.properties).toMatchObject({ npcFilename: 'npcs/guard.txt', talker: 'true' });
    expect(result.properties).not.toHaveProperty('direction');
    expect(result.properties).not.toHaveProperty('map_direction');
    expect(result.properties).not.toHaveProperty('waypoints');
    expect(result.properties).not.toHaveProperty('wander_radius');
    expect(result.properties).not.toHaveProperty('requires_item');
    expect(result).not.toHaveProperty('id');
    expect(result).not.toHaveProperty('x');
    expect(result).not.toHaveProperty('y');
  });

  it('starts an enemy placement as a single enemy with no instance overrides', () => {
    const source = actor({
      type: 'enemy',
      category: 'goblin',
      level: 5,
      number: 4,
      wander_radius: 3,
      properties: {
        enemyFilename: 'enemies/goblin.txt',
        direction: '2',
        map_level: '8',
        requires_level: '3',
      },
    });
    const result = presetDefaultsForNewInstance(source);
    expect(result.number).toBe(1);
    expect(result.width).toBe(1);
    expect(result.height).toBe(1);
    expect(result.level).toBe(5);
    expect(result.category).toBe('goblin');
    expect(result.properties).toMatchObject({ enemyFilename: 'enemies/goblin.txt' });
    expect(result.properties).not.toHaveProperty('direction');
    expect(result.properties).not.toHaveProperty('map_level');
    expect(result.properties).not.toHaveProperty('requires_level');
    expect(result).not.toHaveProperty('wander_radius');
  });
});
