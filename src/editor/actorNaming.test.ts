import { describe, expect, it } from 'vitest';
import { defaultActorName, displayActorName, isGeneratedActorName } from './actorNaming';

const objects = (...names: string[]) => names.map((name, index) => ({ name, id: index + 1 }));

describe('actor naming', () => {
  it('names blank actors instead of exposing tile coordinates', () => {
    expect(defaultActorName('npc', [])).toBe('New NPC');
    expect(defaultActorName('enemy', [])).toBe('New Enemy');
    expect(defaultActorName('event', [])).toBe('New Event');
  });

  it('keeps default names unique on one map', () => {
    expect(defaultActorName('npc', objects('Guard', 'New NPC'))).toBe('New NPC 2');
    expect(defaultActorName('npc', objects('New NPC', 'New NPC 2'))).toBe('New NPC 3');
    expect(defaultActorName('npc', objects('new npc 2'))).toBe('New NPC');
  });

  it('recognizes placeholder names written by older versions', () => {
    expect(isGeneratedActorName('npc_9_9')).toBe(true);
    expect(isGeneratedActorName('npc_12')).toBe(true);
    expect(isGeneratedActorName('enemy_3_4')).toBe(true);
    expect(isGeneratedActorName('event_0_1')).toBe(true);
    expect(isGeneratedActorName('npc_guard')).toBe(false);
    expect(isGeneratedActorName('Guard')).toBe(false);
  });

  it('humanizes existing placeholder rows without rewriting the file', () => {
    expect(
      displayActorName({ id: 5, name: 'npc_9_9', type: 'npc', x: 9, y: 9 }),
    ).toBe('New NPC (9, 9)');
    expect(
      displayActorName({ id: 7, name: 'npc_12', type: 'npc', x: -1, y: -1 }),
    ).toBe('New NPC #7');
    expect(
      displayActorName({ id: 3, name: 'enemy_4_6', type: 'enemy', x: 4, y: 6 }),
    ).toBe('New Enemy (4, 6)');
    expect(
      displayActorName({ id: 9, name: 'Guard', type: 'npc', x: 2, y: 2 }),
    ).toBe('Guard');
    expect(
      displayActorName({ id: 10, name: '', type: 'npc', x: 2, y: 2 }),
    ).toBe('New NPC #10');
  });
});
