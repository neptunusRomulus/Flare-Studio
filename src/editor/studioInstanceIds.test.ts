// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { TileMapEditor } from './TileMapEditor';

function canvasWithFakeContext(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const noop = () => undefined;
  const ctx = new Proxy({}, {
    get(_target, prop) {
      if (prop === 'canvas') return canvas;
      if (prop === 'measureText') return () => ({ width: 0 });
      if (prop === 'createLinearGradient') return () => ({ addColorStop: noop });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return noop;
    },
    set() { return true; },
  });
  (canvas as unknown as { getContext: () => CanvasRenderingContext2D }).getContext = () => ctx as unknown as CanvasRenderingContext2D;
  return canvas;
}
import { importMapText } from '@/adapters/flare/flareAdapter.cjs';
import {
  readStudioInstanceMeta,
  STUDIO_INSTANCE_META_PREFIX,
  writeStudioInstanceMeta,
} from './studioInstanceIds';

const MAP = `[header]
width=8
height=8
[event]
type=event
location=3,3,1,1
[enemy]
type=enemy
category=goblin
location=4,4,1,1
[npc]
type=npc
filename=npcs/guard.txt
location=5,5,1,1
future_flag=abc
[npc]
type=npc
filename=npcs/guard.txt
location=6,6,1,1
`;

function ids(editor: TileMapEditor): string[] {
  return editor.getMapObjects().map((object) => object.studioId || '');
}

describe('studio instance ids', () => {
  it('round-trips stable ids through the map comment and survives a move', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP);
    const before = ids(editor);
    expect(before.every(Boolean)).toBe(true);
    expect(new Set(before).size).toBe(before.length);
    const npcs = editor.getMapObjects().filter((object) => object.type === 'npc');
    expect(npcs).toHaveLength(2);
    expect(npcs[0].presetId).toBeTruthy();
    expect(npcs[0].presetId).toBe(npcs[1].presetId);
    expect(npcs[0].studioId).not.toBe(npcs[1].studioId);

    const exported = editor.generateFlareMapTxt();
    expect(exported).toContain(STUDIO_INSTANCE_META_PREFIX);

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    editor.updateMapObject(npc.id, { x: 1, y: 1 });
    const moved = editor.generateFlareMapTxt();

    const reloaded = new TileMapEditor(canvasWithFakeContext());
    reloaded.loadFlareMapTxt(moved);
    expect(ids(reloaded)).toEqual(ids(editor));
    expect(importMapText(moved).npcs).toHaveLength(2);
    expect(moved).toContain('filename=npcs/guard.txt');
    expect(moved).toContain('future_flag=abc');
  });

  it('ignores malformed metadata and keeps engine parsing intact', () => {
    expect(readStudioInstanceMeta('# studio-instances:{not-json')).toEqual([]);
    const text = writeStudioInstanceMeta(MAP, []);
    expect(importMapText(text).events).toHaveLength(1);
  });
});
