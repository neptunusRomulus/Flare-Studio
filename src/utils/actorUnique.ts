/**
 * Instance -> preset detachment: a unique copy of an NPC/enemy definition gets
 * a new name and file, and only the selected map placement is repointed.
 */

/** Flare key values are line-oriented: strip control characters and collapse whitespace. */
export function definitionSafeName(name: string): string {
  let text = '';
  for (const char of String(name || 'Actor')) {
    const code = char.codePointAt(0) ?? 0;
    text += code < 0x20 || code === 0x7f ? ' ' : char;
  }
  return text.replace(/\s+/g, ' ').trim().slice(0, 80) || 'Actor';
}

/** Readable name for a detached preset, avoiding names already in use. */
export function uniquePresetName(baseName: string, existingNames: Iterable<string>): string {
  const used = new Set(Array.from(existingNames, (name) => definitionSafeName(name).toLowerCase()).filter(Boolean));
  const base = definitionSafeName(baseName).replace(/\s+Unique(\s+\d+)?$/i, '').trim() || 'Actor';
  let candidate = `${base} Unique`;
  let n = 2;
  while (used.has(candidate.toLowerCase())) {
    candidate = `${base} Unique ${n}`;
    n += 1;
  }
  return candidate;
}

/** Replace the definition's `name=` line (or add one when the name comes from an INCLUDE). */
export function renameDefinitionName(text: string, name: string): string {
  const safeName = definitionSafeName(name);
  const lines = String(text || '').replace(/\r\n/g, '\n').split('\n');
  let replaced = false;
  const next = lines.map((line) => {
    if (!replaced && /^\s*name\s*=/.test(line)) {
      replaced = true;
      return `name=${safeName}`;
    }
    return line;
  });
  if (!replaced) next.unshift(`name=${safeName}`);
  return next.join('\n');
}
