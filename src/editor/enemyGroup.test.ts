import { describe, expect, it } from 'vitest';
import { clampEnemyChance, formatEnemyIntRange, parseEnemyIntRange } from './enemyGroup';

describe('enemy group fields', () => {
  it('parses a single number or a min,max range', () => {
    expect(parseEnemyIntRange('5')).toEqual({ min: 5, max: 5 });
    expect(parseEnemyIntRange('2, 6')).toEqual({ min: 2, max: 6 });
    expect(parseEnemyIntRange('6,2')).toEqual({ min: 6, max: 6 });
  });

  it('rejects empty, fractional and non-numeric ranges', () => {
    expect(parseEnemyIntRange('')).toBeNull();
    expect(parseEnemyIntRange('2.5')).toBeNull();
    expect(parseEnemyIntRange('a,b')).toBeNull();
  });

  it('formats ranges canonically', () => {
    expect(formatEnemyIntRange('3')).toBe('3');
    expect(formatEnemyIntRange(' 2 , 5 ')).toBe('2,5');
    expect(formatEnemyIntRange('5,2')).toBe('5');
    expect(formatEnemyIntRange('nope')).toBeNull();
  });

  it('clamps spawn chance to 0-100 and keeps a blank input blank', () => {
    expect(clampEnemyChance('150')).toBe('100');
    expect(clampEnemyChance('-5')).toBe('0');
    expect(clampEnemyChance('12.5')).toBe('12.5');
    expect(clampEnemyChance('')).toBe('');
    expect(clampEnemyChance('nope')).toBe('nope');
  });
});
