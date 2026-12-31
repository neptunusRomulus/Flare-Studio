import type { AssetRecord, MapObject, ObjectInstance, Stamp, TileLayer } from '@/types';
import type { LayerTilesetEntry } from '../TileMapEditor';
import { COLLISION_LAYER_TYPE } from './constants';
import { collisionMinimapKind } from '@/editor/collisionValues';
import { tileDrawTopLeft } from '../tilesetDef';
import { drawSpriteLayers, type SpriteLayers } from './actorSprites';
import type { VisibleMapBounds } from './viewportBounds';

export interface RenderDrawHost {
  activeEventPreview: { x: number; y: number; width: number; height: number } | null;
  activeHotspotPreview: { x: number; y: number; width: number; height: number } | null;
  activeStamp: import('@/types').Stamp | null;
  actorUsesPlaceholder(object: MapObject): boolean;
  isObjectHidden?(object: MapObject): boolean;
  assetRecords: Map<string, AssetRecord>;
  ctx: CanvasRenderingContext2D;
  detectedTileData: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number; }>;
  draggingActorId: number | null;
  drawActorIcon(centerX: number, centerY: number, actorType: 'npc' | 'enemy'): void;
  drawActorPlaceholder(object: MapObject, actorType: 'npc' | 'enemy'): void;
  drawEventPlaceholder(event: MapObject): void;
  drawGroundTile(x: number, y: number, gid: number, layerTileset: { image: HTMLImageElement | null; fileName: string | null; columns: number; rows: number; count: number }, layerTileData: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>): void;
  drawHeroIcon(centerX: number, centerY: number): void;
  drawObjectSprite(x: number, y: number, gid: number, layerTileset: { image: HTMLImageElement | null; fileName: string | null; columns: number; rows: number; count: number }, layerTileData: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>): void;
  findTabForCellKey<T extends { tileset?: { fileName?: string | null } | null }>(tabs: T[], key: string | null): T | undefined;
  getActorLayerType(object: MapObject): 'npc' | 'enemy' | null;
  getLayerTilesetOrFallback(layerType: string): LayerTilesetEntry | null;
  getActorSprite(object: MapObject): SpriteLayers | null;
  getContentVersion?(): number;
  getHeroSprite(): SpriteLayers | null;
  getObjectInstancesByLayer(layerId: string): ObjectInstance[];
  getVisibleMapBounds?(marginCells?: number): VisibleMapBounds | null;
  heroX: number;
  heroY: number;
  hoverX: number;
  hoverY: number;
  isDarkMode: boolean;
  isDraggingActor: boolean;
  isInteractionSettled?(): boolean;
  isPointerDown?(): boolean;
  isTallSprite(width: number, height: number): boolean;
  lastMiniMapBounds: { x: number; y: number; w: number; h: number } | null;
  layerActiveTabId: Map<string, number>;
  layerCellTilesetKey: Map<string, Array<string | null>>;
  layerTabs: Map<string, Array<{ id: number; name: string; data?: number[]; tileset?: LayerTilesetEntry; detectedTiles?: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>; brushes?: Array<{ image: HTMLImageElement; fileName: string; width: number; height: number }>; }>>;
  layerTileData: Map<string, Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number; }>>;
  mapCanvas: HTMLCanvasElement;
  mapHeight: number;
  mapToScreen(mapX: number, mapY: number): { x: number; y: number };
  mapWidth: number;
  minimapHoverCoords: { x: number; y: number } | null;
  minimapMode: 'orthogonal' | 'isometric';
  minimapPanX: number;
  minimapPanY: number;
  minimapWindowScale: number;
  minimapZoom: number;
  objectInstances: Map<string, ObjectInstance>;
  objectLayerTypes: unknown[];
  panX: number;
  panY: number;
  objects: MapObject[];
  placedSpriteObjects: Map<string, Array<{ id: number; anchorX: number; anchorY: number; gid: number; tilesetKey: string | null; width: number; height: number; sourceX: number; sourceY: number; }>>;
  showMinimap: boolean;
  stampPreview: { x: number; y: number; width: number; height: number; visible: boolean };
  tileLayers: TileLayer[];
  tileSizeX: number;
  tileSizeY: number;
  tilesetColumns: number;
  tilesetImage: HTMLImageElement | null;
  zoom: number;
}

type TileRect = { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number };
type TileTileset = { image: HTMLImageElement | null; fileName: string | null; columns: number; rows: number; count: number };
type ObjectQueueEntry = { sortKey: number; draw: () => void };

/**
 * Flare draws tile layers in file order and splits them at the last `object`
 * layer. Earlier layers are flat ground layers; the object layer and later
 * layers render above it. There are no special layer names besides `object`
 * and `collision` (ordered here verbatim), so the editor preserves the order
 * the user authored.
 */
export function engineLayerRenderOrder<T extends { type: string }>(layers: T[]): T[] {
  return [...layers];
}

function forEachLayerTile(
  host: RenderDrawHost,
  layer: TileLayer,
  callback: (x: number, y: number, gid: number, tileset: TileTileset, tileData: Map<number, TileRect>) => void,
): void {
  const layerTilesetFallback = host.getLayerTilesetOrFallback(layer.type) || { image: null, fileName: null, columns: 1, rows: 1, count: 1 };
  const tabs = host.layerTabs.get(layer.type) || [];
  const activeTabId = host.layerActiveTabId.get(layer.type);
  let activeTabDetectedTiles: Map<number, TileRect> | null = null;
  if (activeTabId) {
    const activeTab = tabs.find(t => t.id === activeTabId);
    if (activeTab && activeTab.detectedTiles) {
      activeTabDetectedTiles = activeTab.detectedTiles as Map<number, TileRect>;
    }
  }

  const bounds = host.getVisibleMapBounds?.(12);
  const minY = bounds ? Math.max(0, bounds.minY) : 0;
  const maxY = bounds ? Math.min(host.mapHeight - 1, bounds.maxY) : host.mapHeight - 1;
  const minX = bounds ? Math.max(0, bounds.minX) : 0;
  const maxX = bounds ? Math.min(host.mapWidth - 1, bounds.maxX) : host.mapWidth - 1;

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const index = y * host.mapWidth + x;
      const gid = layer.data[index];
      if (gid <= 0) continue;

      const keyArr = host.layerCellTilesetKey.get(layer.type);
      const cellTilesetKey = keyArr ? keyArr[index] : null;

      let tilesetForCell = layerTilesetFallback;
      let layerTileDataForCell = host.layerTileData.get(layer.type) || activeTabDetectedTiles || new Map();

      if (cellTilesetKey) {
        const tab = host.findTabForCellKey(tabs, cellTilesetKey);
        if (tab && tab.tileset) {
          tilesetForCell = {
            image: tab.tileset.image ?? null,
            fileName: tab.tileset.fileName ?? null,
            columns: (typeof tab.tileset.columns === 'number' && tab.tileset.columns > 0)
              ? tab.tileset.columns
              : Math.max(1, Math.floor((tab.tileset.image ? tab.tileset.image.width : host.tileSizeX) / host.tileSizeX)),
            rows: (typeof tab.tileset.rows === 'number' && tab.tileset.rows > 0)
              ? tab.tileset.rows
              : Math.max(1, Math.floor((tab.tileset.image ? tab.tileset.image.height : host.tileSizeY) / host.tileSizeY)),
            count: (typeof tab.tileset.count === 'number' && tab.tileset.count > 0)
              ? tab.tileset.count
              : Math.max(1,
                ((typeof tab.tileset.columns === 'number' && tab.tileset.columns > 0) ? tab.tileset.columns : 1) *
                ((typeof tab.tileset.rows === 'number' && tab.tileset.rows > 0) ? tab.tileset.rows : 1)),
          };
          if (tab.detectedTiles) {
            layerTileDataForCell = tab.detectedTiles as Map<number, TileRect>;
          }
        } else {
          layerTileDataForCell = host.layerTileData.get(layer.type) || activeTabDetectedTiles || new Map();
        }
      }

      callback(x, y, gid, tilesetForCell, layerTileDataForCell);
    }
  }
}

function queueObjectTile(
  host: RenderDrawHost,
  queue: ObjectQueueEntry[],
  x: number,
  y: number,
  gid: number,
  tileset: TileTileset,
  tileData: Map<number, TileRect>,
  transparency: number,
): void {
  queue.push({
    sortKey: x + y,
    draw: () => {
      host.ctx.globalAlpha = transparency;
      host.drawObjectSprite(x, y, gid, tileset, tileData);
    },
  });
}

function collectPlacedObjectsIntoQueue(
  host: RenderDrawHost,
  layer: TileLayer,
  layerTilesetFallback: TileTileset,
  tabs: Array<{ id: number; name: string; tileset?: TileTileset; detectedTiles?: Map<number, TileRect> }>,
  queue: ObjectQueueEntry[],
): void {
  const transparency = layer.transparency || 1.0;
  const bounds = host.getVisibleMapBounds?.(12) ?? null;
  const isVisible = (x: number, y: number) =>
    !bounds || (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY);

  const spriteObjects = host.placedSpriteObjects.get(layer.type);
  if (spriteObjects && spriteObjects.length > 0) {
    const hasInstanceOnLayer = host.getObjectInstancesByLayer(layer.id.toString()).length > 0;
    if (!hasInstanceOnLayer) {
      for (const spriteObj of spriteObjects) {
        if (!isVisible(spriteObj.anchorX, spriteObj.anchorY)) continue;
        let tilesetForSprite = layerTilesetFallback;
        if (spriteObj.tilesetKey) {
          const tab = tabs.find(t => t.tileset && t.tileset.fileName === spriteObj.tilesetKey);
          if (tab && tab.tileset) {
            tilesetForSprite = {
              image: tab.tileset.image ?? null,
              fileName: tab.tileset.fileName ?? null,
              columns: (typeof tab.tileset.columns === 'number' && tab.tileset.columns > 0) ? tab.tileset.columns : 1,
              rows: (typeof tab.tileset.rows === 'number' && tab.tileset.rows > 0) ? tab.tileset.rows : 1,
              count: (typeof tab.tileset.count === 'number' && tab.tileset.count > 0) ? tab.tileset.count : 1,
            };
          }
        }
        queueObjectTile(
          host, queue, spriteObj.anchorX, spriteObj.anchorY, spriteObj.gid, tilesetForSprite,
          new Map([[spriteObj.gid, {
            sourceX: spriteObj.sourceX,
            sourceY: spriteObj.sourceY,
            width: spriteObj.width,
            height: spriteObj.height,
          }]]),
          transparency,
        );
      }
    }
  }

  if (host.objectInstances.size > 0) {
    for (const instance of host.objectInstances.values()) {
      if (instance.layerId !== layer.id.toString()) continue;
      if (!isVisible(instance.gridX, instance.gridY)) continue;
      const asset = host.assetRecords.get(instance.assetRecordId);
      if (!asset) continue;

      let tilesetForInstance = layerTilesetFallback;
      const assetTilesetKey = asset.tilesetKey
        ?? (asset.profileId?.startsWith('profile_') ? asset.profileId.slice('profile_'.length) : null)
        ?? (asset.profileId?.startsWith('legacy_') ? asset.profileId.slice('legacy_'.length) : null);
      const tab = assetTilesetKey ? host.findTabForCellKey(tabs, assetTilesetKey) : undefined;
      if (tab && tab.tileset) {
        tilesetForInstance = {
          image: tab.tileset.image ?? null,
          fileName: tab.tileset.fileName ?? null,
          columns: (typeof tab.tileset.columns === 'number' && tab.tileset.columns > 0) ? tab.tileset.columns : 1,
          rows: (typeof tab.tileset.rows === 'number' && tab.tileset.rows > 0) ? tab.tileset.rows : 1,
          count: (typeof tab.tileset.count === 'number' && tab.tileset.count > 0) ? tab.tileset.count : 1,
        };
      }

      queueObjectTile(
        host, queue, instance.gridX, instance.gridY, 1, tilesetForInstance,
        new Map([[1, {
          sourceX: asset.sourceX,
          sourceY: asset.sourceY,
          width: asset.width,
          height: asset.height,
          originX: asset.originX,
          originY: asset.originY,
        }]]),
        transparency,
      );
    }
  }
}

