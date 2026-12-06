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
    expect(npc.properties.map_direction).toBe('3');

    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Direction test' }))).toContain('direction=3');
  });

  it('does not export a preset stance direction as the map facing', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP_WITHOUT_DIRECTION);
    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;

    // Hydrating a preset copies its stance direction onto the placement object.
    editor.updateMapObject(npc.id, { properties: { ...npc.properties, direction: '5' } });

    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Direction test' }))).not.toContain('direction=');
  });

  it('imports an old Studio spawn_direction as the placement facing', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP_WITH_SPAWN_DIRECTION);
    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.map_direction).toBe('0');

    const block = npcBlock(editor.generateFlareMapTxt({ mapName: 'Direction test' }));
    expect(block).toContain('direction=0');
    expect(block).not.toContain('spawn_direction');
  });

  it('prefers map_direction over a hydrated preset stance direction', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP_WITH_DIRECTION);
    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;

    editor.updateMapObject(npc.id, { properties: { ...npc.properties, direction: '5' } });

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

  it('migrates a pre-split placement direction to map_direction', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadProjectData(legacyProject({ direction: '3' }));

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.map_direction).toBe('3');
    expect(npc.properties.direction).toBeUndefined();
    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Legacy direction' }))).toContain('direction=3');
  });

  it('migrates an old Studio spawn_direction to map_direction', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadProjectData(legacyProject({ spawn_direction: '0' }));

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.map_direction).toBe('0');
    expect(npc.properties.spawn_direction).toBeUndefined();
    expect(npcBlock(editor.generateFlareMapTxt({ mapName: 'Legacy direction' }))).toContain('direction=0');
  });

  it('drops a leaked preset stance when map_direction already exists', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadProjectData(legacyProject({ map_direction: '3', direction: '5' }));

    const npc = editor.getMapObjects().find((object) => object.type === 'npc')!;
    expect(npc.properties.map_direction).toBe('3');
    expect(npc.properties.direction).toBeUndefined();
    const block = npcBlock(editor.generateFlareMapTxt({ mapName: 'Legacy direction' }));
    expect(block).toContain('direction=3');
    expect(block).not.toContain('direction=5');
  });
});
