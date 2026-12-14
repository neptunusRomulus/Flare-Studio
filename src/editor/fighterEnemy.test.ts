import { describe, expect, it } from 'vitest';
import { convertNpcPlacementsInText, slugify } from './fighterEnemy';

describe('make it enemy', () => {
  it('rewrites only placements of that NPC', () => {
    const text = [
      'npc=old-man,10,12',
      'npc=old-man-2,1,1',
      'npc=guard,3,4',
      'enemy=old-man,9,9',
    ].join('\n');
    const next = convertNpcPlacementsInText(text, 'npcs/old-man.txt', 'old-man');
    expect(next.converted).toBe(1);
    expect(next.text).toContain('enemy=old-man,10,12');
    expect(next.text).toContain('npc=old-man-2,1,1');
    expect(next.text).toContain('npc=guard,3,4');
    expect(next.text).toContain('enemy=old-man,9,9');
  });

  it('builds readable ids', () => {
    expect(slugify('Old Man')).toBe('old-man');
    expect(slugify('  ')).toBe('fighter');
  });
});
