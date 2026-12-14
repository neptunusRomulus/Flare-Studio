// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import useObjectEditing from './useObjectEditing';

vi.mock('@/flare/manualSaveExport', () => ({
  writeNpcDefinitionsForObjects: vi.fn().mockResolvedValue(undefined),
  sanitizeNpcFileName: (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, ''),
}));

vi.mock('@/editor/projectFiles', () => ({
  projectRoot: (path: string) => path.replace(/\\/g, '/').replace(/\/$/, ''),
  writeProjectFiles: vi.fn().mockResolvedValue(true),
}));

vi.mock('@/flare/npcAppearance', () => ({
  resolveDefaultNpcAppearance: vi.fn().mockResolvedValue({}),
}));

vi.mock('@/editor/presetUsage', () => ({
  findPresetPlacements: vi.fn().mockResolvedValue([]),
  findPresetReferences: vi.fn().mockResolvedValue([]),
  presetImpactMessage: () => 'This preset has 2 placements across 1 map (Town).',
}));

vi.mock('@/components/ui/inline-confirm', () => ({
  askConfirm: vi.fn().mockResolvedValue(true),
}));

import { writeNpcDefinitionsForObjects } from '@/flare/manualSaveExport';
import { writeProjectFiles } from '@/editor/projectFiles';
import { findPresetPlacements } from '@/editor/presetUsage';
import { askConfirm } from '@/components/ui/inline-confirm';

const npc = (): MapObject => ({
  id: 7,
  name: 'Guard',
  type: 'npc',
  x: 2,
  y: 3,
  width: 1,
  height: 1,
  properties: { npcFilename: 'npcs/guard.txt', direction: '0' },
});

function setup() {
  const updateMapObject = vi.fn();
  const source = npc();
  const editor = {
    getMapObjects: () => [source],
    updateMapObject,
    triggerAutoSave: vi.fn(),
    addMapObject: vi.fn(),
    removeMapObject: vi.fn(),
  };
  const hook = renderHook(() => useObjectEditing({
    editor,
    currentProjectPath: '/proj',
    syncMapObjects: vi.fn(),
  }));
  return { ...hook, updateMapObject };
}

