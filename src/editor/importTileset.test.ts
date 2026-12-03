// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  TEMPLATE_LAYER_TYPES,
  importTemplateTilesets,
  type TilesetImportEditor,
} from './importTileset';

const PNG = `data:image/png;base64,${btoa('fake-png')}`;
const PROJECT = '/p/My Game';

type Tab = { id: number; tileset?: { sourcePath?: string | null } | null };

function fakeEditor() {
  const tabs = new Map<string, Tab[]>();
  const calls: Array<{ layerType: string; tabId: number; name: string }> = [];
  let next = 1;
  const editor: TilesetImportEditor = {
    getLayerTabs: (layerType) => tabs.get(layerType) || [],
    getActiveLayerTabId: () => null,
    createLayerTab: (layerType) => {
      const id = next++;
      const list = tabs.get(layerType) || [];
      list.push({ id });
      tabs.set(layerType, list);
      return id;
    },
    setActiveLayerTab: () => {},
    importBrushImageToLayerTab: async (layerType, tabId, file) => {
      calls.push({ layerType, tabId, name: file.name });
      const tab = (tabs.get(layerType) || []).find((t) => t.id === tabId);
      if (tab) tab.tileset = { sourcePath: null };
    },
  };
  return { editor, tabs, calls };
}

function fakeApi(files: Array<{ name: string; path: string }>, options: { exists?: boolean } = {}) {
  const written: Array<{ path: string; dataUrl: string }> = [];
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    listTemplateTilesets: vi.fn(async () => ({ ok: true, dataPath: '/flare', dir: '/flare/mods/fantasycore/images/tilesets', files })),
    readFileAsDataURL: vi.fn(async (filePath: string) => (filePath.endsWith('.png') ? PNG : null)),
    fileExists: vi.fn(async () => options.exists ?? false),
    writeFileFromDataURL: vi.fn(async (filePath: string, dataUrl: string) => {
      written.push({ path: filePath, dataUrl });
      return true;
    }),
  };
  return { written };
}

afterEach(() => {
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

describe('template tileset import', () => {
  it('imports every fantasycore tileset into each painting group and copies it into the project', async () => {
    const { editor, calls } = fakeEditor();
    const { written } = fakeApi([
      { name: 'tileset_grassland.png', path: '/flare/mods/fantasycore/images/tilesets/tileset_grassland.png' },
      { name: 'tileset_dungeon.png', path: '/flare/mods/fantasycore/images/tilesets/tileset_dungeon.png' },
    ]);

    const result = await importTemplateTilesets(editor, '/flare/AppRun', PROJECT);

    expect(result.imported).toEqual(['tileset_grassland.png', 'tileset_dungeon.png']);
    expect(result.failed).toEqual([]);
    for (const layerType of TEMPLATE_LAYER_TYPES) {
      expect(calls.filter((c) => c.layerType === layerType).map((c) => c.name)).toEqual([
        'tileset_grassland.png',
        'tileset_dungeon.png',
      ]);
    }
    expect(written.map((w) => w.path)).toEqual([
      `${PROJECT}/images/tilesets/tileset_grassland.png`,
      `${PROJECT}/images/tilesets/tileset_dungeon.png`,
    ]);
  });

  it('points the tab at the project copy so maps export project-relative paths', async () => {
    const { editor, tabs } = fakeEditor();
    fakeApi([{ name: 'tileset_cave.png', path: '/flare/mods/fantasycore/images/tilesets/tileset_cave.png' }]);

    await importTemplateTilesets(editor, '/flare/AppRun', PROJECT, ['background']);

    expect(tabs.get('background')?.[0].tileset?.sourcePath).toBe('images/tilesets/tileset_cave.png');
  });

  it('keeps an existing project file instead of overwriting it', async () => {
    const { editor } = fakeEditor();
    const { written } = fakeApi(
      [{ name: 'tileset_cave.png', path: '/flare/mods/fantasycore/images/tilesets/tileset_cave.png' }],
      { exists: true },
    );

    await importTemplateTilesets(editor, '/flare/AppRun', PROJECT, ['background']);

    expect(written).toEqual([]);
  });

  it('reports a tileset whose bytes are unreadable', async () => {
    const { editor } = fakeEditor();
    fakeApi([{ name: 'tileset_cave.png', path: '/flare/mods/fantasycore/images/tilesets/tileset_cave.png' }]);
    (window.electronAPI as unknown as { readFileAsDataURL: () => Promise<null> }).readFileAsDataURL = async () => null;

    const result = await importTemplateTilesets(editor, '/flare/AppRun', PROJECT, ['background']);

    expect(result.imported).toEqual([]);
    expect(result.failed).toEqual(['tileset_cave.png']);
  });
});
