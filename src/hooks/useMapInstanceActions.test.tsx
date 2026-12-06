// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import type { TileMapEditor } from '@/editor/TileMapEditor';

vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));

import { toast } from '@/hooks/use-toast';
import { useMapInstanceActions } from './useMapInstanceActions';

const npc = (id: number, x: number, y: number): MapObject => ({
  id, name: 'Guard', type: 'npc', x, y, width: 1, height: 1, properties: { npcFilename: 'npcs/guard.txt' },
});

function fakeEditor(objects: MapObject[]) {
  let nextId = 50;
  return {
    getMapObjects: vi.fn(() => objects),
    getMapWidth: vi.fn(() => 8),
    getMapHeight: vi.fn(() => 8),
    addMapObject: vi.fn((type: MapObject['type'], x: number, y: number) => {
      const object: MapObject = { id: nextId++, name: String(type), type, x, y, width: 1, height: 1, properties: {} };
      objects.push(object);
      return object;
    }),
    updateMapObject: vi.fn(),
    removeMapObject: vi.fn(),
  } as unknown as TileMapEditor;
}

function api(overrides: Record<string, unknown> = {}) {
  const base = {
    readMapFile: vi.fn(),
    writeFile: vi.fn(async () => true),
    openMapProject: vi.fn(),
    saveMapProject: vi.fn(async () => true),
    ...overrides,
  };
  (window as unknown as { electronAPI: Record<string, unknown> }).electronAPI = base;
  return base;
}

