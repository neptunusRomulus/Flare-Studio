import { describe, expect, it } from 'vitest';
import { uniqueEventScriptPath } from '@/editor/eventScripts';

describe('uniqueEventScriptPath', () => {
  it('suffixes the source stem and preserves its folder', () => {
    expect(uniqueEventScriptPath('scripts/quests/open_gate.txt', [])).toBe('scripts/quests/open_gate_unique.txt');
  });

  it('skips names already on disk and reuses a unique stem', () => {
    const existing = ['scripts/open_gate_unique.txt', 'scripts/open_gate_unique_2.txt'];
    expect(uniqueEventScriptPath('scripts/open_gate.txt', existing)).toBe('scripts/open_gate_unique_3.txt');
  });
});
