import { describe, expect, it } from 'vitest';
import {
  classOptions,
  effectOptions,
  fileOptions,
  itemOptions,
  itemId,
  statOptions,
  statusOptions,
  withItemId,
} from './npcPropertyValues';

describe('npcPropertyValues', () => {
  it('labels statuses and keeps their source as the hint', () => {
    expect(statusOptions([{ value: 'quest_started', label: 'quest_started: set by event' }])).toEqual([
      { value: 'quest_started', label: 'quest_started', hint: 'quest_started: set by event' },
    ]);
  });

  it('skips loot groups and preserves an item quantity suffix', () => {
    expect(itemOptions([
      { id: 42, name: 'Potion', category: 'Consumable' },
      { id: 9, name: 'Drop table', role: 'loot_groups' },
    ])).toEqual([{ value: '42', label: 'Potion', hint: '42 · Consumable' }]);
    expect(itemId('42:3')).toBe('42');
    expect(withItemId('42:3', '7')).toBe('7:3');
    expect(withItemId('42', '7')).toBe('7');
  });

  it('reads class names from a classes file', () => {
    expect(classOptions('[class]\nname=Brute\n')).toEqual([{ value: 'Brute', label: 'Brute' }]);
  });

  it('lists files by stem and keeps the path as the hint', () => {
    expect(fileOptions(['soundfx/a.ogg', 'soundfx/a.ogg', 'soundfx/b.ogg'])).toEqual([
      { value: 'soundfx/a.ogg', label: 'a', hint: 'soundfx/a.ogg' },
      { value: 'soundfx/b.ogg', label: 'b', hint: 'soundfx/b.ogg' },
    ]);
  });

  it('reads effect ids only from [effect] sections', () => {
    expect(effectOptions('[effect]\nid=burn\n[animation]\nid=not_an_effect\n')).toEqual([
      { value: 'burn', label: 'burn', hint: 'effect' },
    ]);
  });

  it('combines core stat keys with project stats', () => {
    const values = statOptions('stat=hp,10\nstat=luck,2').map((option) => option.value);
    expect(values).toContain('luck');
    expect(values).toContain('hp');
  });
});