function drawFlatLayer(host: RenderDrawHost, layer: TileLayer): void {
  const layerTilesetFallback = host.getLayerTilesetOrFallback(layer.type) || { image: null, fileName: null, columns: 1, rows: 1, count: 1 };
  const tabs = host.layerTabs.get(layer.type) || [];
  host.ctx.globalAlpha = layer.transparency || 1.0;

  forEachLayerTile(host, layer, (x, y, gid, tileset, tileData) => {
    host.drawGroundTile(x, y, gid, tileset, tileData);
  });

  const localQueue: ObjectQueueEntry[] = [];
  collectPlacedObjectsIntoQueue(host, layer, layerTilesetFallback, tabs, localQueue);
  localQueue.sort((a, b) => a.sortKey - b.sortKey);
  for (const entry of localQueue) {
    host.ctx.globalAlpha = 1.0;
    entry.draw();
  }
  host.ctx.globalAlpha = 1.0;
}

function collectObjectLayer(host: RenderDrawHost, layer: TileLayer, queue: ObjectQueueEntry[]): void {
  const layerTilesetFallback = host.getLayerTilesetOrFallback(layer.type) || { image: null, fileName: null, columns: 1, rows: 1, count: 1 };
  const tabs = host.layerTabs.get(layer.type) || [];
  const transparency = layer.transparency || 1.0;

  forEachLayerTile(host, layer, (x, y, gid, tileset, tileData) => {
    queueObjectTile(host, queue, x, y, gid, tileset, tileData, transparency);
  });
  collectPlacedObjectsIntoQueue(host, layer, layerTilesetFallback, tabs, queue);
}

function partitionFlatLayers(
  host: RenderDrawHost,
  orderedLayers: TileLayer[],
  objectIndex: number,
  isPseudoObjectLayer: (layer: TileLayer) => boolean,
): { below: TileLayer[]; above: TileLayer[] } {
  const below: TileLayer[] = [];
  const above: TileLayer[] = [];
  for (let i = 0; i < orderedLayers.length; i++) {
    const layer = orderedLayers[i];
    if (layer.type === COLLISION_LAYER_TYPE) continue;
    if (isPseudoObjectLayer(layer)) continue;
    if (i === objectIndex) continue;
    if (!layer.visible) continue;
    if (i < objectIndex) below.push(layer);
    else above.push(layer);
  }
  return { below, above };
}

function queueEntities(host: RenderDrawHost, objectQueue: ObjectQueueEntry[]): void {
  const bounds = host.getVisibleMapBounds?.(12) ?? null;
  const isVisible = (x: number, y: number) =>
    !bounds || (x >= bounds.minX && x <= bounds.maxX && y >= bounds.minY && y <= bounds.maxY);

  for (const object of host.objects) {
    if (!host.actorUsesPlaceholder(object)) continue;
    if (!isVisible(object.x, object.y)) continue;
    const actorLayerType = host.getActorLayerType(object);
    if (!actorLayerType) continue;
    objectQueue.push({
      sortKey: object.x + object.y,
      draw: () => {
        host.ctx.globalAlpha = 1.0;
        host.drawActorPlaceholder(object, actorLayerType);
      },
    });
  }

  const eventLayer = host.tileLayers.find(l => l.type === 'event');
  if (!eventLayer || eventLayer.visible) {
    const events = host.objects.filter(obj => obj.type === 'event' && obj.x >= 0 && obj.y >= 0 && isVisible(obj.x, obj.y));
    for (const event of events) {
      objectQueue.push({
        sortKey: event.x + event.y,
        draw: () => {
          host.ctx.save();
          host.ctx.globalAlpha = eventLayer && eventLayer.transparency != null ? eventLayer.transparency : 1.0;
          host.drawEventPlaceholder(event);
          host.ctx.restore();
        },
      });
    }
  }

  objectQueue.push({
    sortKey: host.heroX + host.heroY,
    draw: () => {
      host.ctx.globalAlpha = 1.0;
      drawHeroPosition(host);
    },
  });
}

function drawObjectPass(
  host: RenderDrawHost,
  orderedLayers: TileLayer[],
  objectIndex: number,
  isPseudoObjectLayer: (layer: TileLayer) => boolean,
): void {
  const objectQueue: ObjectQueueEntry[] = [];

  // Editor-only actor layers (npc/enemy/event) carry actor sprite tiles. They
  // always belong to the object depth pass, never to the ground layer.
  for (const layer of orderedLayers) {
    if (!layer.visible) continue;
    if (layer.type === COLLISION_LAYER_TYPE) continue;
    if (isPseudoObjectLayer(layer)) collectObjectLayer(host, layer, objectQueue);
  }

  if (orderedLayers.length > 0 && objectIndex >= 0) {
    const objectLayer = orderedLayers[objectIndex];
    if (objectLayer.type !== COLLISION_LAYER_TYPE && objectLayer.visible) {
      collectObjectLayer(host, objectLayer, objectQueue);
    }
  }
  // Actors, events and the hero are drawn by drawLiveObjectPass after this
  // static object pass, so they stay above object tiles at every zoom level.
  objectQueue.sort((a, b) => a.sortKey - b.sortKey);
  for (const entry of objectQueue) {
    host.ctx.globalAlpha = 1.0;
    entry.draw();
  }
  host.ctx.globalAlpha = 1.0;
}

// Live pass: actors, events, the hero and the event-count badges only.
// Object-layer tiles/sprites/instances are either drawn by drawObjectPass or
// baked into the ground cache. The live markers always composite above the
// static object tiles so zooming in never hides an actor behind an object.
function drawLiveObjectPass(host: RenderDrawHost): void {
  const objectQueue: ObjectQueueEntry[] = [];
  queueEntities(host, objectQueue);
  objectQueue.sort((a, b) => a.sortKey - b.sortKey);
  for (const entry of objectQueue) {
    host.ctx.globalAlpha = 1.0;
    entry.draw();
  }
  host.ctx.globalAlpha = 1.0;
  drawEventCountBadges(host);
}

// ---------------------------------------------------------------------------
// Ground-layer cache.
//
// At low zoom the whole map fits on screen, so viewport culling returns every
// cell and re-drawing each tile each frame is O(map area). We pre-render the
// flat ground layers (pre-object and post-object), the grid, and the object
// layer's static content into three offscreen canvases at the settled zoom and
// blit them with the pan offset, so panning is a handful of drawImage calls.
// Actors, events, the hero, hover/selection/previews and event markers stay on
// the live pass so editing stays interactive. While the wheel is still zooming
// we scale the previous canvases (soft) and re-render crisp once the
// interaction settles.
// ---------------------------------------------------------------------------
const GROUND_CACHE_MAX_DIMENSION = 4096;
const GROUND_CACHE_PAD_FACTOR = 4;
// Highest acceptable downscale factor for the coarse full-map cache. When the
// map is too large to cache crisp at the current zoom, we render the cache at a
// capped zoom (see computeCoarseCacheZoom) and scale it up on blit. Beyond this
// factor the blur outweighs the speedup, so the per-cell path takes over.
const GROUND_CACHE_BLUR_LIMIT = 4;

interface GroundCacheCanvas {
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
}

interface GroundCache {
  below: GroundCacheCanvas;
  object: GroundCacheCanvas;
  above: GroundCacheCanvas;
  version: number;
  zoom: number;
  worldMinX: number;
  worldMinY: number;
}

const groundCacheByHost = new WeakMap<object, GroundCache>();

// jsdom (used by the unit tests) returns null from `canvas.getContext('2d')`;
// probe once so the cache silently falls back to the per-cell path there instead
// of rendering into a context it cannot create.
let groundCacheCapable: boolean | null = null;

function isGroundCacheCapable(): boolean {
  if (groundCacheCapable !== null) return groundCacheCapable;
  if (typeof document === 'undefined') {
    groundCacheCapable = false;
    return false;
  }
  try {
    groundCacheCapable = document.createElement('canvas').getContext('2d') != null;
  } catch {
    groundCacheCapable = false;
  }
  return groundCacheCapable;
}

export function computeGroundCacheGeometry(
  host: RenderDrawHost,
  zoom: number,
): { worldMinX: number; worldMinY: number; worldW: number; worldH: number; width: number; height: number } {
  const tx = host.tileSizeX;
  const ty = host.tileSizeY;
  const pad = Math.max(tx, ty) * GROUND_CACHE_PAD_FACTOR;
  const worldMinX = -((host.mapHeight - 1) * (tx / 2)) - pad;
  const worldMinY = -pad;
  const worldMaxX = (host.mapWidth - 1) * (tx / 2) + pad;
  const worldMaxY = (host.mapWidth + host.mapHeight - 2) * (ty / 2) + pad;
  const worldW = worldMaxX - worldMinX;
  const worldH = worldMaxY - worldMinY;
  return {
    worldMinX,
    worldMinY,
    worldW,
    worldH,
    width: Math.ceil(worldW * zoom),
    height: Math.ceil(worldH * zoom),
  };
}

