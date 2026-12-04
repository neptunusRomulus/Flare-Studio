import { describe, expect, it } from 'vitest';
import { renameDefinitionName, uniquePresetName } from './actorUnique';

describe('unique preset helpers', () => {
  it('suggests a readable unique name and avoids existing names', () => {
    expect(uniquePresetName('Goblin', [])).toBe('Goblin Unique');
    expect(uniquePresetName('Goblin', ['Goblin Unique'])).toBe('Goblin Unique 2');
    expect(uniquePresetName('Goblin Unique', ['Goblin Unique'])).toBe('Goblin Unique 2');
  });

  it('renames the name key in a definition without touching other keys', () => {
    expect(renameDefinitionName('name=Goblin\nlevel=2\n', 'Goblin Unique'))
      .toBe('name=Goblin Unique\nlevel=2\n');
  });

  it('adds a name key when the definition inherits it from an include', () => {
    expect(renameDefinitionName('INCLUDE enemies/base/goblin.txt\nlevel=2\n', 'Goblin Unique'))
      .toBe('name=Goblin Unique\nINCLUDE enemies/base/goblin.txt\nlevel=2\n');
  });
});
