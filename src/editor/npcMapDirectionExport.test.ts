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

const MAP_HEADER = `[header]
width=4
height=4
tilewidth=64
tileheight=64
orientation=orthogonal
hero_pos=0,0
title=Direction test

[layer]
type=background
format=dec
data=
0,0,0,0
0,0,0,0
0,0,0,0
0,0,0,0

[npc]
type=npc
filename=npcs/guard.txt
location=1,1,1,1`;

const MAP_WITH_DIRECTION = `${MAP_HEADER}
direction=3
`;

const MAP_WITHOUT_DIRECTION = `${MAP_HEADER}
`;

const MAP_WITH_SPAWN_DIRECTION = `${MAP_HEADER}
spawn_direction=0
`;

function npcBlock(text: string): string {
  return text.slice(text.indexOf('[npc]'));
}

describe('NPC map direction export', () => {
  it('keeps a placement direction imported from the map', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP_WITH_DIRECTION);
    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.direction).toBe('3');
    expect(npc.properties.map_direction).toBeUndefined();

    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Direction test' }))).toContain('direction=3');
  });

  it('exports the placement direction instead of dropping it', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP_WITHOUT_DIRECTION);
    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;

    editor.updateMapObject(npc.id, { properties: { ...npc.properties, direction: '5' } });

    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Direction test' }))).toContain('direction=5');
  });

  it('imports an old Studio spawn_direction as the placement facing', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP_WITH_SPAWN_DIRECTION);
    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.direction).toBe('0');
    expect(npc.properties.spawn_direction).toBeUndefined();

    const block = npcBlock(editor.generateFlareMapTxt({ mapName: 'Direction test' }));
    expect(block).toContain('direction=0');
    expect(block).not.toContain('spawn_direction');
  });

  it('prefers placement direction over legacy map_direction', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP_WITH_DIRECTION);
    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;

    editor.updateMapObject(npc.id, { properties: { ...npc.properties, map_direction: '5' } });

    const block = npcBlock(editor.generateFlareMapTxt({ mapName: 'Direction test' }));
    expect(block).toContain('direction=3');
    expect(block).not.toContain('direction=5');
  });
});

describe('legacy JSON NPC facing', () => {
  function legacyProject(properties: Record<string, string>): Parameters<TileMapEditor['loadProjectData']>[0] {
    return {
      name: 'Legacy direction',
      width: 4,
      height: 4,
      tileSize: 64,
      objects: [{
        id: 1,
        name: 'guard',
        type: 'npc',
        x: 1,
        y: 1,
        width: 1,
        height: 1,
        properties: { npcFilename: 'npcs/guard.txt', ...properties },
      }],
    };
  }

  it('keeps a pre-split placement direction as the map facing', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadProjectData(legacyProject({ direction: '3' }));

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.direction).toBe('3');
    expect(npc.properties.map_direction).toBeUndefined();
    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Legacy direction' }))).toContain('direction=3');
  });

  it('promotes an old Studio spawn_direction to direction', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadProjectData(legacyProject({ spawn_direction: '0' }));

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.direction).toBe('0');
    expect(npc.properties.spawn_direction).toBeUndefined();
    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Legacy direction' }))).toContain('direction=0');
  });

  it('promotes map_direction only when direction is absent', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadProjectData(legacyProject({ map_direction: '3' }));

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.direction).toBe('3');
    expect(npc.properties.map_direction).toBeUndefined();
  });

  it('prefers a legacy map_direction over a leaked stance direction', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadProjectData(legacyProject({ map_direction: '3', direction: '5' }));

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.direction).toBe('3');
    expect(npc.properties.map_direction).toBeUndefined();
    const block = npcBlock(editor.generateFlareMapTxt({ mapName: 'Legacy direction' }));
    expect(block).toContain('direction=3');
    expect(block).not.toContain('direction=5');
  });
});