// The zoom at which the full map (plus padding) fits inside the cache budget.
// Rendering the coarse cache at this zoom keeps the bitmap under
// GROUND_CACHE_MAX_DIMENSION while bounding the on-screen blur.
function computeFitCacheZoom(host: RenderDrawHost): number {
  const geo = computeGroundCacheGeometry(host, 1);
  const fitX = GROUND_CACHE_MAX_DIMENSION / geo.width;
  const fitY = GROUND_CACHE_MAX_DIMENSION / geo.height;
  return Math.min(fitX, fitY);
}

// The resolution we render the coarse cache at: the current zoom when the map
// fits crisp, otherwise the zoom at which it fits (downscaled). Blitting scales
// the bitmap back up by `host.zoom / coarseZoom`.
export function computeCoarseCacheZoom(host: RenderDrawHost): number {
  const fit = computeFitCacheZoom(host);
  return Math.min(host.zoom, fit);
}

export function shouldUseGroundCache(host: RenderDrawHost): boolean {
  if (!isGroundCacheCapable()) return false;
  if (!host.mapCanvas || !host.ctx || typeof host.ctx.drawImage !== 'function') return false;
  if (host.mapWidth <= 0 || host.mapHeight <= 0) return false;
  if (!Number.isFinite(host.zoom) || host.zoom <= 0) return false;
  // Use the cache while the current zoom is no more than BLUR_LIMIT times the
  // crisp-fit zoom. Above that, few enough tiles are on screen that the
  // per-cell path is cheaper and sharper.
  const fit = computeFitCacheZoom(host);
  return host.zoom <= fit * GROUND_CACHE_BLUR_LIMIT;
}

// True when the coarse cache is rendered at the true zoom (grid baked in and
// crisp); false when it is downscaled and scaled up on blit.
export function isGroundCacheCrisp(host: RenderDrawHost): boolean {
  return shouldUseGroundCache(host) && Math.abs(computeCoarseCacheZoom(host) - host.zoom) < 1e-6;
}

function makeGroundCacheHost(
  host: RenderDrawHost,
  ctx: CanvasRenderingContext2D,
  zoom: number,
  worldMinX: number,
  worldMinY: number,
): RenderDrawHost {
  const cacheHost = Object.create(host) as RenderDrawHost;
  cacheHost.ctx = ctx;
  cacheHost.zoom = zoom;
  cacheHost.mapToScreen = (mapX: number, mapY: number) => {
    const screenX = (mapX - mapY) * (host.tileSizeX / 2);
    const screenY = (mapX + mapY) * (host.tileSizeY / 2);
    return {
      x: (screenX - worldMinX) * zoom,
      y: (screenY - worldMinY) * zoom,
    };
  };
  cacheHost.getVisibleMapBounds = () => null;
  return cacheHost;
}

function ensureGroundCacheCanvas(target: GroundCacheCanvas, width: number, height: number): void {
  if (width <= 0 || height <= 0) return;
  if (target.canvas && target.canvas.width === width && target.canvas.height === height) {
    target.ctx?.clearRect(0, 0, width, height);
    return;
  }
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  target.canvas = canvas;
  target.ctx = ctx;
}

function getOrCreateGroundCache(host: RenderDrawHost): GroundCache {
  let cache = groundCacheByHost.get(host as object);
  if (!cache) {
    cache = {
      below: { canvas: null, ctx: null },
      object: { canvas: null, ctx: null },
      above: { canvas: null, ctx: null },
      version: -1,
      zoom: -1,
      worldMinX: 0,
      worldMinY: 0,
    };
    groundCacheByHost.set(host as object, cache);
  }
  return cache;
}

function renderGroundCache(
  host: RenderDrawHost,
  cache: GroundCache,
  below: TileLayer[],
  objectLayers: TileLayer[],
  above: TileLayer[],
): void {
  const coarseZoom = computeCoarseCacheZoom(host);
  const geo = computeGroundCacheGeometry(host, coarseZoom);
  cache.version = host.getContentVersion?.() ?? -1;
  cache.zoom = coarseZoom;
  cache.worldMinX = geo.worldMinX;
  cache.worldMinY = geo.worldMinY;

  ensureGroundCacheCanvas(cache.below, geo.width, geo.height);
  ensureGroundCacheCanvas(cache.object, geo.width, geo.height);
  ensureGroundCacheCanvas(cache.above, geo.width, geo.height);

  if (cache.below.ctx) {
    const belowHost = makeGroundCacheHost(host, cache.below.ctx, coarseZoom, geo.worldMinX, geo.worldMinY);
    for (const layer of below) drawFlatLayer(belowHost, layer);
  }
  if (cache.object.ctx) {
    const objectHost = makeGroundCacheHost(host, cache.object.ctx, coarseZoom, geo.worldMinX, geo.worldMinY);
    // Object-layer tiles, placed sprites and instances are static content; bake
    // them in depth order. Actors, events, the hero, hover/selection and
    // previews stay on the live pass so editing stays interactive.
    const queue: ObjectQueueEntry[] = [];
    for (const layer of objectLayers) collectObjectLayer(objectHost, layer, queue);
    queue.sort((a, b) => a.sortKey - b.sortKey);
    for (const entry of queue) {
      objectHost.ctx.globalAlpha = 1.0;
      entry.draw();
    }
    objectHost.ctx.globalAlpha = 1.0;
  }
  if (cache.above.ctx) {
    const aboveHost = makeGroundCacheHost(host, cache.above.ctx, coarseZoom, geo.worldMinX, geo.worldMinY);
    for (const layer of above) drawFlatLayer(aboveHost, layer);
  }
}

function renderGroundCacheIfNeeded(
  host: RenderDrawHost,
  cache: GroundCache,
  below: TileLayer[],
  objectLayers: TileLayer[],
  above: TileLayer[],
): void {
  const version = host.getContentVersion?.() ?? -1;
  const coarseZoom = computeCoarseCacheZoom(host);
  const zoomChanged = Math.abs(cache.zoom - coarseZoom) > 1e-6;
  const settled = host.isInteractionSettled?.() ?? true;
  const needsBuild = cache.below.canvas === null || cache.object.canvas === null || cache.above.canvas === null;
  if (cache.version !== version || (zoomChanged && settled) || needsBuild) {
    renderGroundCache(host, cache, below, objectLayers, above);
  }
}

function blitGroundCache(host: RenderDrawHost, cache: GroundCache, target: GroundCacheCanvas): void {
  if (!target.canvas || !target.ctx) return;
  host.ctx.globalAlpha = 1.0;
  const offsetX = host.mapCanvas.width / 2 + host.panX;
  const offsetY = 100 + host.panY;
  const originX = (cache.worldMinX + offsetX) * host.zoom;
  const originY = (cache.worldMinY + offsetY) * host.zoom;
  const scale = host.zoom / cache.zoom;
  host.ctx.drawImage(
    target.canvas,
    originX,
    originY,
    target.canvas.width * scale,
    target.canvas.height * scale,
  );
}

export function drawTiles(host: RenderDrawHost): void {
  const orderedLayers = engineLayerRenderOrder(host.tileLayers);
  let objectIndex = -1;
  for (let i = 0; i < orderedLayers.length; i++) {
    if (orderedLayers[i].type === 'object') objectIndex = i;
  }
  // Flare falls back to layer index 0 when no object layer exists.
  if (objectIndex < 0 && orderedLayers.length > 0) objectIndex = 0;

  const isPseudoObjectLayer = (layer: TileLayer) =>
    layer.type !== 'object' && host.objectLayerTypes.includes(layer.type);

  const { below, above } = partitionFlatLayers(host, orderedLayers, objectIndex, isPseudoObjectLayer);

  // Layers whose tiles belong to the object depth pass: pseudo-object layers
  // (npc/enemy/event) plus the object layer itself.
  const objectLayers: TileLayer[] = [];
  for (const layer of orderedLayers) {
    if (!layer.visible) continue;
    if (layer.type === COLLISION_LAYER_TYPE) continue;
    if (isPseudoObjectLayer(layer) || layer === orderedLayers[objectIndex]) objectLayers.push(layer);
  }

  const useGroundCache = shouldUseGroundCache(host);
  let groundCache: GroundCache | null = null;
  if (useGroundCache) {
    groundCache = getOrCreateGroundCache(host);
    renderGroundCacheIfNeeded(host, groundCache, below, objectLayers, above);
    blitGroundCache(host, groundCache, groundCache.below);
    blitGroundCache(host, groundCache, groundCache.object);
  } else {
    for (const layer of below) drawFlatLayer(host, layer);
  }

  if (useGroundCache) {
    drawLiveObjectPass(host);
  } else {
    drawObjectPass(host, orderedLayers, objectIndex, isPseudoObjectLayer);
    drawLiveObjectPass(host);
  }

  if (useGroundCache && groundCache) {
    blitGroundCache(host, groundCache, groundCache.above);
  } else {
    for (const layer of above) drawFlatLayer(host, layer);
  }

  host.ctx.globalAlpha = 1.0;
}

export function drawEventCountBadges(host: RenderDrawHost): void {
  const eventLayer = host.tileLayers.find(l => l.type === 'event');
  if (eventLayer && !eventLayer.visible) return;

  const events = host.objects.filter(obj => obj.type === 'event' && obj.x >= 0 && obj.y >= 0);
  if (events.length === 0) return;

  host.ctx.save();
  host.ctx.globalAlpha = eventLayer && eventLayer.transparency != null ? eventLayer.transparency : 1.0;

  const eventsByCell = new Map<string, MapObject[]>();
  for (const event of events) {
    const key = `${event.x},${event.y}`;
    if (!eventsByCell.has(key)) eventsByCell.set(key, []);
    eventsByCell.get(key)!.push(event);
  }

  const bounds = host.getVisibleMapBounds?.(12) ?? null;
  for (const [, cellEvents] of eventsByCell) {
    if (cellEvents.length <= 1) continue;
    const first = cellEvents[0];
    if (bounds && (first.x < bounds.minX || first.x > bounds.maxX || first.y < bounds.minY || first.y > bounds.maxY)) continue;
    const screenPos = host.mapToScreen(first.x, first.y);
    const halfTileX = (host.tileSizeX / 2) * host.zoom;
    const halfTileY = (host.tileSizeY / 2) * host.zoom;

    const badgeR = Math.max(6, Math.min(12, 9 * host.zoom));
    const bx = screenPos.x + halfTileX - badgeR * 0.3;
    const by = screenPos.y - halfTileY + badgeR * 0.3;

    host.ctx.save();
    host.ctx.fillStyle = '#ffffff';
    host.ctx.beginPath();
    host.ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
    host.ctx.fill();

    host.ctx.fillStyle = '#000000';
    const fontSize = Math.max(8, Math.min(14, 10 * host.zoom));
    host.ctx.font = `bold ${fontSize}px "Segoe UI", sans-serif`;
    host.ctx.textAlign = 'center';
    host.ctx.textBaseline = 'middle';
    host.ctx.fillText(String(cellEvents.length), bx, by);
    host.ctx.restore();
  }

  host.ctx.restore();
}

