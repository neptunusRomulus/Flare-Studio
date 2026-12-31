import { describe, expect, it } from 'vitest';
import type { MapObject, TileLayer } from '@/types';
import { drawTiles, engineLayerRenderOrder, type RenderDrawHost } from './renderDraw';

function layer(type: string, data: number[], id = 1): TileLayer {
  return { id, name: type, type, data, visible: true, transparency: 1 };
}

function makeHost(tileLayers: TileLayer[], log: string[]): RenderDrawHost {
  const objects: MapObject[] = [
    { id: 1, name: 'Actor', type: 'npc', x: 0, y: 0, width: 1, height: 1, properties: {} },
    { id: 2, name: 'Event', type: 'event', x: 1, y: 1, width: 1, height: 1, properties: {} },
  ];
  const ctx = {
    globalAlpha: 1,
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    closePath: () => {},
    stroke: () => {},
    fill: () => {},
    arc: () => {},
    fillText: () => {},
  };
  const host = {
    ctx,
    tileLayers,
    mapWidth: 3,
    mapHeight: 3,
    tileSizeX: 64,
    tileSizeY: 32,
    zoom: 1,
    objects,
    objectInstances: new Map(),
    placedSpriteObjects: new Map(),
    objectLayerTypes: ['object', 'npc', 'enemy', 'event'],
    assetRecords: new Map(),
    layerTabs: new Map(),
    layerActiveTabId: new Map(),
    layerCellTilesetKey: new Map(),
    layerTileData: new Map(),
    detectedTileData: new Map(),
    heroX: 0,
    heroY: 2,
    hoverX: -1,
    hoverY: -1,
    isDarkMode: false,
    isDraggingActor: false,
    draggingActorId: null,
    findTabForCellKey: () => undefined,
    getLayerTilesetOrFallback: (layerType: string) => ({
      image: null,
      fileName: layerType,
      columns: 1,
      rows: 1,
      count: 1,
    }),
    getObjectInstancesByLayer: () => [],
    actorUsesPlaceholder: (object: MapObject) => object.type === 'npc',
    getActorLayerType: () => 'npc' as const,
    getActorSprite: () => null,
    getHeroSprite: () => null,
    isTallSprite: () => true,
    mapToScreen: () => ({ x: 0, y: 0 }),
    drawGroundTile: (x: number, y: number, gid: number, tileset: { fileName: string | null }) => {
      log.push(`ground:${tileset.fileName}:${gid}@${x},${y}`);
    },
    drawObjectSprite: (x: number, y: number, gid: number, tileset: { fileName: string | null }) => {
      log.push(`object:${tileset.fileName}:${gid}@${x},${y}`);
    },
    drawActorPlaceholder: () => {
      log.push('actor');
    },
    drawEventPlaceholder: () => {
      log.push('event');
    },
    drawActorIcon: () => {},
    drawHeroIcon: () => {
      log.push('hero');
    },
  };
  return host as unknown as RenderDrawHost;
}

describe('engineLayerRenderOrder', () => {
  it('keeps an already engine-ordered layer list', () => {
    const layers = ['background', 'object', 'snowtop'].map((type, i) => layer(type, [0], i));
    expect(engineLayerRenderOrder(layers).map((l) => l.type)).toEqual(['background', 'object', 'snowtop']);
  });

  it('preserves any authored layer order, including background-like names after object', () => {
    const layers = ['collision', 'background', 'object', 'snowtop', 'background_fringe'].map((type, i) => layer(type, [0], i));
    expect(engineLayerRenderOrder(layers).map((l) => l.type)).toEqual([
      'collision',
      'background',
      'object',
      'snowtop',
      'background_fringe',
    ]);
  });
});

describe('drawTiles', () => {
  it('draws ground layers flat, Y-sorts object tiles, draws actors/events/hero above them, then draws post layers', () => {
    const log: string[] = [];
    const background = layer('background', [1, 0, 0, 0, 0, 0, 0, 0, 0], 1);
    const object = layer('object', [0, 2, 0, 3, 0, 0, 0, 0, 0], 2);
    const snowtop = layer('snowtop', [0, 0, 0, 0, 0, 0, 0, 0, 4], 3);
    const host = makeHost([background, object, snowtop], log);

    drawTiles(host);

    expect(log).toEqual([
      'ground:background:1@0,0',
      'object:object:2@1,0',
      'object:object:3@0,1',
      'actor',
      'event',
      'hero',
      'ground:snowtop:4@2,2',
    ]);
  });

  it('does not promote tall ground tiles into the Y-sorted object pass', () => {
    const log: string[] = [];
    const background = layer('background', [1, 0, 0, 0, 0, 0, 0, 0, 0], 1);
    const object = layer('object', [0, 0, 0, 0, 0, 0, 0, 0, 0], 2);
    const host = makeHost([background, object], log);

    drawTiles(host);

    expect(log[0]).toBe('ground:background:1@0,0');
    expect(log.filter((entry) => entry.startsWith('object:background'))).toEqual([]);
  });

  it('keeps actor tiles from npc layers in the object pass', () => {
    const log: string[] = [];
    const npc = layer('npc', [7, 0, 0, 0, 0, 0, 0, 0, 0], 1);
    const background = layer('background', [1, 0, 0, 0, 0, 0, 0, 0, 0], 2);
    const object = layer('object', [0, 0, 0, 0, 0, 0, 0, 0, 0], 3);
    const host = makeHost([npc, background, object], log);

    drawTiles(host);

    expect(log[0]).toBe('ground:background:1@0,0');
    expect(log).toContain('object:npc:7@0,0');
  });
});
