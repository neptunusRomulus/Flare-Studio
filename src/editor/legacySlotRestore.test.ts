// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { TileMapEditor, type EditorProjectData, type SerializedDetectedTile } from './TileMapEditor';

/**
 * Maps painted by Studio builds that stored the slot list without a tileset on each
 * tab keep the tileset only in the legacy `tilesets[]` array, whose fileName embeds
 * the slot id (`background_tab2_tileset_grassland.png`). Opening such a map put the
 * image back on the layer, but not on the slot; the first layer switch then ran the
 * "slot without a tileset" path, which dropped the image and left both the palette
 * and the painted cells empty.
 */

interface DrawCall {
  image: unknown;
  sx: number;
  sy: number;
  sw: number;
  sh: number;
}

class StubImage {
  width = 192;
  height = 96;
  naturalWidth = 192;
  naturalHeight = 96;
  complete = false;
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  private currentSrc = '';
  addEventListener(type: string, cb: () => void): void {
    if (type === 'load') this.onload = cb;
  }
  removeEventListener(): void {
    // no listeners to drop
  }
  get src(): string {
    return this.currentSrc;
  }
  set src(value: string) {
    this.currentSrc = value;
    queueMicrotask(() => {
      this.complete = true;
      this.onload?.();
    });
  }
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

const SLOT_FILE = 'background_tab2_tileset_grassland.png';
const DETECTED: SerializedDetectedTile[] = [
  [18, { sourceX: 96, sourceY: 0, width: 192, height: 96, originX: 96, originY: 96 }],
];

function legacyProject(): EditorProjectData {
  const tile = (gid: number) => ({ data: [gid, gid, 0, 0] });
  return {
    name: 'm1',
    width: 2,
    height: 2,
    tileSize: 32,
    tileHeight: 32,
    activeLayerId: 6, // the saved map was left on the collision layer
    layers: [
      { id: 6, name: 'Collision', type: 'collision', visible: true, ...tile(0) },
      { id: 7, name: 'Object', type: 'object', visible: true, ...tile(0) },
      { id: 8, name: 'Background', type: 'background', visible: true, ...tile(18) },
    ],
    // Slots exist, but none of them carries a tileset any more.
    layerTabs: {
      background: [
        { id: 2, name: 'Tab 1', data: [18, 18, 0, 0] },
        { id: 3, name: 'Tab 2', data: [0, 0, 0, 0] },
      ],
    },
    layerActiveTabId: { background: 2 },
    layerCellTilesetKeys: { background: [SLOT_FILE, SLOT_FILE, null, null] },
    tilesets: (['background', 'object'] as const).map((layerType) => ({
      layerType,
      fileName: SLOT_FILE,
      name: 'background_tab2_tileset_grassland',
      columns: 1,
      rows: 1,
      count: 1,
      tileWidth: 192,
      tileHeight: 96,
      spacing: 0,
      margin: 0,
      sourcePath: 'tileset_grassland.png',
      detectedTiles: DETECTED,
    })),
    tilesetImages: { [SLOT_FILE]: 'data:image/png;base64,AAAA' },
    objects: [],
    assetRecords: [],
    objectInstances: [],
  } as EditorProjectData;
}

function makeEditor() {
  const draws: DrawCall[] = [];
  const canvas = document.createElement('canvas');
  (canvas as unknown as { getContext: () => CanvasRenderingContext2D }).getContext = () => fakeCtx(draws);
  const editor = new TileMapEditor(canvas);
  return { editor, draws };
}

const flush = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

describe('opening a map whose slots lost their tileset', () => {
  const originalImage = globalThis.Image;

  beforeEach(() => {
    globalThis.Image = StubImage as unknown as typeof Image;
  });

  afterEach(() => {
    globalThis.Image = originalImage;
  });

  it('keeps the slot tileset and the painted cells after switching collision and back', async () => {
    const { editor, draws } = makeEditor();
    editor.loadProjectData(legacyProject());
    await flush();

    // The slot that owns the painted cells knows its tileset again.
    const slot = editor.getLayerTabs('background').find((tab) => tab.id === 2);
    expect(slot?.tileset?.fileName).toBe(SLOT_FILE);
    expect(slot?.tileset?.image).toBeTruthy();

    editor.setActiveLayer(6); // collision
    editor.setActiveLayer(7); // object: the reported first break
    editor.setActiveLayer(8); // background
    draws.length = 0;
    (editor as unknown as { draw(): void }).draw();

    const image = editor.getLayerTabs('background').find((tab) => tab.id === 2)?.tileset?.image;
    expect(image).toBeTruthy();
    // Both painted cells still render, from the slot's own tileset.
    expect(draws.filter((call) => call.image === image)).toHaveLength(2);
  });

  it('adopts a synthesized tileset into the active slot when the save has no cell keys', async () => {
    const project = legacyProject();
    project.activeLayerId = 8; // left on the background layer
    project.tilesets = [
      {
        layerType: 'background',
        fileName: 'tileset_grassland.png',
        name: 'tileset_grassland',
        columns: 1,
        rows: 1,
        count: 1,
        tileWidth: 192,
        tileHeight: 96,
        spacing: 0,
        margin: 0,
        sourcePath: 'images/tilesets/tileset_grassland.png',
        detectedTiles: DETECTED,
      },
    ];
    project.tilesetImages = { 'tileset_grassland.png': 'data:image/png;base64,AAAA' };
    (project as unknown as { layerCellTilesetKeys?: Record<string, Array<string | null>> }).layerCellTilesetKeys = {};

    const { editor } = makeEditor();
    editor.loadProjectData(project);
    await flush();

    editor.setActiveLayer(6);
    editor.setActiveLayer(7);
    editor.setActiveLayer(8);
    const active = editor.getLayerTabs('background').find((tab) => tab.id === 2);
    expect(active?.tileset?.image).toBeTruthy();
    expect(active?.tileset?.fileName).toBe('tileset_grassland.png');
  });

  it('does not swap the tilesets when the two layers had different ones', async () => {
    const project = legacyProject();
    project.layers = [
      { id: 6, name: 'Collision', type: 'collision', visible: true, data: [0, 0, 0, 0] },
      { id: 7, name: 'Object', type: 'object', visible: true, data: [0, 0, 0, 0] },
      { id: 8, name: 'Background', type: 'background', visible: true, data: [18, 18, 0, 0] },
    ];
    project.tilesets = [
      project.tilesets![0],
      { ...project.tilesets![1], fileName: 'background_tab2_dungeon.png', name: 'background_tab2_dungeon' },
    ];
    project.tilesetImages = {
      [SLOT_FILE]: 'data:image/png;base64,AAAA',
      'background_tab2_dungeon.png': 'data:image/png;base64,BBBB',
    };

    const { editor } = makeEditor();
    editor.loadProjectData(project);
    await flush();

    // The slot keeps the grassland it owns, and the Object layer's own tileset is
    // still saved instead of being replaced by the adopted one.
    expect(editor.getLayerTabs('background').find((tab) => tab.id === 2)?.tileset?.fileName).toBe(SLOT_FILE);
    const saved = editor.getProjectData();
    expect(saved.tilesets?.some((ts) => ts.layerType === 'object' && ts.fileName === 'background_tab2_dungeon.png')).toBe(true);
  });

  it('loads a tileset that names no layer onto the active slot', async () => {
    // A map saved with an empty tilesets[] gets one synthesized from the first image in
    // the project, and that entry carries no layerType. Skipping it left the palette
    // and the second map's slot empty.
    const project = legacyProject();
    project.activeLayerId = 8;
    project.layerTabs = { background: [{ id: 10, name: 'Tab 1', data: [0, 0, 0, 0] }] };
    project.layerActiveTabId = { background: 10 };
    (project as unknown as { layerCellTilesetKeys?: Record<string, Array<string | null>> }).layerCellTilesetKeys = {};
    project.tilesets = [
      {
        fileName: SLOT_FILE,
        name: 'background_tab2_tileset_grassland',
        columns: 1,
        rows: 1,
        count: 1,
        tileWidth: 192,
        tileHeight: 96,
        spacing: 0,
        margin: 0,
      },
    ];
    project.tilesetImages = { [SLOT_FILE]: 'data:image/png;base64,AAAA' };

    const { editor } = makeEditor();
    editor.loadProjectData(project);
    await flush();

    const slot = editor.getLayerTabs('background').find((tab) => tab.id === 10);
    expect(slot?.tileset?.image).toBeTruthy();
    // The slot keeps the real image file name, so export still points at a file on disk.
    expect(slot?.tileset?.fileName).toBe(SLOT_FILE);
    // A gid is selected, so painting is not silently blocked.
    expect((editor as unknown as { getCurrentLayerActiveGid(): number }).getCurrentLayerActiveGid()).toBe(1);

    // The layer switch that used to empty the palette keeps it.
    editor.setActiveLayer(6);
    editor.setActiveLayer(7);
    editor.setActiveLayer(8);
    expect(editor.getLayerTabs('background').find((tab) => tab.id === 10)?.tileset?.image).toBeTruthy();
  });

  it('keeps the project slots and their tilesets when a new map is created', async () => {
    const { editor } = makeEditor();
    editor.loadProjectData(legacyProject());
    await flush();
    expect(editor.getLayerTabs('background').find((tab) => tab.id === 2)?.tileset?.image).toBeTruthy();

    editor.resetForNewProject(6, 6);
    editor.setMapName('m3');
    editor.setMapSize(6, 6);

    const carried = editor.getLayerTabs('background').find((tab) => tab.id === 2);
    expect(carried?.tileset?.image).toBeTruthy();
    expect(carried?.data?.filter((gid) => gid > 0)).toHaveLength(0);

    const saved = editor.getProjectData();
    const savedTab = saved.layerTabs?.background?.find((entry) => entry.id === 2);
    expect(savedTab?.tileset?.fileName).toBe(SLOT_FILE);
    expect(Object.keys(saved.tilesetImages ?? {})).toContain(SLOT_FILE);
  });

  it('saves the adopted tileset back onto the slot so it is not lost again', async () => {
    const { editor } = makeEditor();
    editor.loadProjectData(legacyProject());
    await flush();

    const saved = editor.getProjectData();
    const tab = saved.layerTabs?.background?.find((entry) => entry.id === 2);
    expect(tab?.tileset?.fileName).toBe(SLOT_FILE);
  });
});