export function drawGroundTile(host: RenderDrawHost, x: number,
    y: number,
    gid: number,
    layerTileset: { image: HTMLImageElement | null; fileName: string | null; columns: number; rows: number; count: number },
    layerTileData: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>): void {
  if (!layerTileset.image || gid <= 0) return;
  
  // Get tile data
  const tileData = layerTileData.get(gid) || host.detectedTileData.get(gid);
  
  let sourceX: number, sourceY: number, tileWidth: number, tileHeight: number;
  
  if (tileData) {
    sourceX = tileData.sourceX;
    sourceY = tileData.sourceY;
    // For ground tiles, use actual dimensions but they should be ~64x32
    tileWidth = tileData.width;
    tileHeight = tileData.height;
  } else {
    // Fallback to fixed grid layout
    const tileIndex = gid - 1;
    sourceX = (tileIndex % layerTileset.columns) * host.tileSizeX;
    sourceY = Math.floor(tileIndex / layerTileset.columns) * host.tileSizeY;
    tileWidth = host.tileSizeX;
    tileHeight = host.tileSizeY;
  }

  // If restored detected-tile metadata is stale/corrupt (out-of-bounds source rect),
  // fall back to grid slicing so painted data still renders on the main canvas.
  const imgW = layerTileset.image.naturalWidth || layerTileset.image.width;
  const imgH = layerTileset.image.naturalHeight || layerTileset.image.height;
  const invalidRect =
    sourceX < 0 ||
    sourceY < 0 ||
    tileWidth <= 0 ||
    tileHeight <= 0 ||
    sourceX + tileWidth > imgW ||
    sourceY + tileHeight > imgH;
  if (invalidRect) {
    const safeColumns = Math.max(1, layerTileset.columns || Math.floor(imgW / host.tileSizeX) || 1);
    const tileIndex = gid - 1;
    sourceX = (tileIndex % safeColumns) * host.tileSizeX;
    sourceY = Math.floor(tileIndex / safeColumns) * host.tileSizeY;
    tileWidth = host.tileSizeX;
    tileHeight = host.tileSizeY;
  }
  
  // Get isometric screen position (center of the tile diamond)
  const screenPos = host.mapToScreen(x, y);
  const scaledTileX = tileWidth * host.zoom;
  const scaledTileY = tileHeight * host.zoom;

  // Anchor: the tile's origin (Flare def offset, or bottom-center for grid tiles)
  // sits on the diamond's bottom point. Fallback rects above have no origin.
  const useOrigin = !invalidRect && !!tileData && typeof tileData.originX === 'number' && typeof tileData.originY === 'number';
  const { x: destX, y: destY } = tileDrawTopLeft(screenPos.x, screenPos.y, host.tileSizeY, host.zoom, {
    width: tileWidth,
    height: tileHeight,
    originX: useOrigin ? tileData!.originX : undefined,
    originY: useOrigin ? tileData!.originY : undefined,
  });
  
  host.ctx.drawImage(
    layerTileset.image,
    sourceX, sourceY, tileWidth, tileHeight,
    destX, destY, scaledTileX, scaledTileY
  );
}

export function drawObjectSprite(host: RenderDrawHost, x: number,
    y: number,
    gid: number,
    layerTileset: { image: HTMLImageElement | null; fileName: string | null; columns: number; rows: number; count: number },
    layerTileData: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>): void {
  if (!layerTileset.image || gid <= 0) return;
  
  // Get tile/sprite data - check layer data first, then global detectedTileData
  const tileData = layerTileData.get(gid) || host.detectedTileData.get(gid);
  
  let sourceX: number, sourceY: number, spriteWidth: number, spriteHeight: number;
  let originX: number | undefined, originY: number | undefined;
  
  if (tileData) {
    sourceX = tileData.sourceX;
    sourceY = tileData.sourceY;
    spriteWidth = tileData.width;
    spriteHeight = tileData.height;
    originX = tileData.originX;
    originY = tileData.originY;
  } else {
    // Fallback to fixed grid layout
    const tileIndex = gid - 1;
    sourceX = (tileIndex % layerTileset.columns) * host.tileSizeX;
    sourceY = Math.floor(tileIndex / layerTileset.columns) * host.tileSizeY;
    spriteWidth = host.tileSizeX;
    spriteHeight = host.tileSizeY;
  }

  // Same safety guard as ground tiles: if source rect is invalid, recover using grid slicing.
  const imgW = layerTileset.image.naturalWidth || layerTileset.image.width;
  const imgH = layerTileset.image.naturalHeight || layerTileset.image.height;
  const invalidRect =
    sourceX < 0 ||
    sourceY < 0 ||
    spriteWidth <= 0 ||
    spriteHeight <= 0 ||
    sourceX + spriteWidth > imgW ||
    sourceY + spriteHeight > imgH;
  if (invalidRect) {
    const safeColumns = Math.max(1, layerTileset.columns || Math.floor(imgW / host.tileSizeX) || 1);
    const tileIndex = gid - 1;
    sourceX = (tileIndex % safeColumns) * host.tileSizeX;
    sourceY = Math.floor(tileIndex / safeColumns) * host.tileSizeY;
    spriteWidth = host.tileSizeX;
    spriteHeight = host.tileSizeY;
    originX = Math.floor(host.tileSizeX / 2);
    originY = host.tileSizeY;
  }
  
  // Get isometric screen position (center of the tile diamond)
  const screenPos = host.mapToScreen(x, y);
  
  // Calculate the ground point (bottom of the tile diamond)
  const halfTileY = (host.tileSizeY / 2) * host.zoom;
  const groundY = screenPos.y + halfTileY;
  
  // Scale sprite dimensions
  const scaledWidth = spriteWidth * host.zoom;
  const scaledHeight = spriteHeight * host.zoom;
  
  // Use custom origin if provided, otherwise default to bottom-center
  // For objects, bottom-center anchoring means:
  // - Horizontal: sprite center aligns with tile center
  // - Vertical: sprite bottom aligns with tile ground
  const finalOriginX = (typeof originX === 'number') ? originX : Math.floor(spriteWidth / 2);
  const finalOriginY = (typeof originY === 'number') ? originY : spriteHeight;
  
  // Calculate destination position
  // destX: tile center - scaled origin X
  // destY: ground point - scaled origin Y
  const destX = screenPos.x - (finalOriginX * host.zoom);
  const destY = groundY - (finalOriginY * host.zoom);
  
  // Draw without any clipping - objects can extend beyond tile bounds
  host.ctx.drawImage(
    layerTileset.image,
    sourceX, sourceY, spriteWidth, spriteHeight,
    destX, destY, scaledWidth, scaledHeight
  );
}

export function drawTile(host: RenderDrawHost, x: number, y: number, gid: number): void {
  if (!host.tilesetImage || gid <= 0) return;
  
  // Check if we have variable-sized tile data for this gid
  const tileData = host.detectedTileData.get(gid);
  
let sourceX: number, sourceY: number, tileWidth: number, tileHeight: number;
let originX: number | undefined, originY: number | undefined;
  
  if (tileData) {
    // Use variable-sized tile data
    sourceX = tileData.sourceX;
    sourceY = tileData.sourceY;
    tileWidth = tileData.width;
    tileHeight = tileData.height;
    originX = (tileData as { originX?: number; originY?: number }).originX;
    originY = (tileData as { originX?: number; originY?: number }).originY;
  } else {
    // Fallback to fixed grid layout
    const tileIndex = gid - 1;
    sourceX = (tileIndex % host.tilesetColumns) * host.tileSizeX;
    sourceY = Math.floor(tileIndex / host.tilesetColumns) * host.tileSizeY;
    tileWidth = host.tileSizeX;
    tileHeight = host.tileSizeY;
  }
  
// Use isometric screen coordinates with zoom applied
const screenPos = host.mapToScreen(x, y);
const scaledTileX = tileWidth * host.zoom;
const scaledTileY = tileHeight * host.zoom;

// Compute ground (base) position for the tile diamond. We want the
// bottom-center of the sprite to sit on the tile base (so sprites don't
// appear to "float" above the grid lines). screenPos is the diamond
// center, so bottom of the diamond is screenPos.y + halfTileY.
const halfTileY = (host.tileSizeY / 2) * host.zoom;
const groundY = screenPos.y + halfTileY;

// Determine origin (fallback to center-bottom behavior if not present)
const finalOriginX = (typeof originX === 'number') ? originX : Math.floor(tileWidth / 2);
const finalOriginY = (typeof originY === 'number') ? originY : tileHeight; // default to bottom

// Draw image so its origin point aligns to the tile ground anchor
const destX = screenPos.x - (finalOriginX * host.zoom);
const destY = groundY - (finalOriginY * host.zoom);
  
  host.ctx.drawImage(
    host.tilesetImage,
    sourceX, sourceY, tileWidth, tileHeight,
    destX, destY, scaledTileX, scaledTileY
  );
}

export function drawEvents(host: RenderDrawHost): void {
  // Check if there is an "event" tile layer to get its visibility and opacity.
  // If it doesn't exist, we default to visible and opaque.
  const eventLayer = host.tileLayers.find(l => l.type === 'event');
  if (eventLayer && !eventLayer.visible) return; // Hide/Unhide functional tie-in

  const events = host.objects.filter(obj => obj.type === 'event' && obj.x >= 0 && obj.y >= 0);
  if (events.length === 0) return;

  host.ctx.save();
  
  // Connect to transparency state of the Event layer panel item
  if (eventLayer && eventLayer.transparency != null) {
    host.ctx.globalAlpha = eventLayer.transparency;
  }

// Group events by cell to draw badges for stacked events
    const eventsByCell = new Map<string, MapObject[]>();
    for (const event of events) {
      const key = `${event.x},${event.y}`;
      if (!eventsByCell.has(key)) eventsByCell.set(key, []);
      eventsByCell.get(key)!.push(event);
    }

    for (const event of events) {
      host.drawEventPlaceholder(event);
    }

    // Draw count badges for cells with multiple events
    for (const [, cellEvents] of eventsByCell) {
      if (cellEvents.length > 1) {
        const first = cellEvents[0];
        const screenPos = host.mapToScreen(first.x, first.y);
        const halfTileX = (host.tileSizeX / 2) * host.zoom;
        const halfTileY = (host.tileSizeY / 2) * host.zoom;

        const badgeR = Math.max(6, Math.min(12, 9 * host.zoom));
        const bx = screenPos.x + halfTileX - badgeR * 0.3;
        const by = screenPos.y - halfTileY + badgeR * 0.3;

        host.ctx.save();
        host.ctx.fillStyle = '#ffffff';
        host.ctx.beginPath();
        host.ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
        host.ctx.fill();

        host.ctx.fillStyle = '#000000';
        const fontSize = Math.max(8, Math.min(14, 10 * host.zoom));
        host.ctx.font = `bold ${fontSize}px "Segoe UI", sans-serif`;
        host.ctx.textAlign = 'center';
        host.ctx.textBaseline = 'middle';
        host.ctx.fillText(String(cellEvents.length), bx, by);
        host.ctx.restore();
      }
    }

  host.ctx.restore();
}