describe('object dialog save', () => {
  beforeEach(() => {
    vi.mocked(writeNpcDefinitionsForObjects).mockClear();
    vi.mocked(writeProjectFiles).mockClear();
    vi.mocked(findPresetPlacements).mockResolvedValue([]);
    vi.mocked(askConfirm).mockResolvedValue(true);
    window.electronAPI = {
      readFile: vi.fn(async (path: string) => (path.endsWith('/npcs/guard.txt') ? 'name=Guard\n' : '')),
      writeFile: vi.fn(),
      readDir: vi.fn(async () => []),
      deleteProjectFile: vi.fn(async () => true),
    } as unknown as typeof window.electronAPI;
  });

  it('does not rewrite an NPC preset when saving an instance', async () => {
    const { result } = setup();
    await act(async () => { await result.current.handleEditObject(7); });
    act(() => { result.current.updateEditingObjectProperty('direction', '2'); });
    await act(async () => { await result.current.handleObjectDialogSave(); });
    expect(writeNpcDefinitionsForObjects).not.toHaveBeenCalled();
  });

  it('routes map event editing to the full event dialog', async () => {
    const onEditEvent = vi.fn();
    const event: MapObject = {
      id: 9, name: 'Ambush', type: 'event', x: 2, y: 3, width: 1, height: 1,
      properties: { script: 'scripts/ambush.txt' },
    };
    const { result } = renderHook(() => useObjectEditing({
      editor: { getMapObjects: () => [event] },
      onEditEvent,
    }));
    await act(async () => { result.current.handleEditObject(9); });
    expect(onEditEvent).toHaveBeenCalledWith(9);
    expect(result.current.showObjectDialog).toBe(false);
  });

  it('writes the NPC preset when the preset editor saves', async () => {
    const { result } = setup();
    await act(async () => { await result.current.handleEditObjectPreset(7); });
    act(() => { result.current.updateEditingObjectProperty('direction', '2'); });
    await act(async () => { await result.current.handleObjectDialogSave(); });
    expect(writeNpcDefinitionsForObjects).toHaveBeenCalledTimes(1);
  });

  it('keeps the placement map facing when the preset editor saves', async () => {
    const { result, updateMapObject } = setup();
    window.electronAPI!.readFile = vi.fn(async () => 'name=Guard\ndirection=5\n');
    await act(async () => { await result.current.handleEditObjectPreset(7); });
    act(() => { result.current.updateEditingObjectProperty('direction', '2'); });
    await act(async () => { await result.current.handleObjectDialogSave(); });

    const saved = updateMapObject.mock.calls[0][1] as MapObject;
    expect(saved.properties?.direction).toBe('0');
    expect(saved.properties?.map_direction).toBeUndefined();
    expect(writeNpcDefinitionsForObjects).toHaveBeenCalledWith(
      [expect.objectContaining({ properties: expect.objectContaining({ direction: '2' }) })],
      '/proj',
    );
  });

  it('refuses to delete a preset that still has another placement', async () => {
    const { result } = setup();
    vi.mocked(findPresetPlacements).mockResolvedValue([
      { mapFile: 'town.json', mapTitle: 'Town', x: 2, y: 3 },
      { mapFile: 'cave.txt', mapTitle: 'Cave', x: 4, y: 5 },
    ]);
    await act(async () => { await result.current.handleEditObjectPreset(7); });
    await act(async () => { await result.current.handleDeletePreset(); });
    expect(window.electronAPI?.deleteProjectFile).not.toHaveBeenCalled();
  });

  it('deletes the preset file and its last placement', async () => {
    const { result, updateMapObject } = setup();
    vi.mocked(findPresetPlacements).mockResolvedValue([]);
    await act(async () => { await result.current.handleEditObjectPreset(7); });
    await act(async () => { await result.current.handleDeletePreset(); });
    expect(window.electronAPI?.deleteProjectFile).toHaveBeenCalledWith('/proj/npcs/guard.txt');
    expect(updateMapObject).not.toHaveBeenCalled();
  });

  it('returns to instance mode after a preset editor closes', async () => {
    const { result } = setup();
    await act(async () => { await result.current.handleEditObjectPreset(7); });
    act(() => { result.current.updateEditingObjectProperty('direction', '2'); });
    await act(async () => { await result.current.handleObjectDialogSave(); });
    await act(async () => { await result.current.handleObjectDialogClose(); });
    await act(async () => { await result.current.handleEditObject(7); });
    act(() => { result.current.updateEditingObjectProperty('direction', '3'); });
    await act(async () => { await result.current.handleObjectDialogSave(); });
    expect(writeNpcDefinitionsForObjects).toHaveBeenCalledTimes(1);
  });

  it('cancels a preset save when the impact confirmation is declined', async () => {
    const { result, updateMapObject } = setup();
    vi.mocked(findPresetPlacements).mockResolvedValue([
      { mapFile: 'town.json', mapTitle: 'Town', x: 2, y: 3 },
      { mapFile: 'cave.txt', mapTitle: 'Cave', x: 4, y: 5 },
    ]);
    vi.mocked(askConfirm).mockResolvedValue(false);
    await act(async () => { await result.current.handleEditObjectPreset(7); });
    act(() => { result.current.updateEditingObjectProperty('direction', '2'); });
    await act(async () => { await result.current.handleObjectDialogSave(); });

    expect(askConfirm).toHaveBeenCalledWith('This preset has 2 placements across 1 map (Town). Continue?');
    expect(writeNpcDefinitionsForObjects).not.toHaveBeenCalled();
    expect(updateMapObject).not.toHaveBeenCalled();
  });

  it('writes the preset after the impact confirmation is accepted', async () => {
    const { result } = setup();
    vi.mocked(findPresetPlacements).mockResolvedValue([
      { mapFile: 'town.json', mapTitle: 'Town', x: 2, y: 3 },
    ]);
    await act(async () => { await result.current.handleEditObjectPreset(7); });
    act(() => { result.current.updateEditingObjectProperty('direction', '2'); });
    await act(async () => { await result.current.handleObjectDialogSave(); });

    expect(askConfirm).toHaveBeenCalled();
    expect(writeNpcDefinitionsForObjects).toHaveBeenCalledTimes(1);
  });

  it('makes a unique copy and repoints only this instance', async () => {
    const { result, updateMapObject } = setup();
    await act(async () => { await result.current.handleEditObject(7); });
    await act(async () => { await result.current.handleMakeUnique(7); });

    expect(writeProjectFiles).toHaveBeenCalledWith('/proj', [{
      path: 'npcs/guard_unique.txt',
      content: 'name=Guard Unique\n',
    }]);
    expect(updateMapObject).toHaveBeenCalledWith(7, expect.objectContaining({
      name: 'Guard Unique',
      properties: expect.objectContaining({ npcFilename: 'npcs/guard_unique.txt' }),
    }));
  });

  it('never overwrites a project-wide preset file with the same stem', async () => {
    const { result, updateMapObject } = setup();
    window.electronAPI.readFile = vi.fn(async (path: string) => {
      if (path.endsWith('/npcs/guard.txt') || path.endsWith('/npcs/guard_unique.txt')) return 'name=Guard\n';
      return '';
    }) as unknown as typeof window.electronAPI.readFile;
    await act(async () => { await result.current.handleEditObject(7); });
    await act(async () => { await result.current.handleMakeUnique(7); });

    expect(writeProjectFiles).toHaveBeenCalledWith('/proj', [{
      path: 'npcs/guard_unique_2.txt',
      content: 'name=Guard Unique 2\n',
    }]);
    expect(updateMapObject).toHaveBeenCalledWith(7, expect.objectContaining({
      name: 'Guard Unique 2',
      properties: expect.objectContaining({ npcFilename: 'npcs/guard_unique_2.txt' }),
    }));
  });
});
