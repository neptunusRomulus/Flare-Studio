import { describe, expect, it } from 'vitest';
import { SPAWN_LEVEL_MODES, formatSpawnLevel, parseSpawnLevel } from './enemySpawnConditions';

describe('spawn level', () => {
  it('lists every mode the engine accepts', () => {
    expect(SPAWN_LEVEL_MODES.map((mode) => mode.value)).toEqual([
      'default', 'fixed', 'source_level', 'source_stat', 'hero_level', 'hero_stat',
    ]);
  });

  it('parses level and stat forms with their multiplier and stat id', () => {
    expect(parseSpawnLevel('default')).toEqual({ mode: 'default', amount: '', stat: '' });
    expect(parseSpawnLevel('fixed,5')).toEqual({ mode: 'fixed', amount: '5', stat: '' });
    expect(parseSpawnLevel('source_level,1.5')).toEqual({ mode: 'source_level', amount: '1.5', stat: '' });
    expect(parseSpawnLevel('hero_level,2')).toEqual({ mode: 'hero_level', amount: '2', stat: '' });
    expect(parseSpawnLevel('source_stat,2.5,physical')).toEqual({ mode: 'source_stat', amount: '2.5', stat: 'physical' });
    expect(parseSpawnLevel('hero_stat,3,mental')).toEqual({ mode: 'hero_stat', amount: '3', stat: 'mental' });
  });

  it('treats an unknown or legacy mode as the engine default', () => {
    expect(parseSpawnLevel('')).toEqual({ mode: 'default', amount: '', stat: '' });
    expect(parseSpawnLevel('stat,1,physical')).toEqual({ mode: 'default', amount: '', stat: '' });
    expect(parseSpawnLevel('bogus,2')).toEqual({ mode: 'default', amount: '', stat: '' });
  });

  it('formats each mode without adding parameters the engine does not use', () => {
    expect(formatSpawnLevel('default', '2', 'physical')).toBeNull();
    expect(formatSpawnLevel('fixed', '5', '')).toBe('fixed,5');
    expect(formatSpawnLevel('source_level', '1.5', '')).toBe('source_level,1.5');
    expect(formatSpawnLevel('hero_level', '2', '')).toBe('hero_level,2');
    expect(formatSpawnLevel('source_stat', '2.5', 'physical')).toBe('source_stat,2.5,physical');
    expect(formatSpawnLevel('hero_stat', '3', 'mental')).toBe('hero_stat,3,mental');
  });
});