/** Notification badge used for event markers (placed and drag preview). */
export function drawEventBadge(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  radius: number,
  zoom: number,
): void {
  ctx.save();

  ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
  ctx.shadowBlur = Math.max(2, 5 * zoom);
  ctx.shadowOffsetY = Math.max(1, 1.5 * zoom);

  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.fill();

  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = Math.max(1, Math.min(2, 1.5 * zoom));
  ctx.beginPath();
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Pointer tail to the tile so stacked badges still read as "this cell".
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(centerX - radius * 0.34, centerY + radius * 0.82);
  ctx.lineTo(centerX, centerY + radius * 1.55);
  ctx.lineTo(centerX + radius * 0.34, centerY + radius * 0.82);
  ctx.closePath();
  ctx.fill();

  // White exclamation mark.
  const barW = Math.max(1.2, radius * 0.22);
  const barH = radius * 0.62;
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(centerX - barW / 2, centerY - radius * 0.42, barW, barH, barW / 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(centerX, centerY + radius * 0.32, Math.max(1, barW * 0.62), 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

export function drawEventPlaceholder(host: RenderDrawHost, event: MapObject): void {
  const screenPos = host.mapToScreen(event.x, event.y);
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  // Small heads-up badge instead of a whole-cell fill: the event reads as a
  // notification pinned to the tile, not as a painted tile.
  const radius = Math.max(6, Math.min(11, 8 * host.zoom));
  const centerY = screenPos.y - Math.max(2, halfTileY * 0.25);

  drawEventBadge(host.ctx, screenPos.x, centerY, radius, host.zoom);
}

export function drawHeroPosition(host: RenderDrawHost): void {
  const screenPos = host.mapToScreen(host.heroX, host.heroY);
  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  host.ctx.save();

  // Check if mouse is hovering over hero position
  const isHovering = host.hoverX === host.heroX && host.hoverY === host.heroY;

  if (isHovering) {
    // Draw orange glow effect when hovering
    const glowLayers = [
      { color: 'rgba(255, 107, 0, 0.1)', width: 8 },
      { color: 'rgba(255, 107, 0, 0.2)', width: 6 },
      { color: 'rgba(255, 107, 0, 0.3)', width: 4 },
      { color: 'rgba(255, 107, 0, 0.5)', width: 2 }
    ];

    // Draw glow layers from largest to smallest
    glowLayers.forEach(layer => {
      host.ctx.strokeStyle = layer.color;
      host.ctx.lineWidth = Math.max(1, Math.min(layer.width, layer.width / host.zoom));
      host.ctx.shadowColor = '#ff6b00';
      host.ctx.shadowBlur = Math.max(2, Math.min(10, layer.width / host.zoom));

      host.ctx.beginPath();
      host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
      host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
      host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
      host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
      host.ctx.closePath();
      host.ctx.stroke();
    });
  }

  // Reset shadow settings
  host.ctx.shadowColor = 'transparent';
  host.ctx.shadowBlur = 0;

  const sprite = host.getHeroSprite();
  if (sprite) {
    drawSpriteLayers(host.ctx, sprite, screenPos.x, screenPos.y, host.zoom);
    host.ctx.restore();
    return;
  }

  // Draw filled orange diamond
  host.ctx.fillStyle = '#ff6b00';
  host.ctx.beginPath();
  host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
  host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
  host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
  host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
  host.ctx.closePath();
  host.ctx.fill();

  // Draw bright orange border
  host.ctx.strokeStyle = '#ff8c00';
  host.ctx.lineWidth = Math.max(1, Math.min(2, 2 / host.zoom));
  host.ctx.beginPath();
  host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
  host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
  host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
  host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
  host.ctx.closePath();
  host.ctx.stroke();

  // Draw hero icon in the center
  host.drawHeroIcon(screenPos.x, screenPos.y);

  host.ctx.restore();
}

export function drawHeroIcon(host: RenderDrawHost, centerX: number, centerY: number): void {
  const iconSize = Math.max(12, Math.min(20, 16 * host.zoom));
  const halfSize = iconSize / 2;

  host.ctx.save();
  host.ctx.fillStyle = '#ffffff';
  host.ctx.strokeStyle = '#ffffff';
  host.ctx.lineWidth = 1.5;

  // Draw user/hero icon (simplified person silhouette)
  // Head (circle)
  host.ctx.beginPath();
  host.ctx.arc(centerX, centerY - halfSize * 0.6, halfSize * 0.25, 0, Math.PI * 2);
  host.ctx.fill();

  // Body (rounded rectangle)
  host.ctx.beginPath();
  host.ctx.roundRect(
    centerX - halfSize * 0.3, 
    centerY - halfSize * 0.2, 
    halfSize * 0.6, 
    halfSize * 0.8, 
    halfSize * 0.15
  );
  host.ctx.fill();

  host.ctx.restore();
}

export function drawActorPlaceholders(host: RenderDrawHost): void {
  for (const object of host.objects) {
    if (!host.actorUsesPlaceholder(object)) {
      continue;
    }
    const actorLayerType = host.getActorLayerType(object);
    if (actorLayerType) {
      host.drawActorPlaceholder(object, actorLayerType);
    }
  }
}

export function drawActorPlaceholder(host: RenderDrawHost, object: MapObject, actorType: 'npc' | 'enemy'): void {
  const screenPos = host.mapToScreen(object.x, object.y);
  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  host.ctx.save();

  const isHovering = host.hoverX === object.x && host.hoverY === object.y;
  const isDragging = host.isDraggingActor && host.draggingActorId === object.id;
  if (isHovering || isDragging) {
    const glowLayers = [
      { color: 'rgba(255, 107, 0, 0.1)', width: 8 },
      { color: 'rgba(255, 107, 0, 0.2)', width: 6 },
      { color: 'rgba(255, 107, 0, 0.3)', width: 4 },
      { color: 'rgba(255, 107, 0, 0.5)', width: 2 }
    ];

    glowLayers.forEach(layer => {
      host.ctx.strokeStyle = layer.color;
      host.ctx.lineWidth = Math.max(1, Math.min(layer.width, layer.width / host.zoom));
      host.ctx.shadowColor = '#ff6b00';
      host.ctx.shadowBlur = Math.max(2, Math.min(10, layer.width / host.zoom));

      host.ctx.beginPath();
      host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY);
      host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y);
      host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY);
      host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y);
      host.ctx.closePath();
      host.ctx.stroke();
    });
  }

  host.ctx.shadowColor = 'transparent';
  host.ctx.shadowBlur = 0;

  // The game's own sprite (first stance frame) when the actor has a look;
  // otherwise the pink cell placeholder with a role icon.
  const sprite = host.getActorSprite(object);
  if (sprite) {
    drawSpriteLayers(host.ctx, sprite, screenPos.x, screenPos.y, host.zoom);
    host.ctx.restore();
    return;
  }

  host.ctx.fillStyle = '#ffb3b3';
  host.ctx.beginPath();
  host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY);
  host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y);
  host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY);
  host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y);
  host.ctx.closePath();
  host.ctx.fill();

  host.ctx.strokeStyle = '#fb7185';
  host.ctx.lineWidth = Math.max(1, Math.min(2, 2 / host.zoom));
  host.ctx.beginPath();
  host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY);
  host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y);
  host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY);
  host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y);
  host.ctx.closePath();
  host.ctx.stroke();

  host.drawActorIcon(screenPos.x, screenPos.y, actorType);

  host.ctx.restore();
}

export function drawActorIcon(host: RenderDrawHost, centerX: number, centerY: number, actorType: 'npc' | 'enemy'): void {
  if (actorType === 'npc') {
    // Draw lucide circle-user-round icon
    const iconSize = Math.max(5, Math.min(10, 8 * host.zoom));
    const s = iconSize / 12; // scale factor (icon drawn in 24x24, we use half)
    const cx = centerX;
    const cy = centerY;

    host.ctx.save();
    host.ctx.strokeStyle = '#ffffff';
    host.ctx.lineWidth = Math.max(1, Math.min(2, 1.5 * host.zoom));
    host.ctx.lineCap = 'round';
    host.ctx.lineJoin = 'round';

    // Outer circle (circle cx=12 cy=12 r=10 scaled)
    host.ctx.beginPath();
    host.ctx.arc(cx, cy, 10 * s, 0, Math.PI * 2);
    host.ctx.stroke();

    // Head circle (circle cx=12 cy=10 r=4 scaled)
    host.ctx.beginPath();
    host.ctx.arc(cx, cy - 2 * s, 4 * s, 0, Math.PI * 2);
    host.ctx.stroke();

    // Body arc (path d="M18 20a6 6 0 0 0-12 0" scaled)
    // This is an arc from (18,20) to (6,20) with radius 6, sweep clockwise
    // Center of this arc is (12, 20), radius 6
    host.ctx.beginPath();
    host.ctx.arc(cx, cy + 8 * s, 6 * s, Math.PI, 0, false);
    host.ctx.stroke();

    host.ctx.restore();
  } else {
    const iconSize = Math.max(10, Math.min(18, 14 * host.zoom));
    const skullRadius = iconSize * 0.42;
    const eyeRadius = Math.max(1.5, iconSize * 0.12);
    const eyeOffsetX = iconSize * 0.18;
    const eyeOffsetY = iconSize * -0.08;
    const jawHeight = iconSize * 0.16;
    const jawWidth = iconSize * 0.26;
    const jawSpacing = iconSize * 0.12;
    const foreheadWidth = skullRadius * 0.95;

    host.ctx.save();
    host.ctx.fillStyle = '#ffffff';
    host.ctx.strokeStyle = '#ffffff';
    host.ctx.lineWidth = Math.max(1, Math.min(2, 1.5 * host.zoom));
    host.ctx.lineJoin = 'round';
    host.ctx.lineCap = 'round';

    // Skull head
    host.ctx.beginPath();
    host.ctx.arc(centerX, centerY - iconSize * 0.06, skullRadius, Math.PI * 0.95, Math.PI * 0.05, false);
    host.ctx.lineTo(centerX + skullRadius * 0.7, centerY + skullRadius * 0.3);
    host.ctx.quadraticCurveTo(centerX, centerY + skullRadius * 0.6, centerX - skullRadius * 0.7, centerY + skullRadius * 0.3);
    host.ctx.closePath();
    host.ctx.fill();
    host.ctx.stroke();

    // Forehead ridge
    host.ctx.beginPath();
    host.ctx.moveTo(centerX - foreheadWidth * 0.5, centerY - iconSize * 0.08);
    host.ctx.quadraticCurveTo(centerX, centerY - iconSize * 0.25, centerX + foreheadWidth * 0.5, centerY - iconSize * 0.08);
    host.ctx.stroke();

    // Eye sockets
    host.ctx.fillStyle = '#000000';
    host.ctx.beginPath();
    host.ctx.arc(centerX - eyeOffsetX, centerY + eyeOffsetY, eyeRadius, 0, Math.PI * 2);
    host.ctx.fill();
    host.ctx.beginPath();
    host.ctx.arc(centerX + eyeOffsetX, centerY + eyeOffsetY, eyeRadius, 0, Math.PI * 2);
    host.ctx.fill();

    // Nose cavity
    host.ctx.beginPath();
    host.ctx.moveTo(centerX, centerY + iconSize * 0.02);
    host.ctx.lineTo(centerX - iconSize * 0.05, centerY + iconSize * 0.12);
    host.ctx.lineTo(centerX + iconSize * 0.05, centerY + iconSize * 0.12);
    host.ctx.closePath();
    host.ctx.fill();

    // Teeth blocks
    const baseY = centerY + skullRadius * 0.25;
    const toothCount = 3;
    for (let i = 0; i < toothCount; i += 1) {
      const x = centerX + (i - 1) * (jawWidth + jawSpacing);
      host.ctx.fillRect(x - jawWidth / 2, baseY, jawWidth, jawHeight);
    }

    host.ctx.restore();
  }
}

