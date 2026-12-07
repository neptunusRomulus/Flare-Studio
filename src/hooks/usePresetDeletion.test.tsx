// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import type { MapSessionDraft } from '@/editor/projectSession';

vi.mock('@/hooks/use-toast', () => ({ toast: vi.fn() }));
vi.mock('@/components/ui/inline-confirm', () => ({ askConfirm: vi.fn() }));

import { toast } from '@/hooks/use-toast';
import { askConfirm } from '@/components/ui/inline-confirm';
import { usePresetDeletion } from './usePresetDeletion';

const guard = (id: number, x: number, y: number): MapObject => ({
  id,
  name: 'Guard',
  type: 'npc',
  x,
  y,
  width: 1,
  height: 1,
  properties: { npcFilename: 'npcs/guard.txt' },
});

const merchant = (id: number): MapObject => ({
  id,
  name: 'Merchant',
  type: 'npc',
  x: 4,
  y: 4,
  width: 1,
  height: 1,
  properties: { npcFilename: 'npcs/merchant.txt' },
});

function fakeEditor(objects: MapObject[]) {
  return {
    getMapObjects: vi.fn(() => objects),
    removeMapObject: vi.fn(),
  };
}

function stubApi(json: string) {
  const api = {
    listMaps: vi.fn(async () => ['town.json', 'cave.json', 'crypt.json']),
    readFile: vi.fn(async (path: string) => (path.endsWith('crypt.json') ? json : null)),
    readMapFile: vi.fn(async () => null),
    writeFile: vi.fn(async () => true),
    createFolderIfNotExists: vi.fn(async () => true),
    deleteProjectFile: vi.fn(async () => ({ success: true })),
  };
  (window as unknown as { electronAPI: unknown }).electronAPI = api;
  return api;
}

const caveJson = JSON.stringify(
  {
    name: 'Cave',
    objects: [
      { id: 30, type: 'npc', name: 'Guard', x: 3, y: 3, properties: { npcFilename: 'npcs/guard.txt' } },
      { id: 31, type: 'npc', name: 'Merchant', x: 4, y: 4, properties: { npcFilename: 'npcs/merchant.txt' } },
    ],
  },
  null,
  2,
);

describe('usePresetDeletion', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('asks with the instance count, then removes every placement and the preset file', async () => {
    const objects = [guard(1, 1, 1), merchant(2)];
    const editor = fakeEditor(objects);
    const api = stubApi(caveJson);
    const setMapDraft = vi.fn();
    const drafts: MapSessionDraft[] = [
      {
        mapName: 'Cave',
        snapshot: {
          objects: [
            { id: 40, type: 'npc', x: 2, y: 2, properties: { npcFilename: 'npcs/guard.txt' } },
            { id: 41, type: 'npc', x: 5, y: 5, properties: { npcFilename: 'npcs/merchant.txt' } },
          ],
        },
      },
    ];
    vi.mocked(askConfirm).mockResolvedValue(true);

    const { result } = renderHook(() =>
      usePresetDeletion({
        editor,
        projectPath: '/p',
        currentMapName: 'Town',
        mapDrafts: drafts,
        setMapDraft,
        syncMapObjects: vi.fn(),
      }),
    );

    let deleted = false;
    await act(async () => {
      deleted = await result.current({
        kind: 'npc',
        file: 'npcs/guard.txt',
        name: 'Guard',
        absolutePath: '/p/npcs/guard.txt',
      });
    });

    expect(deleted).toBe(true);
    expect(askConfirm).toHaveBeenCalledWith(expect.stringContaining('used in 3 instances'));
    expect(editor.removeMapObject).toHaveBeenCalledWith(1);
    expect(editor.removeMapObject).not.toHaveBeenCalledWith(2);
    expect(setMapDraft).toHaveBeenCalledTimes(1);
    const [draftName, snapshot] = setMapDraft.mock.calls[0] as [string, { objects: Array<{ id: number }> }];
    expect(draftName).toBe('Cave');
    expect(snapshot.objects.map((object) => object.id)).toEqual([41]);
    expect(api.writeFile).toHaveBeenCalledWith('/p/crypt.json', expect.not.stringContaining('npcs/guard.txt'));
    expect(api.deleteProjectFile).toHaveBeenCalledWith('/p/npcs/guard.txt');
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'NPC preset deleted' }));
  });

  it('does nothing when the confirmation is declined', async () => {
    const editor = fakeEditor([guard(1, 1, 1)]);
    const api = stubApi(caveJson);
    vi.mocked(askConfirm).mockResolvedValue(false);

    const { result } = renderHook(() =>
      usePresetDeletion({
        editor,
        projectPath: '/p',
        currentMapName: 'Town',
        mapDrafts: [],
        setMapDraft: vi.fn(),
      }),
    );

    let deleted = true;
    await act(async () => {
      deleted = await result.current({ kind: 'npc', file: 'npcs/guard.txt', name: 'Guard' });
    });

    expect(deleted).toBe(false);
    expect(editor.removeMapObject).not.toHaveBeenCalled();
    expect(api.writeFile).not.toHaveBeenCalled();
    expect(api.deleteProjectFile).not.toHaveBeenCalled();
  });

  it('keeps the preset when an instance file cannot be rewritten', async () => {
    const editor = fakeEditor([guard(1, 1, 1)]);
    const api = stubApi(caveJson);
    api.writeFile.mockResolvedValue(false);
    vi.mocked(askConfirm).mockResolvedValue(true);

    const { result } = renderHook(() =>
      usePresetDeletion({
        editor,
        projectPath: '/p',
        currentMapName: 'Town',
        mapDrafts: [],
        setMapDraft: vi.fn(),
      }),
    );

    let deleted = true;
    await act(async () => {
      deleted = await result.current({ kind: 'npc', file: 'npcs/guard.txt', name: 'Guard' });
    });

    expect(deleted).toBe(false);
    expect(editor.removeMapObject).not.toHaveBeenCalled();
    expect(api.deleteProjectFile).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: 'Could not remove every instance' }));
  });
});
