// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import {
  buildProjectSessionPayload,
  chooseSessionActiveTab,
  clearProjectForReload,
  filterSessionTabs,
  findSessionMapName,
  markProjectForReload,
  takeProjectToReopen,
  useProjectSession,
  type ProjectSessionTab,
} from './useProjectSession';

const tabs: ProjectSessionTab[] = [
  { id: 'a', name: 'Map A', projectPath: '/projects/One' },
  { id: 'b', name: 'Map B', projectPath: '/projects/one' },
  { id: 'c', name: 'Enemy', projectPath: '/projects/One', tabType: 'enemy' },
  { id: 'd', name: 'Other', projectPath: '/projects/Two' },
];

describe('project session tabs', () => {
  it('keeps only map tabs of the current project', () => {
    expect(filterSessionTabs(tabs, '/PROJECTS/one').map((tab) => tab.id)).toEqual(['a', 'b']);
    expect(filterSessionTabs(tabs, null)).toEqual([]);
  });

  it('prefers the active map tab, then the last active map, then the first', () => {
    const mapTabs = filterSessionTabs(tabs, '/projects/One');
    expect(chooseSessionActiveTab(mapTabs, 'b')).toBe('b');
    expect(chooseSessionActiveTab(mapTabs, 'c', 'a')).toBe('a');
    expect(chooseSessionActiveTab(mapTabs, 'c', null)).toBe('a');
    expect(chooseSessionActiveTab([], 'a')).toBeNull();
  });

  it('builds a payload with names only, dropping enemy tabs', () => {
    const payload = buildProjectSessionPayload({ tabs, projectPath: '/projects/One', activeTabId: 'c', lastActiveMapTabId: 'b' });
    expect(payload).toEqual({
      tabs: [{ id: 'a', name: 'Map A' }, { id: 'b', name: 'Map B' }],
      activeTabId: 'b',
    });
    expect(buildProjectSessionPayload({ tabs, projectPath: '/projects/Two', activeTabId: 'd' })).toEqual({
      tabs: [{ id: 'd', name: 'Other' }],
      activeTabId: 'd',
    });
    expect(buildProjectSessionPayload({ tabs, projectPath: '/projects/None', activeTabId: 'a' })).toBeNull();
  });
});

describe('reopen map selection', () => {
  const session = { tabs: [{ id: 'a', name: 'Map_A' }, { id: 'b', name: 'Map_B' }], activeTabId: 'b' };

  it('opens the active map when it still exists', () => {
    expect(findSessionMapName(session, ['Map_A.json', 'Map_B.json'])).toBe('Map_B');
    expect(findSessionMapName(session, ['map_a.TXT', 'map_b.txt'])).toBe('Map_B');
  });

  it('falls back to no explicit map when the session is stale', () => {
    expect(findSessionMapName(session, ['Map_A.json'])).toBeUndefined();
    expect(findSessionMapName({ ...session, activeTabId: 'missing' }, ['Map_A.json'])).toBeUndefined();
    expect(findSessionMapName(null, ['Map_A.json'])).toBeUndefined();
    expect(findSessionMapName({ tabs: [], activeTabId: null }, ['Map_A.json'])).toBeUndefined();
  });
});

describe('useProjectSession', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  });

  it('writes the map tabs and active map to the project session', async () => {
    const writeSession = vi.fn().mockResolvedValue(true);
    (window as unknown as { electronAPI: { writeSession: typeof writeSession } }).electronAPI = { writeSession };
    const mapTabs: ProjectSessionTab[] = [
      { id: 'a', name: 'Map A', projectPath: '/projects/One' },
      { id: 'c', name: 'Enemy', projectPath: '/projects/One', tabType: 'enemy' },
    ];
    renderHook(() => useProjectSession({ projectPath: '/projects/One', tabs: mapTabs, activeTabId: 'a' }));
    await waitFor(() =>
      expect(writeSession).toHaveBeenCalledWith('/projects/One', {
        tabs: [{ id: 'a', name: 'Map A' }],
        activeTabId: 'a',
      })
    );
  });

  it('stays on the last map tab when an editor tab is active', async () => {
    const writeSession = vi.fn().mockResolvedValue(true);
    (window as unknown as { electronAPI: { writeSession: typeof writeSession } }).electronAPI = { writeSession };
    const mapTabs: ProjectSessionTab[] = [
      { id: 'a', name: 'Map A', projectPath: '/projects/One' },
      { id: 'b', name: 'Map B', projectPath: '/projects/One' },
      { id: 'e', name: 'Enemy', projectPath: '/projects/One', tabType: 'enemy' },
    ];
    const view = renderHook(
      ({ activeTabId }: { activeTabId: string }) => useProjectSession({ projectPath: '/projects/One', tabs: mapTabs, activeTabId }),
      { initialProps: { activeTabId: 'b' } }
    );
    await waitFor(() => expect(writeSession).toHaveBeenCalled());
    writeSession.mockClear();
    view.rerender({ activeTabId: 'e' });
    expect(writeSession).not.toHaveBeenCalled();
    view.rerender({ activeTabId: 'a' });
    await waitFor(() =>
      expect(writeSession).toHaveBeenCalledWith('/projects/One', expect.objectContaining({ activeTabId: 'a' }))
    );
  });
});

describe('reload marker', () => {
  it('round-trips the project path and clears it when taken', () => {
    markProjectForReload('/projects/One');
    expect(takeProjectToReopen()).toBe('/projects/One');
    expect(takeProjectToReopen()).toBeNull();
  });

  it('can be cleared explicitly', () => {
    markProjectForReload('/projects/One');
    clearProjectForReload();
    expect(takeProjectToReopen()).toBeNull();
  });
});
