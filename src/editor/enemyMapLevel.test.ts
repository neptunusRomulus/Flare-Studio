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

const MAP = `[header]
width=4
height=4
tilewidth=64
tileheight=64
orientation=orthogonal
hero_pos=0,0
title=Level test

[layer]
type=background
format=dec
data=
0,0,0,0
0,0,0,0
0,0,0,0
0,0,0,0

[enemy]
type=enemy
category=goblin
level=5
location=1,1,1,1
number=1
`;

describe('enemy map level', () => {
  it('loads a map level as an instance override, not a preset level', () => {
    const editor = new TileMapEditor(canvasWithFakeContext());
    editor.loadFlareMapTxt(MAP);
    const enemy = editor.getMapObjects().find((object) => object.type === 'enemy')!;
    expect(enemy.properties.map_level).toBe('5');
    expect(enemy.properties.level).toBeUndefined();

    // A preset level hydrated from enemies/*.txt must not override the placement.
    editor.updateMapObject(enemy.id, { level: 1 });
    const text = editor.generateFlareMapTxt({ mapName: 'Level test' });
    const enemyBlock = text.slice(text.indexOf('[enemy]'));
    expect(enemyBlock).toContain('level=5');
  });
});
