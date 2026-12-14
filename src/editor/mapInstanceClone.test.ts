import { describe, expect, it } from 'vitest';
import { appendMapInstanceToText, mapInstanceRecord } from './mapInstanceClone';
import { importMapText } from '@/adapters/flare/flareAdapter.cjs';
import type { MapObject } from '@/types';

const MAP = `[header]
width=4
height=4
tileset=tilesetdefs/tileset_test.txt
hero_pos=0,0

[layer]
type=background
format=dec
data=
1,1,1,1
1,1,1,1
1,1,1,1
1,1,1,1
`;

const obj = (over: Partial<MapObject>): MapObject => ({
  id: 1,
  name: 'Guard',
  type: 'npc',
  x: 1,
  y: 1,
  width: 1,
  height: 1,
  properties: { npcFilename: 'npcs/guard.txt' },
  ...over,
});

describe('map instance cloning', () => {
  it('writes only map keys for an NPC instance', () => {
    const record = mapInstanceRecord(obj({ properties: { npcFilename: 'npcs/guard.txt', direction: '2', waypoints: '1,1\n2,2', portrait: 'x.png' } }), 2, 3);
    expect(record).toMatchObject({ location: '2,3,1,1', filename: 'npcs/guard.txt', direction: '2', waypoints: '1,1,2,2' });
    expect(record.portrait).toBeUndefined();
  });

  it('keeps the placement direction as the map facing', () => {
    const record = mapInstanceRecord(obj({ properties: { npcFilename: 'npcs/guard.txt', direction: '5' } }), 2, 3);
    expect(record.direction).toBe('5');
  });

  it('prefers direction over legacy map_direction', () => {
    const record = mapInstanceRecord(obj({ properties: { npcFilename: 'npcs/guard.txt', map_direction: '3', direction: '5' } }), 2, 3);
    expect(record.direction).toBe('5');
  });

  it('promotes a legacy map_direction when direction is absent', () => {
    const record = mapInstanceRecord(obj({ properties: { npcFilename: 'npcs/guard.txt', map_direction: '3' } }), 2, 3);
    expect(record.direction).toBe('3');
  });

  it('appends an event instance without touching existing text', () => {
    const text = appendMapInstanceToText(MAP, obj({ type: 'event', name: 'Gate', properties: { script: 'scripts/gate.txt', activate: 'on_trigger', hotspot: 'location' } }), 2, 0);
    expect(text.startsWith(MAP.trimEnd())).toBe(true);
    const parsed = importMapText(text) as { events: Array<Record<string, unknown>> };
    expect(parsed.events).toHaveLength(1);
    expect(parsed.events[0]).toMatchObject({ script: 'scripts/gate.txt', location: '2,0,1,1', activate: 'on_trigger' });
  });

  it('keeps inline action keys when a legacy event has no script', () => {
    const record = mapInstanceRecord(obj({ type: 'event', properties: { activate: 'on_interact', msg: 'Hello' } }), 1, 2);
    expect(record).toMatchObject({ location: '1,2,1,1', activate: 'on_interact', msg: 'Hello' });
  });

  it('uses map_level for an enemy clone', () => {
    const text = appendMapInstanceToText(MAP, obj({ type: 'enemy', name: 'Goblin', category: 'goblin', level: 1, properties: { map_level: '5' } }), 3, 2);
    const parsed = importMapText(text) as { enemies: Array<Record<string, unknown>> };
    expect(parsed.enemies).toHaveLength(1);
    expect(parsed.enemies[0]).toMatchObject({ category: 'goblin', level: '5', location: '3,2,1,1', number: '1' });
  });

  it('clones an enemy group with its ranges, chance and category override', () => {
    const record = mapInstanceRecord(obj({
      type: 'enemy',
      name: 'Goblin',
      category: 'goblin',
      level: 1,
      number: 1,
      properties: {
        enemyFilename: 'enemies/goblin.txt',
        map_level: '3,7',
        number: '2,5',
        chance: '25',
        category: 'beast',
      },
    }), 3, 2);
    expect(record).toMatchObject({
      location: '3,2,1,1',
      level: '3,7',
      number: '2,5',
      chance: '25',
      category: 'beast',
    });
  });
});
