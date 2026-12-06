import { describe, expect, it } from 'vitest';
import { actorPresetIdentity, enemyPresetIdentity } from './actorPresetIdentity';
import type { MapObject } from '@/types';

const enemy = (props: Record<string, string>): MapObject => ({
  id: 1, name: 'Goblin', type: 'enemy', x: 0, y: 0, width: 1, height: 1,
  category: 'goblin', properties: props,
});

describe('actorPresetIdentity', () => {
  it('prefers the enemy definition file over the display category', () => {
    expect(enemyPresetIdentity(enemy({ enemyFilename: 'enemies/goblin_archer.txt' }))).toBe('enemies/goblin_archer.txt');
    expect(enemyPresetIdentity(enemy({ sourcePath: 'enemies/goblin_archer.txt' }))).toBe('enemies/goblin_archer.txt');
  });

  it('falls back to enemies/<category>.txt', () => {
    expect(enemyPresetIdentity(enemy({}))).toBe('enemies/goblin.txt');
  });

  it('normalizes separators and case', () => {
    expect(actorPresetIdentity(enemy({ enemyFilename: 'Enemies\\Goblin.TXT' }))).toBe('enemies/goblin.txt');
  });
});