describe('useMapInstanceActions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    api();
  });

  it('clones an instance next to the source on this map', () => {
    const objects = [npc(1, 1, 1)];
    const editor = fakeEditor(objects);
    const { result } = renderHook(() => useMapInstanceActions({ editor, currentProjectPath: '/p', currentMapName: 'Cave', onEdit: vi.fn() }));
    act(() => result.current.cloneHere(1));
    expect(editor.addMapObject).toHaveBeenCalledWith('npc', 2, 1, 1, 1);
    expect(editor.updateMapObject).toHaveBeenCalledWith(50, expect.objectContaining({ name: 'Guard', properties: expect.objectContaining({ npcFilename: 'npcs/guard.txt' }) }));
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Instance cloned' }));
  });

  it('removes a shared enemy placement and unplaces a lone one', () => {
    const shared = [
      { id: 1, name: 'Goblin', type: 'enemy' as const, x: 1, y: 1, width: 1, height: 1, properties: { enemyFilename: 'enemies/goblin.txt' } },
      { id: 2, name: 'Goblin', type: 'enemy' as const, x: 3, y: 1, width: 1, height: 1, properties: { enemyFilename: 'enemies/goblin.txt' } },
    ];
    const editor = fakeEditor(shared);
    const { result } = renderHook(() => useMapInstanceActions({ editor, currentProjectPath: '/p', currentMapName: 'Cave', onEdit: vi.fn() }));
    act(() => result.current.deleteInstance(1));
    expect(editor.removeMapObject).toHaveBeenCalledWith(1);

    const lone = [shared[0]];
    const loneEditor = fakeEditor(lone);
    const second = renderHook(() => useMapInstanceActions({ editor: loneEditor, currentProjectPath: '/p', currentMapName: 'Cave', onEdit: vi.fn() }));
    act(() => second.result.current.deleteInstance(1));
    expect(loneEditor.updateMapObject).toHaveBeenCalledWith(1, { x: -1, y: -1 });
  });

  it('treats a filename and a bare-name placement of the same enemy preset as shared', () => {
    const mixed: MapObject[] = [
      { id: 1, name: 'Goblin', type: 'enemy' as const, x: 1, y: 1, width: 1, height: 1, properties: { enemyFilename: 'enemies/goblin.txt' } },
      { id: 2, name: 'goblin', type: 'enemy' as const, x: 3, y: 1, width: 1, height: 1, properties: {} },
    ];
    const editor = fakeEditor(mixed);
    const { result } = renderHook(() => useMapInstanceActions({ editor, currentProjectPath: '/p', currentMapName: 'Cave', onEdit: vi.fn() }));
    act(() => result.current.deleteInstance(1));
    expect(editor.removeMapObject).toHaveBeenCalledWith(1);
  });

  it('clones into a Flare text map without switching maps', async () => {
    const objects = [npc(1, 1, 1)];
    const editor = fakeEditor(objects);
    const readMapFile = vi.fn(async () => [
      '[header]', 'width=8', 'height=8', 'tileset=tiles.png', '',
      '[layer]', 'type=ground', 'data=', '0,0,0,0,0,0,0,0', '0,0,0,0,0,0,0,0', '0,0,0,0,0,0,0,0', '0,0,0,0,0,0,0,0',
      '0,0,0,0,0,0,0,0', '0,0,0,0,0,0,0,0', '0,0,0,0,0,0,0,0', '0,0,0,0,0,0,0,0',
    ].join('\n'));
    const electron = api({ readMapFile });
    const { result } = renderHook(() => useMapInstanceActions({ editor, currentProjectPath: '/p', currentMapName: 'Cave', onEdit: vi.fn() }));
    await act(async () => { await result.current.cloneToMap(1, 'Other.txt'); });
    expect(readMapFile).toHaveBeenCalledWith('/p', 'Other.txt');
    const written = (electron.writeFile as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(written[0]).toBe('/p/maps/Other.txt');
    expect(written[1]).toContain('[npc]');
    expect(written[1]).toContain('filename=npcs/guard.txt');
    expect(written[1]).toContain('# studio-instances:');
    expect(written[1]).toContain('npcs/guard.txt');
  });

  it('refuses to clone into a map that is open in another tab', async () => {
    const objects = [npc(1, 1, 1)];
    const editor = fakeEditor(objects);
    const electron = api();
    const { result } = renderHook(() => useMapInstanceActions({
      editor, currentProjectPath: '/p', currentMapName: 'Cave', openMapNames: ['Other'], onEdit: vi.fn(),
    }));
    await act(async () => { await result.current.cloneToMap(1, 'Other.txt'); });
    expect(electron.readMapFile).not.toHaveBeenCalled();
    expect(electron.writeFile).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Map is open' }));
  });

  it('clones into a JSON map and keeps the same preset', async () => {
    const objects = [npc(1, 1, 1)];
    const editor = fakeEditor(objects);
    const openMapProject = vi.fn(async () => ({ width: 8, height: 8, objects: [{ id: 9, type: 'event', x: 0, y: 0 }], layers: [] }));
    const electron = api({ openMapProject });
    const { result } = renderHook(() => useMapInstanceActions({ editor, currentProjectPath: '/p', currentMapName: 'Cave', onEdit: vi.fn() }));
    await act(async () => { await result.current.cloneToMap(1, 'Other.json'); });
    expect(openMapProject).toHaveBeenCalledWith('/p', 'Other');
    const saved = (electron.saveMapProject as ReturnType<typeof vi.fn>).mock.calls[0][1];
    expect(saved.objects).toHaveLength(2);
    expect(saved.objects[1]).toEqual(expect.objectContaining({ id: 10, type: 'npc', x: 1, y: 1, properties: expect.objectContaining({ npcFilename: 'npcs/guard.txt' }) }));
  });

  it('restores the target JSON map when the clone save reports failure', async () => {
    const objects = [npc(1, 1, 1)];
    const editor = fakeEditor(objects);
    const openMapProject = vi.fn(async () => ({ width: 8, height: 8, objects: [{ id: 9, type: 'event', x: 0, y: 0 }], layers: [] }));
    const saveMapProject = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    api({ openMapProject, saveMapProject });
    const { result } = renderHook(() => useMapInstanceActions({ editor, currentProjectPath: '/p', currentMapName: 'Cave', onEdit: vi.fn() }));
    await act(async () => { await result.current.cloneToMap(1, 'Other.json'); });

    expect(saveMapProject).toHaveBeenCalledTimes(2);
    expect(saveMapProject.mock.calls[1][1].objects).toHaveLength(1);
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Clone failed' }));
  });
});