export function drawStampPreview(host: RenderDrawHost): void {
  if (!host.stampPreview.visible || !host.activeStamp) return;

  host.ctx.strokeStyle = '#007acc';
  host.ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
  host.ctx.lineWidth = Math.max(1, Math.min(2.5, 2.5 / host.zoom));

  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  // Draw only a single cell highlight at the hover position (anchor point)
  // regardless of how many tiles are selected in the tileset palette
  const screenPos = host.mapToScreen(host.stampPreview.x, host.stampPreview.y);

  // Draw a single diamond outline for the anchor cell
  host.ctx.beginPath();
  host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
  host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
  host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
  host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
  host.ctx.closePath();
  host.ctx.fill();
  host.ctx.stroke();
}

interface MinimapCache {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  key: string;
  width: number;
  height: number;
  lastRenderedAt: number;
}

const minimapCacheByHost = new WeakMap<object, MinimapCache>();
const MINIMAP_REFRESH_MS = 200;

function minimapContentSignature(host: RenderDrawHost): string {
  // TileMapEditor bumps this counter on every content/history/layer mutation.
  // Avoid hashing every cell of every layer on each pan/zoom frame.
  const version = host.getContentVersion?.();
  if (typeof version === 'number') {
    return `${version.toString(36)}:${host.tileLayers.length}`;
  }
  let hash = 2166136261;
  const mix = (value: number) => {
    hash ^= value | 0;
    hash = Math.imul(hash, 16777619);
  };
  const mixString = (value: string | undefined) => {
    if (!value) {
      mix(0);
      return;
    }
    mix(value.length);
    for (let i = 0; i < value.length; i++) mix(value.charCodeAt(i));
  };

  mix(host.mapWidth);
  mix(host.mapHeight);
  mix(host.tileLayers.length);
  for (const layer of host.tileLayers) {
    mix(layer.id);
    mixString(layer.type);
    mixString(layer.name);
    mix(layer.visible ? 1 : 0);
    const data = layer.data;
    mix(data.length);
    for (let i = 0; i < data.length; i++) mix(data[i]);
  }

  mix(host.placedSpriteObjects.size);
  for (const [layerType, sprites] of host.placedSpriteObjects) {
    mixString(layerType);
    mix(sprites.length);
    for (const sprite of sprites) {
      mix(sprite.anchorX);
      mix(sprite.anchorY);
      mix(sprite.gid);
    }
  }

  mix(host.objectInstances.size);
  for (const instance of host.objectInstances.values()) {
    mixString(instance.layerId);
    mix(instance.gridX);
    mix(instance.gridY);
  }

  return (hash >>> 0).toString(36);
}

function minimapContentCacheKey(host: RenderDrawHost, width: number, height: number): string {
  return [
    width,
    height,
    host.minimapWindowScale,
    host.minimapZoom,
    host.minimapPanX,
    host.minimapPanY,
    host.minimapMode,
    host.isDarkMode ? 1 : 0,
    minimapContentSignature(host),
  ].join('|');
}

