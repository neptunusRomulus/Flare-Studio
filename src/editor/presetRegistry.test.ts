import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import {
  canonicalPresetPath,
  ensurePresetId,
  movePresetId,
  presetPathForObject,
  syncPresetIds,
} from './presetRegistry';

function npc(id: number, file: string, presetId?: string): MapObject {
  return {
    id,
    name: `npc_${id}`,
    type: 'npc',
    x: 1,
    y: 1,
    width: 1,
    height: 1,
    properties: { filename: file },
    ...(presetId ? { presetId } : {}),
  };
}

describe('preset registry', () => {
  beforeEach(() => {
    const files = new Map<string, string>();
    vi.stubGlobal('window', {
      electronAPI: {
        readFile: async (path: string) => files.get(path) || '',
        writeFile: async (path: string, content: string) => { files.set(path, content); return true; },
        createFolderIfNotExists: async () => true,
      },
    });
  });

  it('keeps one id per canonical preset path and survives renames', async () => {
    const root = '/proj/registry-a';
    const first = await ensurePresetId(root, 'npcs/guard.txt');
    const second = await ensurePresetId(root, './npcs/guard.txt');
    expect(second).toBe(first);
    await movePresetId(root, 'npcs/guard.txt', 'npcs/captain.txt');
    expect(await ensurePresetId(root, 'npcs/captain.txt')).toBe(first);
    expect(await ensurePresetId(root, 'npcs/guard.txt')).not.toBe(first);
  });

  it('aligns two placements of the same preset to one id', async () => {
    const root = '/proj/registry-b';
    const objects = [npc(1, 'npcs/guard.txt'), npc(2, 'npcs/guard.txt')];
    expect(await syncPresetIds(root, objects)).toBe(true);
    expect(objects[0].presetId).toBeTruthy();
    expect(objects[0].presetId).toBe(objects[1].presetId);
  });

  it('resolves canonical paths for NPC and enemy objects', () => {
    expect(canonicalPresetPath('/proj', '/proj/npcs/a.txt')).toBe('npcs/a.txt');
    expect(presetPathForObject('/proj', npc(1, 'npcs/guard.txt'))).toBe('npcs/guard.txt');
    expect(presetPathForObject('/proj', {
      ...npc(2, 'enemies/goblin.txt'),
      type: 'enemy',
      category: 'goblin',
      properties: {},
    })).toBe('enemies/goblin.txt');
  });
});
