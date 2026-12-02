import { describe, expect, it } from 'vitest';
import {
  fileOptions,
  mapOptionsFromProject,
  parseIntermapValue,
  serializeIntermapValue,
} from '@/editor/eventComponentValues';

describe('event component values', () => {
  it('turns project map files into engine map links, without duplicates', () => {
    const options = mapOptionsFromProject(['Cave.json', 'cave.txt', 'Town.txt']);
    expect(options.map((option) => option.value)).toEqual(['maps/Cave.txt', 'maps/Town.txt']);
    expect(options[0].label).toBe('Cave');
  });

  it('parses and serializes a map link, keeping optional x, y and spawn', () => {
    expect(parseIntermapValue('maps/Cave.txt,4,5,spawn_a')).toEqual({
      map: 'maps/Cave.txt',
      x: '4',
      y: '5',
      spawn: 'spawn_a',
    });
    expect(serializeIntermapValue({ map: 'maps/Cave.txt', x: '', y: '', spawn: '' })).toBe('maps/Cave.txt');
    expect(serializeIntermapValue({ map: 'maps/Cave.txt', x: '4', y: '', spawn: '' })).toBe('maps/Cave.txt,4,0');
    expect(serializeIntermapValue({ map: 'maps/Cave.txt', x: '', y: '', spawn: 'spawn_a' })).toBe('maps/Cave.txt,0,0,spawn_a');
  });

  it('labels project files by their stem and keeps the full path as a hint', () => {
    expect(fileOptions(['scripts/b.txt', 'scripts/a.txt'])).toEqual([
      { value: 'scripts/a.txt', label: 'a', hint: 'scripts/a.txt' },
      { value: 'scripts/b.txt', label: 'b', hint: 'scripts/b.txt' },
    ]);
  });
});
