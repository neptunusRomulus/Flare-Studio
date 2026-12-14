import { describe, expect, it } from 'vitest';
import type { DialogueTree } from './dialogueTypes';
import { ensurePartyTopics, partyTopicsEnabled, removePartyTopics } from './partyJoin';

let n = 0;
const id = () => `id-${++n}`;

const existing = (): DialogueTree => ({
  id: 'hello', dialogueId: 'hello', topic: 'Hello', responseOnly: false,
  responses: [], requirements: [], dialogues: [{ id: 'l1', speaker: 'npc', text: 'Hi.' }],
  rewards: [], worldEffects: [],
});

describe('party topics', () => {
  it('adds editable join and leave topics with take_a_party', () => {
    const trees = ensurePartyTopics([existing()], id);
    const join = trees.find((tree) => tree.id === 'studio_join_party')!;
    const leave = trees.find((tree) => tree.id === 'studio_leave_party')!;
    expect(join.topic).toBe('Join My Party');
    expect(join.passthrough).toContainEqual({ key: 'take_a_party', value: 'true' });
    expect(leave.passthrough).toContainEqual({ key: 'take_a_party', value: 'false' });
    expect(partyTopicsEnabled(trees)).toBe(true);
  });

  it('keeps existing topics when enabled twice', () => {
    const once = ensurePartyTopics([existing()], id);
    expect(ensurePartyTopics(once, id)).toHaveLength(once.length);
  });

  it('removes untouched generated topics on disable', () => {
    const off = removePartyTopics(ensurePartyTopics([existing()], id));
    expect(off.map((tree) => tree.id)).toEqual(['hello']);
    expect(partyTopicsEnabled(off)).toBe(false);
  });

  it('keeps edited text but strips the party action on disable', () => {
    const edited = ensurePartyTopics([existing()], id).map((tree) =>
      tree.id === 'studio_join_party'
        ? { ...tree, dialogues: [{ id: 'x', speaker: 'npc' as const, text: 'Sure, let us go.' }] }
        : tree,
    );
    const off = removePartyTopics(edited);
    const kept = off.find((tree) => tree.id === 'studio_join_party')!;
    expect(kept.dialogues[0].text).toBe('Sure, let us go.');
    expect(kept.passthrough?.some((item) => item.key === 'take_a_party')).toBe(false);
    expect(partyTopicsEnabled(off)).toBe(false);
  });
});