function paintMinimapContent(
  host: RenderDrawHost,
  tilePixel: number,
  offsetX: number,
  offsetY: number,
): void {
  // Engines draw tile layers in authored file order. Keep that order here; collision
  // is a separate data layer and is rendered last as a map overlay.
  const allVisibleLayers = [...host.tileLayers].filter(l => l.visible);
  const nonCollisionLayers = allVisibleLayers.filter(l => {
    const type = (l.type || '').toLowerCase();
    const name = (l.name || '').toLowerCase();
    return !(type === 'collision' || name.includes('collision'));
  });
  const collisionLayers = allVisibleLayers.filter(l => {
    const type = (l.type || '').toLowerCase();
    const name = (l.name || '').toLowerCase();
    return (type === 'collision' || name.includes('collision'));
  });

  const renderLayers = nonCollisionLayers;

  // Draw non-collision tiles in selected view (top-down or isometric)
  for (let tileY = 0; tileY < host.mapHeight; tileY++) {
    for (let tileX = 0; tileX < host.mapWidth; tileX++) {
      const index = tileY * host.mapWidth + tileX;

      // Draw each layer from bottom to top for this cell
      for (let i = 0; i < renderLayers.length; i++) {
        const layer = renderLayers[i];
        const gid = layer.data[index];
        
        if (gid > 0) {
          const lType = (layer.type || '').toLowerCase();
          const lName = (layer.name || '').toLowerCase();

          let pixelX: number;
          let pixelY: number;

          if (host.minimapMode === 'isometric') {
            pixelX = offsetX + (tileX - tileY) * (tilePixel / 2);
            pixelY = offsetY + (tileX + tileY) * (tilePixel / 4);
          } else {
            pixelX = offsetX + tileX * tilePixel;
            pixelY = offsetY + tileY * tilePixel;
          }

          let fillColor = '';
          let strokeColor = '';
          let isDashed = false;

          if (lType === 'background' || lName.includes('background')) {
            fillColor = `rgba(139, 69, 19, 0.8)`; // Brown
            strokeColor = `rgba(139, 69, 19, 1)`;
          } else if (lType === 'object' || lName.includes('object')) {
            fillColor = `rgba(30, 144, 255, 0.8)`; // Blue
            strokeColor = `rgba(30, 144, 255, 1)`;
          } else {
            const hue = (gid * 137.5) % 360;
            const layerIndex = host.tileLayers.indexOf(layer);
            fillColor = `hsl(${hue}, 55%, ${layerIndex === 0 ? '45%' : '60%'})`;
            strokeColor = `hsl(${hue}, 55%, ${layerIndex === 0 ? '35%' : '50%'})`;
          }

          host.ctx.fillStyle = fillColor;

          if (isDashed) {
            host.ctx.setLineDash([2, 2]);
          } else {
            host.ctx.setLineDash([]);
          }

          if (host.minimapMode === 'isometric') {
            host.ctx.beginPath();
            host.ctx.moveTo(pixelX, pixelY); // top
            host.ctx.lineTo(pixelX + tilePixel / 2, pixelY + tilePixel / 4); // right
            host.ctx.lineTo(pixelX, pixelY + tilePixel / 2); // bottom
            host.ctx.lineTo(pixelX - tilePixel / 2, pixelY + tilePixel / 4); // left
            host.ctx.fill();
            
            // Draw subtle stroke for clarity
            host.ctx.strokeStyle = strokeColor;
            host.ctx.lineWidth = 0.5;
            host.ctx.stroke();
          } else {
            host.ctx.fillRect(pixelX, pixelY, tilePixel, tilePixel);
            if (isDashed) {
              host.ctx.strokeStyle = strokeColor;
              host.ctx.lineWidth = 0.5;
              host.ctx.strokeRect(pixelX, pixelY, tilePixel, tilePixel);
            }
          }

          host.ctx.setLineDash([]);
        }
      }
    }
  }

  // Also render sprite objects for each visible layer on minimap
  for (let layerIndex = 0; layerIndex < host.tileLayers.length; layerIndex++) {
    const layer = host.tileLayers[layerIndex];
    if (!layer.visible) continue;

    const spriteObjects = host.placedSpriteObjects.get(layer.type);
    if (spriteObjects && spriteObjects.length > 0) {
      for (const spriteObj of spriteObjects) {
        let pixelX: number;
        let pixelY: number;

        if (host.minimapMode === 'isometric') {
          pixelX = offsetX + (spriteObj.anchorX - spriteObj.anchorY) * (tilePixel / 2);
          pixelY = offsetY + (spriteObj.anchorX + spriteObj.anchorY) * (tilePixel / 4);
        } else {
          pixelX = offsetX + spriteObj.anchorX * tilePixel;
          pixelY = offsetY + spriteObj.anchorY * tilePixel;
        }
        
        // Use a slightly brighter color for sprite objects based on layer type
        if (layer.type === 'background') {
          host.ctx.fillStyle = `rgba(160, 82, 45, 0.9)`; // Lighter brown
        } else if (layer.type === 'object') {
          host.ctx.fillStyle = `rgba(65, 105, 225, 0.9)`; // Royal blue
        } else {
          const hue = (spriteObj.gid * 137.5) % 360;
          host.ctx.fillStyle = `hsl(${hue}, 70%, ${layerIndex === 0 ? '50%' : '65%'})`;
        }
        
        if (host.minimapMode === 'isometric') {
          host.ctx.beginPath();
          host.ctx.moveTo(pixelX, pixelY);
          host.ctx.lineTo(pixelX + tilePixel / 2, pixelY + tilePixel / 4);
          host.ctx.lineTo(pixelX, pixelY + tilePixel / 2);
          host.ctx.lineTo(pixelX - tilePixel / 2, pixelY + tilePixel / 4);
          host.ctx.fill();
        } else {
          host.ctx.fillRect(pixelX, pixelY, tilePixel, tilePixel);
        }
      }
    }
  }

  // Render ObjectInstances on the minimap
  if (host.objectInstances && host.objectInstances.size > 0) {
    for (const instance of host.objectInstances.values()) {
      // Find the layer this instance belongs to
      const instanceLayer = host.tileLayers.find(l => l.id.toString() === instance.layerId);
      if (!instanceLayer || !instanceLayer.visible) continue;

      let pixelX: number;
      let pixelY: number;

      if (host.minimapMode === 'isometric') {
        pixelX = offsetX + (instance.gridX - instance.gridY) * (tilePixel / 2);
        pixelY = offsetY + (instance.gridX + instance.gridY) * (tilePixel / 4);
      } else {
        pixelX = offsetX + instance.gridX * tilePixel;
        pixelY = offsetY + instance.gridY * tilePixel;
      }

      // Color based on layer type
      const layerName = (instanceLayer.name || '').toLowerCase();
      if (layerName.includes('object')) {
        host.ctx.fillStyle = `rgba(30, 144, 255, 0.8)`; // Blue for objects
      } else if (layerName.includes('background')) {
        host.ctx.fillStyle = `rgba(139, 69, 19, 0.8)`; // Brown for background
      } else {
        host.ctx.fillStyle = `rgba(200, 200, 200, 0.8)`; // Gray for other
      }

      if (host.minimapMode === 'isometric') {
        host.ctx.beginPath();
        host.ctx.moveTo(pixelX, pixelY);
        host.ctx.lineTo(pixelX + tilePixel / 2, pixelY + tilePixel / 4);
        host.ctx.lineTo(pixelX, pixelY + tilePixel / 2);
        host.ctx.lineTo(pixelX - tilePixel / 2, pixelY + tilePixel / 4);
        host.ctx.fill();
      } else {
        host.ctx.fillRect(pixelX, pixelY, tilePixel, tilePixel);
      }
    }
  }

  // Draw collision layer tiles last so they appear on top of everything
  for (const collisionLayer of collisionLayers) {
    for (let tileY = 0; tileY < host.mapHeight; tileY++) {
      for (let tileX = 0; tileX < host.mapWidth; tileX++) {
        const index = tileY * host.mapWidth + tileX;
        const gid = collisionLayer.data[index];

        if (gid > 0) {
          const kind = collisionMinimapKind(gid);
          if (!kind) continue;

          let pixelX: number;
          let pixelY: number;

          if (host.minimapMode === 'isometric') {
            pixelX = offsetX + (tileX - tileY) * (tilePixel / 2);
            pixelY = offsetY + (tileX + tileY) * (tilePixel / 4);
          } else {
            pixelX = offsetX + tileX * tilePixel;
            pixelY = offsetY + tileY * tilePixel;
          }

          const isWall = kind === 'wall';
          const fillColor = isWall ? `rgba(255, 255, 255, 0.8)` : `rgba(255, 255, 255, 0.2)`;
          const strokeColor = isWall ? `rgba(255, 255, 255, 1)` : `rgba(255, 255, 255, 0.8)`;
          const isDashed = !isWall;

          host.ctx.fillStyle = fillColor;

          if (isDashed) {
            host.ctx.setLineDash([2, 2]);
          } else {
            host.ctx.setLineDash([]);
          }

          if (host.minimapMode === 'isometric') {
            host.ctx.beginPath();
            host.ctx.moveTo(pixelX, pixelY);
            host.ctx.lineTo(pixelX + tilePixel / 2, pixelY + tilePixel / 4);
            host.ctx.lineTo(pixelX, pixelY + tilePixel / 2);
            host.ctx.lineTo(pixelX - tilePixel / 2, pixelY + tilePixel / 4);
            host.ctx.fill();
            
            host.ctx.strokeStyle = strokeColor;
            host.ctx.lineWidth = 0.5;
            host.ctx.stroke();
          } else {
            host.ctx.fillRect(pixelX, pixelY, tilePixel, tilePixel);
            if (isDashed) {
              host.ctx.strokeStyle = strokeColor;
              host.ctx.lineWidth = 0.5;
              host.ctx.strokeRect(pixelX, pixelY, tilePixel, tilePixel);
            }
          }

          host.ctx.setLineDash([]);
        }
      }
    }
  }

  // Optional subtle grid for clarity when tiles are large enough
  if (tilePixel >= 3) {
    host.ctx.strokeStyle = host.isDarkMode ? 'rgba(255,255,255,0.3)' : 'rgba(0,0,0,0.25)';
    host.ctx.lineWidth = 1;
    for (let ty = 0; ty < host.mapHeight; ty++) {
      for (let tx = 0; tx < host.mapWidth; tx++) {
        if (host.minimapMode === 'isometric') {
          const gx = offsetX + (tx - ty) * (tilePixel / 2);
          const gy = offsetY + (tx + ty) * (tilePixel / 4);
          host.ctx.beginPath();
          host.ctx.moveTo(gx, gy);
          host.ctx.lineTo(gx + tilePixel / 2, gy + tilePixel / 4);
          host.ctx.lineTo(gx, gy + tilePixel / 2);
          host.ctx.lineTo(gx - tilePixel / 2, gy + tilePixel / 4);
          host.ctx.stroke();
        } else {
          const gx = offsetX + tx * tilePixel + 0.25;
          const gy = offsetY + ty * tilePixel + 0.25;
          host.ctx.strokeRect(gx, gy, tilePixel - 0.5, tilePixel - 0.5);
        }
      }
    }
  }

}

