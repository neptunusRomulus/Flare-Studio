// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { importMapText } from '../adapters/flare/flareAdapter.cjs';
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

const MAP = `[header]
width=2
height=2
tilewidth=64
tileheight=32
hero_pos=0,0
title=Layer order test

[tilesets]
tileset=images/tilesets/ground.png,64,32,0,0

[layer]
type=background
format=dec
data=
1,1
1,1

[layer]
type=snowtop
format=dec
data=
0,3
3,0

[layer]
type=object
format=dec
data=
2,0
0,2

[layer]
type=background_fringe
format=dec
data=
0,4
4,0

[layer]
type=collision
format=dec
data=
5,1
2,6
`;

function exportedLayerTypes(editor: TileMapEditor): string[] {
  const imported = importMapText(editor.generateFlareMapTxt()) as { layers: Array<{ type: string }> };
  return imported.layers.map(layer => layer.type);
}

function flareLayerTypes(editor: TileMapEditor): string[] {
  const known = new Set(['background', 'object', 'collision', 'snowtop', 'background_fringe', 'glow', 'fogtop']);
  return editor.getLayers()
    .filter((layer: { type: string }) => known.has(layer.type))
    .map((layer: { type: string }) => layer.type);
}

describe('map layer editing', () => {
  it('preserves authored layer order, collision 5/6 and the raw tileset header', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP);
    expect(exportedLayerTypes(editor)).toEqual([
      'background',
      'snowtop',
      'object',
      'background_fringe',
      'collision',
    ]);
    const text = editor.generateFlareMapTxt();
    expect(text).toContain('tileset=images/tilesets/ground.png,64,32,0,0');
    expect(text).toContain('5,1\n2,6');
  });

  it('replaces stale extra layers when another raw map is opened', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP);
    expect(flareLayerTypes(editor)).toContain('snowtop');
    editor.loadFlareMapTxt(`[header]
width=1
height=1
hero_pos=0,0
title=Simple

[layer]
type=background
data=
0
`);
    expect(flareLayerTypes(editor)).toEqual(['background', 'collision']);
  });

  it('adds, renames, moves and deletes extra tile layers while protecting core layers', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(`[header]
width=1
height=1
hero_pos=0,0
title=Edit layers

[layer]
type=background
data=
0

[layer]
type=object
data=
0

[layer]
type=collision
data=
0
`);
    expect(editor.addCustomLayer('glow')).toBe(true);
    expect(editor.addCustomLayer('glow')).toBe(false);
    expect(editor.addCustomLayer('collision')).toBe(false);
    expect(editor.addCustomLayer('bad name')).toBe(false);
    expect(exportedLayerTypes(editor)).toEqual(['background', 'glow', 'object', 'collision']);

    const glow = editor.getLayers().find((layer: { type: string }) => layer.type === 'glow')!;
    expect(editor.renameCustomLayer(glow.id, 'fogtop')).toBe(true);
    expect(editor.renameCustomLayer(glow.id, 'background')).toBe(false);
    expect(exportedLayerTypes(editor)).toEqual(['background', 'fogtop', 'object', 'collision']);

    expect(editor.moveLayer(glow.id, -1)).toBe(true);
    expect(exportedLayerTypes(editor)).toEqual(['fogtop', 'background', 'object', 'collision']);
    expect(editor.moveLayer(glow.id, 1)).toBe(true);
    expect(exportedLayerTypes(editor)).toEqual(['background', 'fogtop', 'object', 'collision']);

    expect(editor.deleteLayer(glow.id)).toBe(true);
    expect(exportedLayerTypes(editor)).toEqual(['background', 'object', 'collision']);
    const core = editor.getLayers().find((layer: { type: string }) => layer.type === 'object')!;
    expect(editor.deleteLayer(core.id)).toBe(false);
  });
});
