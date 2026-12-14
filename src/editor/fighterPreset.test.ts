import { describe, expect, it } from 'vitest';
import type { DialogueTree } from './dialogueTypes';
import {
  fighterEnemyText,
  fighterNpcStatsProp,
  fighterWarnings,
  hasAttackAnimation,
  parseFighterPreset,
  statsFromNpcSection,
} from './fighterPreset';

describe('fighter preset', () => {
  it('round-trips the Studio-only file and rejects junk', () => {
    const preset = parseFighterPreset(JSON.stringify({
      id: 'fighter-1',
      npcPresetId: 'npc-1',
      npcPath: 'npcs/old-man.txt',
      canJoinParty: true,
      stats: [{ key: 'level', value: '3' }, { key: 'power', value: 'fireball,100' }],
    }));
    expect(preset).toMatchObject({
      id: 'fighter-1',
      npcPresetId: 'npc-1',
      npcPath: 'npcs/old-man.txt',
      canJoinParty: true,
      stats: [{ key: 'level', value: '3' }, { key: 'power', value: 'fireball,100' }],
    });
    expect(parseFighterPreset('{nope')).toBeNull();
  });

  it('reads and writes the NPC section property', () => {
    const prop = fighterNpcStatsProp([{ key: 'level', value: '2' }, { key: 'stat', value: 'hp,20' }]);
    expect(statsFromNpcSection(prop)).toEqual([
      { key: 'level', value: '2' },
      { key: 'stat', value: 'hp,20' },
    ]);
    expect(statsFromNpcSection('not json')).toEqual([]);
  });

  it('generates an enemy file with one name line and a stats section', () => {
    const text = fighterEnemyText('Old Man', [
      { key: 'name', value: 'wrong' },
      { key: 'level', value: '4' },
      { key: 'power', value: 'slash,100' },
    ]);
    expect(text).toContain('name=Old Man');
    expect(text.match(/^name=/gm)).toHaveLength(1);
    expect(text).toContain('[stats]');
    expect(text).toContain('level=4');
  });

  it('warns only when an attack animation or an offensive power is missing', () => {
    expect(hasAttackAnimation('[stance]\nframe=0,0,0,0,0,64,64,0\n')).toBe(false);
    expect(hasAttackAnimation('[swing]\nframe=0,0,0,0,0,64,64,0\n')).toBe(true);
    const stats = [{ key: 'power', value: 'slash,100' }];
    expect(fighterWarnings(stats, '[swing]')).toEqual([]);
    expect(fighterWarnings([], '[stance]')).toEqual(['No attack animation', 'No offensive power']);
  });
});
