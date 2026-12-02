// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { TileMapEditor } from './TileMapEditor';

/** jsdom has no 2D context; the editor only needs one that accepts calls. */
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

function makeEditor(): TileMapEditor {
  const editor = new TileMapEditor(canvasWithFakeContext());
  editor.setMapSize(4, 4);
  return editor;
}

const treesImage = { width: 32, height: 32, naturalWidth: 32, naturalHeight: 32 } as HTMLImageElement;

describe('new map palette slots', () => {
  it('keeps the project tileset slots but starts with empty painting data', () => {
    const editor = makeEditor();
    const tabId = editor.createLayerTab('background', 'Trees');
    const tab = editor.getLayerTabs('background').find((t) => t.id === tabId)!;
    tab.tileset = { image: treesImage, fileName: 'trees.png', columns: 2, rows: 2, count: 4 };
    tab.detectedTiles = new Map([[1, { sourceX: 0, sourceY: 0, width: 16, height: 16 }]]);
    tab.data = new Array(16).fill(9);
    editor.setActiveLayerTab('background', tabId);

    // Simulate paint on the old map.
    const background = editor.getLayers().find((layer) => layer.type === 'background')!;
    background.data[0] = 3;

    editor.resetForNewProject(8, 6);

    const slots = editor.getLayerTabs('background');
    const carried = slots.find((t) => t.name === 'Trees');
    expect(carried).toBeDefined();
    expect(carried!.tileset?.fileName).toBe('trees.png');
    expect(editor.getLayerTilesetImage('background')).toBe(treesImage);
    expect(editor.getActiveLayerTabId('background')).toBe(tabId);
    expect(slots.every((t) => t.data?.every((v) => v === 0))).toBe(true);
    expect(carried!.data).toHaveLength(8 * 6);

    const freshBackground = editor.getLayers().find((layer) => layer.type === 'background')!;
    expect(freshBackground.data.every((v) => v === 0)).toBe(true);
    expect(freshBackground.data).toHaveLength(8 * 6);
  });
});
