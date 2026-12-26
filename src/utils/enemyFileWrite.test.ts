import { describe, expect, it } from 'vitest';
import type { MapObject } from '@/types';
import { enemyFileTextFromObject, enemyRelPath } from './enemyFileWrite';

const enemy = (properties: Record<string, string>, extra: Partial<MapObject> = {}): MapObject => ({
  id: 3,
  name: 'TESTEnemy',
  type: 'enemy',
  x: 4,
  y: 4,
  width: 1,
  height: 1,
  properties,
  ...extra,
});

describe('enemyFileTextFromObject', () => {
  it('writes loot and name into a new enemies/*.txt', () => {
    const { text } = enemyFileTextFromObject(enemy({ loot: '1,fixed' }));
    expect(text).toContain('name=TESTEnemy');
    expect(text).toContain('loot=1,fixed');
  });

  it('updates loot in an existing file without dropping INCLUDE', () => {
    const existing = 'INCLUDE enemies/base/goblin.txt\nname=Old\nloot=2,50\n';
    const { text } = enemyFileTextFromObject(enemy({ loot: '1,fixed', include: 'enemies/base/goblin.txt' }), existing);
    expect(text).toContain('INCLUDE enemies/base/goblin.txt');
    expect(text).toContain('loot=1,fixed');
    expect(text).not.toContain('loot=2,50');
  });

  it('writes the advanced level-up and step-sound stat keys', () => {
    const { text } = enemyFileTextFromObject(enemy({
      levelup_restore_hp: 'false', levelup_restore_mp: 'true',
      max_points_per_stat: '8', power_points_per_level: '3',
      stat_points_per_level: '2', sfx_step: 'stone',
    }));
    for (const line of [
      'levelup_restore_hp=false', 'levelup_restore_mp=true',
      'max_points_per_stat=8', 'power_points_per_level=3',
      'stat_points_per_level=2', 'sfx_step=stone',
    ]) expect(text).toContain(line);
  });

  it('keeps map spawn conditions out of the enemy file', () => {
    const { text } = enemyFileTextFromObject(enemy({
      loot: '1,fixed',
      requires_status: 'quest_started',
      requires_level: '5',
      invincible_requires_status: 'boss_phase',
      spawn_level: 'fixed,3',
    }));
    expect(text).toContain('loot=1,fixed');
    expect(text).not.toContain('requires_status=');
    expect(text).not.toContain('requires_level=');
    expect(text).not.toContain('invincible_requires_status=');
    expect(text).not.toContain('spawn_level=');
  });

  it('keeps map placement keys out of the enemy file', () => {
    const { text } = enemyFileTextFromObject(enemy({
      loot: '1,fixed',
      number: '3',
      location: '4,4,2,2',
      chance: '50',
      direction: '2',
      waypoints: '1,1;2,2',
      wander_radius: '4',
      map_level: '7',
    }));
    expect(text).toContain('loot=1,fixed');
    for (const key of ['number', 'location', 'chance', 'direction', 'waypoints', 'wander_radius', 'map_level']) {
      expect(text).not.toContain(`${key}=`);
    }
  });

  it('gives a new definition a level and keeps an existing definition level', () => {
    const newFile = enemyFileTextFromObject(enemy({ loot: '1,fixed' }, { level: 12, number: 4 })).text;
    expect(newFile).toContain('loot=1,fixed');
    expect(newFile).toContain('level=1');
    expect(newFile).not.toContain('level=12');
    expect(newFile).not.toContain('number=');

    const existing = 'name=Old\nlevel=5\nloot=2,50\n';
    const { text } = enemyFileTextFromObject(enemy({ loot: '1,fixed' }, { level: 12, number: 4 }), existing);
    expect(text).toContain('level=5');
    expect(text).not.toContain('level=12');
    expect(text).toContain('loot=1,fixed');
  });

  it('keeps a subfolder in the relative path', () => {
    expect(enemyRelPath(enemy({ enemyFilename: 'enemies/base/antlion.txt' }))).toBe('enemies/base/antlion.txt');
    expect(enemyRelPath(enemy({ sourcePath: 'enemies/testenemy.txt' }))).toBe('enemies/testenemy.txt');
  });
});
