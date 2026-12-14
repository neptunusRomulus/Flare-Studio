/**
 * Ready-made party topics. Flare's `take_a_party` key is dialog-scoped:
 * selecting the topic makes the NPC join (true) or leave (false) the party.
 * The topics stay normal, editable dialogue after creation.
 */
import type { DialogueTree } from './dialogueTypes';

export const JOIN_TOPIC_ID = 'studio_join_party';
export const LEAVE_TOPIC_ID = 'studio_leave_party';

const DEFAULT_JOIN_TOPIC = 'Join My Party';
const DEFAULT_LEAVE_TOPIC = 'Leave My Party';
const DEFAULT_JOIN_LINE = "I'll join you.";
const DEFAULT_LEAVE_LINE = 'I should stay here.';

export type StudioPartyTree = DialogueTree & { studioParty?: 'join' | 'leave' };

function tree(key: string, dialogueId: string, topic: string, line: string, joins: boolean): StudioPartyTree {
  return {
    id: key,
    dialogueId,
    topic,
    responseOnly: false,
    responses: [],
    requirements: [],
    dialogues: [{ id: `${key}_line`, speaker: 'npc', text: line }],
    rewards: [],
    worldEffects: [],
    passthrough: [{ key: 'take_a_party', value: joins ? 'true' : 'false' }],
    studioParty: joins ? 'join' : 'leave',
  };
}

function uniqueKey(trees: DialogueTree[], id: string): string {
  const taken = new Set(trees.map((entry) => entry.id));
  return taken.has(id) ? `${id}_${trees.length + 1}` : id;
}

/** Add the join/leave topics when they are missing; existing ones are untouched. */
export function ensurePartyTopics(
  trees: DialogueTree[],
  makeDialogueId: () => string,
): DialogueTree[] {
  const next = [...trees];
  const hasJoin = next.some((entry) => entry.id === JOIN_TOPIC_ID || (entry as StudioPartyTree).studioParty === 'join');
  const hasLeave = next.some((entry) => entry.id === LEAVE_TOPIC_ID || (entry as StudioPartyTree).studioParty === 'leave');
  if (!hasJoin) {
    next.push(tree(uniqueKey(next, JOIN_TOPIC_ID), makeDialogueId(), DEFAULT_JOIN_TOPIC, DEFAULT_JOIN_LINE, true));
  }
  if (!hasLeave) {
    next.push(tree(uniqueKey(next, LEAVE_TOPIC_ID), makeDialogueId(), DEFAULT_LEAVE_TOPIC, DEFAULT_LEAVE_LINE, false));
  }
  return next;
}

function isUntouched(tree: StudioPartyTree): boolean {
  const line = tree.dialogues?.[0]?.text;
  return (
    tree.studioParty != null &&
    tree.responses.length === 0 &&
    tree.requirements.length === 0 &&
    tree.rewards.length === 0 &&
    tree.worldEffects.length === 0 &&
    (tree.dialogues || []).length === 1 &&
    line === (tree.studioParty === 'join' ? DEFAULT_JOIN_LINE : DEFAULT_LEAVE_LINE)
  );
}

/**
 * Disable party joining. Untouched generated topics disappear; edited ones keep
 * their text but lose the take_a_party action so they no longer change the party.
 */
export function removePartyTopics(trees: DialogueTree[]): DialogueTree[] {
  const result: DialogueTree[] = [];
  for (const entry of trees) {
    const party = (entry as StudioPartyTree).studioParty;
    if (!party) {
      result.push(entry);
      continue;
    }
    if (isUntouched(entry as StudioPartyTree)) continue;
    const kept: StudioPartyTree = {
      ...(entry as StudioPartyTree),
      passthrough: (entry.passthrough || []).filter((item) => item.key !== 'take_a_party'),
    };
    delete kept.studioParty;
    result.push(kept);
  }
  return result;
}

export function partyTopicsEnabled(trees: DialogueTree[]): boolean {
  return trees.some((entry) => (entry as StudioPartyTree).studioParty === 'join');
}
