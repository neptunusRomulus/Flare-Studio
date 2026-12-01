import { describe, expect, it } from 'vitest';
import {
  EVENT_COMPONENT_CATALOG,
  EVENT_COMPONENT_GROUPS,
  eventComponentEntry,
} from './eventComponentCatalog';
import { EVENT_COMPONENT_KEYS } from './eventScripts';

describe('event component catalog', () => {
  it('covers every component flare-engine loads, exactly once', () => {
    const keys = EVENT_COMPONENT_CATALOG.map((entry) => entry.key).sort();
    expect(keys).toEqual([...EVENT_COMPONENT_KEYS].sort());
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('gives every card a plain label, a tooltip and a known group', () => {
    for (const entry of EVENT_COMPONENT_CATALOG) {
      expect(entry.label.trim()).not.toBe('');
      expect(entry.description.trim()).not.toBe('');
      expect(EVENT_COMPONENT_GROUPS).toContain(entry.group);
    }
  });

  it('marks the boolean components as toggles and leaves the rest as text', () => {
    const toggles = EVENT_COMPONENT_CATALOG.filter((entry) => entry.kind === 'toggle').map((entry) => entry.key).sort();
    expect(toggles).toEqual(['repeat', 'save_game', 'show_on_minimap', 'stash']);
    expect(eventComponentEntry('set_status')?.kind).toBeUndefined();
    expect(eventComponentEntry('missing_key')).toBeUndefined();
  });

  it('offers status suggestions only where the value is a status', () => {
    const statusLists = EVENT_COMPONENT_CATALOG.filter((entry) => entry.list === 'status').map((entry) => entry.key).sort();
    expect(statusLists).toEqual(['requires_not_status', 'requires_status', 'set_status', 'unset_status']);
  });
});