export function drawMiniMap(host: RenderDrawHost): void {
  if (!host.showMinimap) return;

  // Minimap dimensions and position (bottom-right corner of the canvas)
  const minimapWidth = Math.floor(150 * host.minimapWindowScale);
  const minimapHeight = Math.floor(120 * host.minimapWindowScale);
  const padding = 10;
  let x = host.mapCanvas.width - minimapWidth - padding;
  let y = host.mapCanvas.height - minimapHeight - padding;
  // Clamp inside canvas to avoid drawing outside if the canvas is smaller
  x = Math.max(0, Math.min(host.mapCanvas.width - minimapWidth, x));
  y = Math.max(0, Math.min(host.mapCanvas.height - minimapHeight, y));
  // Update cached bounds for hit testing
  host.lastMiniMapBounds = { x, y, w: minimapWidth, h: minimapHeight };

  // Save current context state
  host.ctx.save();

  // Draw minimap background and border with rounded corners
  const outerPad = 5;
  const outerX = x - outerPad;
  const outerY = y - outerPad;
  const outerW = minimapWidth + outerPad * 2;
  const outerH = minimapHeight + outerPad * 2;
  const outerRadius = Math.min(12, Math.floor(Math.min(outerW, outerH) / 6));

  const innerRadius = Math.min(8, Math.floor(Math.min(minimapWidth, minimapHeight) / 8));

  // helper to create rounded rect path
  const roundedRectPath = (rx: number, ry: number, rw: number, rh: number, rr: number) => {
    const r = Math.max(0, Math.min(rr, Math.min(rw, rh) / 2));
    host.ctx.beginPath();
    host.ctx.moveTo(rx + r, ry);
    host.ctx.lineTo(rx + rw - r, ry);
    host.ctx.quadraticCurveTo(rx + rw, ry, rx + rw, ry + r);
    host.ctx.lineTo(rx + rw, ry + rh - r);
    host.ctx.quadraticCurveTo(rx + rw, ry + rh, rx + rw - r, ry + rh);
    host.ctx.lineTo(rx + r, ry + rh);
    host.ctx.quadraticCurveTo(rx, ry + rh, rx, ry + rh - r);
    host.ctx.lineTo(rx, ry + r);
    host.ctx.quadraticCurveTo(rx, ry, rx + r, ry);
    host.ctx.closePath();
  };

  // Outer background (slightly transparent)
  host.ctx.fillStyle = host.isDarkMode ? 'rgba(42, 42, 42, 0.9)' : 'rgba(0, 0, 0, 0.7)';
  roundedRectPath(outerX, outerY, outerW, outerH, outerRadius);
  host.ctx.fill();

  // Inner minimap background
  host.ctx.fillStyle = host.isDarkMode ? '#2a2a2a' : '#f0f0f0';
  roundedRectPath(x, y, minimapWidth, minimapHeight, innerRadius);
  host.ctx.fill();

  // Draw border with rounded corners
  host.ctx.strokeStyle = host.isDarkMode ? '#999' : '#333';
  host.ctx.lineWidth = 1;
  roundedRectPath(x, y, minimapWidth, minimapHeight, innerRadius);
  host.ctx.stroke();

  // Calculate crisp integer tile pixel size to ensure squares (disable fractional scaling)
  // We choose the largest integer tile size that fits both directions.
  let tilePixel: number;
  let mapPixelWidth: number;
  let mapPixelHeight: number;
  let offsetX: number;
  let offsetY: number;

  if (host.minimapMode === 'isometric') {
    const maxTileWidth = Math.floor(minimapWidth * 2 / (host.mapWidth + host.mapHeight)) || 1;
    const maxTileHeight = Math.floor(minimapHeight * 4 / (host.mapWidth + host.mapHeight)) || 1;
    tilePixel = Math.max(1, Math.min(maxTileWidth, maxTileHeight)) * host.minimapZoom;

    // We can allow sub-pixel sizes here for smooth zooming or round it

    mapPixelWidth = (host.mapWidth + host.mapHeight) * (tilePixel / 2);
    mapPixelHeight = (host.mapWidth + host.mapHeight) * (tilePixel / 4);

    offsetX = x + minimapWidth / 2 - (host.mapWidth - host.mapHeight) * (tilePixel / 4) + host.minimapPanX;
    offsetY = y + minimapHeight / 2 - (host.mapWidth + host.mapHeight) * (tilePixel / 8) + host.minimapPanY;
  } else {
    const maxTileWidth = Math.floor(minimapWidth / host.mapWidth) || 1;
    const maxTileHeight = Math.floor(minimapHeight / host.mapHeight) || 1;
    tilePixel = Math.max(1, Math.min(maxTileWidth, maxTileHeight)) * host.minimapZoom;

    mapPixelWidth = host.mapWidth * tilePixel;
    mapPixelHeight = host.mapHeight * tilePixel;
    offsetX = x + Math.floor((minimapWidth - mapPixelWidth) / 2) + host.minimapPanX;
    offsetY = y + Math.floor((minimapHeight - mapPixelHeight) / 2) + host.minimapPanY;
  }

// Draw minimap contents within clipping region so zoom doesn't leak out
host.ctx.save();
roundedRectPath(x, y, minimapWidth, minimapHeight, innerRadius);
host.ctx.clip();

// Disable smoothing for pixel-perfect minimap (modern engines)
host.ctx.imageSmoothingEnabled = false;

  const cacheKey = minimapContentCacheKey(host, minimapWidth, minimapHeight);
  if (typeof document === 'undefined') {
    paintMinimapContent(host, tilePixel, offsetX, offsetY);
  } else {
    let cache = minimapCacheByHost.get(host as object);
    if (!cache || cache.width !== minimapWidth || cache.height !== minimapHeight) {
      const canvas = document.createElement('canvas');
      canvas.width = minimapWidth;
      canvas.height = minimapHeight;
      const cacheCtx = canvas.getContext('2d');
      if (cacheCtx) {
        cache = { canvas, ctx: cacheCtx, key: '', width: minimapWidth, height: minimapHeight, lastRenderedAt: 0 };
        minimapCacheByHost.set(host as object, cache);
      } else {
        cache = undefined;
      }
    }

    if (!cache) {
      paintMinimapContent(host, tilePixel, offsetX, offsetY);
    } else {
      if (cache.key !== cacheKey) {
        const now = Date.now();
        const throttled =
          cache.key !== '' &&
          host.isPointerDown?.() === true &&
          now - cache.lastRenderedAt < MINIMAP_REFRESH_MS;
        if (!throttled) {
          cache.ctx.clearRect(0, 0, minimapWidth, minimapHeight);
          const cacheHost = Object.create(host) as RenderDrawHost;
          cacheHost.ctx = cache.ctx;
          paintMinimapContent(cacheHost, tilePixel, offsetX - x, offsetY - y);
          cache.key = cacheKey;
          cache.lastRenderedAt = now;
        }
      }
      host.ctx.drawImage(cache.canvas, x, y);
    }
  }

  // Draw live actor/hero markers on top of the cached minimap content.
  if (tilePixel > 0) {
    const markerScale = 0.6;
    const drawMinimapMarker = (cellX: number, cellY: number, fill: string) => {
      host.ctx.fillStyle = fill;

      if (host.minimapMode === 'isometric') {
        const centerX = offsetX + (cellX - cellY) * (tilePixel / 2);
        const centerY = offsetY + (cellX + cellY + 1) * (tilePixel / 4);
        const halfW = Math.max(0.5, (tilePixel * markerScale) / 2);
        const halfH = Math.max(0.5, (tilePixel * markerScale) / 4);

        host.ctx.beginPath();
        host.ctx.moveTo(centerX, centerY - halfH);
        host.ctx.lineTo(centerX + halfW, centerY);
        host.ctx.lineTo(centerX, centerY + halfH);
        host.ctx.lineTo(centerX - halfW, centerY);
        host.ctx.closePath();
        host.ctx.fill();
      } else {
        const size = Math.max(1, tilePixel * markerScale);
        const centerX = offsetX + (cellX + 0.5) * tilePixel;
        const centerY = offsetY + (cellY + 0.5) * tilePixel;
        host.ctx.fillRect(centerX - size / 2, centerY - size / 2, size, size);
      }
    };

    for (const object of host.objects) {
      if (object.type !== 'enemy' && object.type !== 'npc') continue;

      const cellX = Math.floor(object.x);
      const cellY = Math.floor(object.y);
      if (cellX < 0 || cellY < 0 || cellX >= host.mapWidth || cellY >= host.mapHeight) continue;

      const actorLayer = host.tileLayers.find(l => l.type === object.type);
      if (actorLayer && !actorLayer.visible) continue;
      if (host.isObjectHidden?.(object)) continue;

      drawMinimapMarker(
        cellX,
        cellY,
        object.type === 'enemy' ? 'rgba(255, 0, 0, 0.9)' : 'rgba(255, 255, 0, 0.9)',
      );
    }

    const heroCellX = Math.floor(host.heroX);
    const heroCellY = Math.floor(host.heroY);
    if (heroCellX >= 0 && heroCellY >= 0 && heroCellX < host.mapWidth && heroCellY < host.mapHeight) {
      drawMinimapMarker(heroCellX, heroCellY, 'rgba(255, 128, 0, 0.95)');
    }
  }

  // Draw red overlay for hovered cell in minimap
  if (host.minimapHoverCoords && tilePixel > 0) {
    const { x: hoverX, y: hoverY } = host.minimapHoverCoords;
    
    host.ctx.fillStyle = 'rgba(255, 0, 0, 0.7)';
    
    if (host.minimapMode === 'isometric') {
      const gx = offsetX + (hoverX - hoverY) * (tilePixel / 2);
      const gy = offsetY + (hoverX + hoverY) * (tilePixel / 4);
      host.ctx.beginPath();
      host.ctx.moveTo(gx, gy);
      host.ctx.lineTo(gx + tilePixel / 2, gy + tilePixel / 4);
      host.ctx.lineTo(gx, gy + tilePixel / 2);
      host.ctx.lineTo(gx - tilePixel / 2, gy + tilePixel / 4);
      host.ctx.fill();
    } else {
      const pixelX = offsetX + hoverX * tilePixel;
      const pixelY = offsetY + hoverY * tilePixel;
      host.ctx.fillRect(pixelX, pixelY, tilePixel, tilePixel);
    }
  }

  if (host.activeEventPreview && tilePixel > 0) {
    const { x: aX, y: aY, width, height } = host.activeEventPreview;
    const w = Math.max(1, width);
    const h = Math.max(1, height);

    const drawMinimapShape = (sX: number, sY: number, sW: number, sH: number, fill: string, stroke: string) => {
      host.ctx.fillStyle = fill;
      host.ctx.strokeStyle = stroke;
      host.ctx.lineWidth = 1;

      if (host.minimapMode === 'isometric') {
        const getMinimapPoint = (mX: number, mY: number) => ({
          x: offsetX + (mX - mY) * (tilePixel / 2),
          y: offsetY + (mX + mY) * (tilePixel / 4)
        });

        const p1 = getMinimapPoint(sX, sY);
        const p2 = getMinimapPoint(sX + sW - 1, sY);
        const p3 = getMinimapPoint(sX + sW - 1, sY + sH - 1);
        const p4 = getMinimapPoint(sX, sY + sH - 1);

        host.ctx.beginPath();
        host.ctx.moveTo(p1.x, p1.y);
        host.ctx.lineTo(p2.x + tilePixel / 2, p2.y + tilePixel / 4);
        host.ctx.lineTo(p3.x, p3.y + tilePixel / 2);
        host.ctx.lineTo(p4.x - tilePixel / 2, p4.y + tilePixel / 4);
        host.ctx.closePath();

        host.ctx.fill();
        host.ctx.stroke();
      } else {
        const pixelX = offsetX + sX * tilePixel;
        const pixelY = offsetY + sY * tilePixel;
        host.ctx.fillRect(pixelX, pixelY, sW * tilePixel, sH * tilePixel);
        host.ctx.strokeRect(pixelX, pixelY, sW * tilePixel, sH * tilePixel);
      }
    };

    if (w > 1 || h > 1) {
      drawMinimapShape(aX, aY, w, h, 'rgba(255, 165, 0, 0.2)', 'rgba(255, 140, 0, 0.4)');
    }
    drawMinimapShape(aX, aY, 1, 1, 'rgba(255, 165, 0, 0.6)', 'rgba(255, 140, 0, 0.9)');
  }

  if (host.activeHotspotPreview && tilePixel > 0) {
    const { x: hX, y: hY, width: hWidth, height: hHeight } = host.activeHotspotPreview;
    const hw = Math.max(1, hWidth);
    const hh = Math.max(1, hHeight);

    const drawMinimapShape2 = (sX: number, sY: number, sW: number, sH: number, fill: string, stroke: string) => {
      host.ctx.fillStyle = fill;
      host.ctx.strokeStyle = stroke;
      host.ctx.lineWidth = 1;

      if (host.minimapMode === 'isometric') {
        const getMinimapPoint = (mX: number, mY: number) => ({
          x: offsetX + (mX - mY) * (tilePixel / 2),
          y: offsetY + (mX + mY) * (tilePixel / 4)
        });

        const p1 = getMinimapPoint(sX, sY);
        const p2 = getMinimapPoint(sX + sW - 1, sY);
        const p3 = getMinimapPoint(sX + sW - 1, sY + sH - 1);
        const p4 = getMinimapPoint(sX, sY + sH - 1);

        host.ctx.beginPath();
        host.ctx.moveTo(p1.x, p1.y);
        host.ctx.lineTo(p2.x + tilePixel / 2, p2.y + tilePixel / 4);
        host.ctx.lineTo(p3.x, p3.y + tilePixel / 2);
        host.ctx.lineTo(p4.x - tilePixel / 2, p4.y + tilePixel / 4);
        host.ctx.closePath();

        host.ctx.fill();
        host.ctx.stroke();
      } else {
        const pixelX = offsetX + sX * tilePixel;
        const pixelY = offsetY + sY * tilePixel;
        host.ctx.fillRect(pixelX, pixelY, sW * tilePixel, sH * tilePixel);
        host.ctx.strokeRect(pixelX, pixelY, sW * tilePixel, sH * tilePixel);
      }
    };

    if (hw > 1 || hh > 1) {
      drawMinimapShape2(hX, hY, hw, hh, 'rgba(236, 72, 153, 0.2)', 'rgba(219, 39, 119, 0.4)');
    }
    drawMinimapShape2(hX, hY, 1, 1, 'rgba(236, 72, 153, 0.6)', 'rgba(219, 39, 119, 0.9)');
  }

  // End clipping mask for minimap contents
  host.ctx.restore();
  
  // Draw minimalistic resize arrow icon at top-left corner
  host.ctx.strokeStyle = host.isDarkMode ? '#bbb' : '#666';
  host.ctx.lineWidth = 1.5;
  host.ctx.beginPath();
  // Simple diagonal arrow: top-left to bottom-right
  host.ctx.moveTo(x + 5, y + 5);
  host.ctx.lineTo(x + 15, y + 15);
  // Arrowhead on top-left end
  host.ctx.moveTo(x + 8, y + 5);
  host.ctx.lineTo(x + 5, y + 5);
  host.ctx.lineTo(x + 5, y + 8);
  // Arrowhead on bottom-right end
  host.ctx.moveTo(x + 15, y + 12);
  host.ctx.lineTo(x + 15, y + 15);
  host.ctx.lineTo(x + 12, y + 15);
  host.ctx.stroke();

  // Restore context state
  host.ctx.restore();
}
