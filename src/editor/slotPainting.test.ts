// @vitest-environment jsdom
import { describe, it, expect } from 'vitest';
import { TileMapEditor } from './TileMapEditor';
import { handleTileClick, handleShapeEnd, type ToolInputHost } from './tileMap/toolInput';

interface DrawCall {
  image: unknown;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

interface SlotSpec {
  fileName: string;
  image: HTMLImageElement;
  /** local gid -> source rect inside this slot's image */
  tiles: Record<number, { sourceX: number; sourceY: number; width: number; height: number }>;
}

function fakeCtx(draws: DrawCall[]): CanvasRenderingContext2D {
  const noop = () => undefined;
  const target: Record<string, unknown> = {};
  const ctx = new Proxy(target, {
    get(t, prop) {
      if (prop === 'canvas') return null;
      if (prop === 'measureText') return () => ({ width: 0 });
      if (prop === 'createLinearGradient') return () => ({ addColorStop: noop });
      if (prop === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      if (prop === 'drawImage') {
        return (image: unknown, sx?: number, sy?: number, sw?: number, sh?: number) => {
          draws.push({ image, sx: sx ?? 0, sy: sy ?? 0, sw: sw ?? 0, sh: sh ?? 0 });
        };
      }
      if (prop in t) return t[prop as string];
      return noop;
    },
    set(t, prop, value) {
      t[prop as string] = value;
      return true;
    },
  });
  return ctx as unknown as CanvasRenderingContext2D;
}

function makeSlot(fileName: string, tiles: SlotSpec['tiles']): SlotSpec {
  return {
    fileName,
    image: { width: 64, height: 64, naturalWidth: 64, naturalHeight: 64 } as unknown as HTMLImageElement,
    tiles,
  };
}

function makeEditor(size = 4) {
  const draws: DrawCall[] = [];
  const canvas = document.createElement('canvas');
  (canvas as unknown as { getContext: () => CanvasRenderingContext2D }).getContext = () => fakeCtx(draws);
  const editor = new TileMapEditor(canvas);
  editor.setMapSize(size, size);
  const host = editor as unknown as ToolInputHost;
  const redraw = () => (editor as unknown as { draw(): void }).draw();
  return { editor, host, draws, redraw };
}

/** Attach a tileset to one slot (layer tab) of a layer. */
function useSlot(editor: TileMapEditor, layerType: string, slot: SlotSpec): void {
  let tabs = editor.getLayerTabs(layerType);
  if (tabs.length === 0) {
    editor.createLayerTab(layerType);
    tabs = editor.getLayerTabs(layerType);
  }
  let tab = tabs[0];
  if (slot.fileName !== tabs[0].tileset?.fileName) {
    // First call keeps the default slot; later calls add a new slot.
    const existing = tabs.find((t) => t.tileset?.fileName === slot.fileName);
    if (existing) {
      tab = existing;
    } else if (!tabs[0].tileset) {
      tab = tabs[0];
    } else {
      const id = editor.createLayerTab(layerType);
      tab = editor.getLayerTabs(layerType).find((t) => t.id === id) ?? tabs[0];
    }
  }
  tab.tileset = {
    image: slot.image,
    fileName: slot.fileName,
    columns: 2,
    rows: 2,
    count: 4,
    tileWidth: 32,
    tileHeight: 32,
    spacing: 0,
    margin: 0,
  };
  tab.detectedTiles = new Map(
    Object.entries(slot.tiles).map(([gid, rect]) => [Number(gid), { ...rect }]),
  );
  editor.setActiveLayerTab(layerType, tab.id);
}

const slotA = makeSlot('grass.png', {
  1: { sourceX: 0, sourceY: 0, width: 32, height: 32 },
  2: { sourceX: 32, sourceY: 0, width: 32, height: 32 },
});
const slotB = makeSlot('stone.png', {
  1: { sourceX: 0, sourceY: 32, width: 32, height: 32 },
  2: { sourceX: 32, sourceY: 32, width: 32, height: 32 },
});

describe('painting with different tileset slots', () => {
  it('bucket fill keeps the slot it was painted with after switching slots', () => {
    const { editor, host, draws, redraw } = makeEditor();

    useSlot(editor, 'background', slotA);
    host.setCurrentLayerActiveGid(1);
    handleTileClick(host, 0, 0, false); // one grass tile

    useSlot(editor, 'background', slotB);
    host.setCurrentLayerActiveGid(1);
    editor.setCurrentTool('bucket');
    handleTileClick(host, 3, 3, false); // stone fills the empty rest

    // Back to the grass slot: the stone area must stay stone.
    useSlot(editor, 'background', slotA);
    draws.length = 0;
    redraw();

    const grassDraws = draws.filter((d) => d.image === slotA.image);
    const stoneDraws = draws.filter((d) => d.image === slotB.image);
    expect(grassDraws).toHaveLength(1);
    expect(stoneDraws).toHaveLength(15);
    expect(stoneDraws.every((d) => d.sy === 32)).toBe(true);
  });

  it('shape painting keeps the slot it was painted with after switching slots', () => {
    const { editor, host, draws, redraw } = makeEditor();

    useSlot(editor, 'background', slotA);
    host.setCurrentLayerActiveGid(1);
    host.shapeDrawing.preview = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 }];
    host.shapeDrawing.active = true;
    host.isDrawingShape = true;
    handleShapeEnd(host);

    useSlot(editor, 'background', slotB);
    draws.length = 0;
    redraw();

    expect(draws.filter((d) => d.image === slotA.image)).toHaveLength(4);
    expect(draws.filter((d) => d.image === slotB.image)).toHaveLength(0);
  });

  it('placed object sprites keep the slot they were placed with after switching slots', () => {
    const { editor, host, draws, redraw } = makeEditor();
    editor.setActiveLayer(7); // Object layer

    useSlot(editor, 'object', slotA);
    host.setCurrentLayerActiveGid(1);
    handleTileClick(host, 0, 0, false);

    useSlot(editor, 'object', slotB);
    draws.length = 0;
    redraw();

    expect(draws.filter((d) => d.image === slotA.image)).toHaveLength(1);
    expect(draws.filter((d) => d.image === slotB.image)).toHaveLength(0);
  });

  it('the same gid from two slots keeps its own source rect', () => {
    const { editor, host, draws, redraw } = makeEditor();
    editor.setActiveLayer(7);

    useSlot(editor, 'object', slotA);
    host.setCurrentLayerActiveGid(1);
    handleTileClick(host, 0, 0, false);

    useSlot(editor, 'object', slotB);
    host.setCurrentLayerActiveGid(1);
    handleTileClick(host, 2, 2, false);

    draws.length = 0;
    redraw();

    const rectsA = draws.filter((d) => d.image === slotA.image).map((d) => `${d.sx},${d.sy}`);
    const rectsB = draws.filter((d) => d.image === slotB.image).map((d) => `${d.sx},${d.sy}`);
    expect(rectsA).toEqual(['0,0']);
    expect(rectsB).toEqual(['0,32']);
  });

  it('restores per-cell slot keys when the saved map has another size than the editor', () => {
    const { editor } = makeEditor(4);
    const data = new Array(9).fill(0);
    data[0] = 1;
    data[1] = 2;
    editor.loadProjectData({
      name: 'Saved',
      width: 3,
      height: 3,
      layers: [
        { id: 1, name: 'Background', type: 'background', data: [...data], visible: true, transparency: 1 },
      ],
      activeLayerId: 1,
      layerCellTilesetKeys: {
        background: ['grass.png', 'stone.png', null, null, null, null, null, null, null],
      },
      layerTabs: {
        background: [{ id: 1, name: 'Slot 1', data: [...data] }],
      },
      layerActiveTabId: { background: 1 },
    } as unknown as Parameters<TileMapEditor['loadProjectData']>[0]);

    const keys = (editor as unknown as { layerCellTilesetKey: Map<string, Array<string | null>> })
      .layerCellTilesetKey.get('background');
    expect(keys).toHaveLength(9);
    expect(keys?.[0]).toBe('grass.png');
    expect(keys?.[1]).toBe('stone.png');
  });
});
