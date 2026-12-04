/**
 * Validation for the sidebar draft rows: a name is the only required input,
 * and a duplicate name only asks for a confirmation instead of blocking.
 */
export type DraftNameCheck =
  | { ok: true; name: string }
  | { ok: false; message: string; needsConfirm?: boolean };

/** @deprecated Kept for callers that still speak only in NPCs. */
export type NpcDraftCheck = DraftNameCheck;

export function checkActorDraftName(
  raw: string,
  existingNames: readonly string[],
  force = false,
  label = 'NPC',
): DraftNameCheck {
  const name = String(raw ?? '').trim();
  if (!name) return { ok: false, message: 'Name is required.' };
  const clash = existingNames.some((existing) => String(existing ?? '').trim().toLowerCase() === name.toLowerCase());
  if (clash && !force) {
    return { ok: false, message: `An ${label} named "${name}" already exists.`, needsConfirm: true };
  }
  return { ok: true, name };
}

export function checkNpcDraftName(raw: string, existingNames: readonly string[], force = false): DraftNameCheck {
  return checkActorDraftName(raw, existingNames, force, 'NPC');
}
