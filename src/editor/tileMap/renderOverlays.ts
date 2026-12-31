import type { TileLayer, Tool, MapObject } from '@/types';
import { COLLISION_LAYER_TYPE } from './constants';
import { drawEventBadge } from './renderDraw';
import { MAP_TARGET_CURSOR } from '@/components/mapTargets';
import { collisionOverlayStyle } from '@/editor/collisionValues';
import type { CollisionOverlayStyle } from '@/editor/collisionValues';
import { drawGridLines } from './gridRender';
import type { VisibleMapBounds } from './viewportBounds';

// Level-of-detail threshold: below this on-screen tile width the collision
// overlay is skipped (it becomes noise and costs O(area) paths). The grid's
// own threshold lives in gridRender.ts.
const COLLISION_OVERLAY_LOD_MIN_TILE_PX = 4;

// Feature switch: while a view interaction (pinch/pan drag) is in progress,
// zoom-triggered re-bakes of the collision cache are deferred until it settles
// — the same soften-then-sharpen cycle the ground cache already has
// (renderDraw.ts renderGroundCacheIfNeeded). Zoom used to re-bake the whole map
// on every zoom-change frame, which froze the UI for one full-map bake per
// frame on dense maps. A/B at runtime without rebuilding:
// `window.__FLARE_COLLISION_DEFER__ = false` restores the old behavior.
function isCollisionDeferEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  const override = (window as unknown as { __FLARE_COLLISION_DEFER__?: boolean }).__FLARE_COLLISION_DEFER__;
  return override === undefined ? true : override;
}

export interface RenderOverlaysHost {
  activeEventPreview: { x: number; y: number; width: number; height: number } | null;
  activeHotspotPreview: { x: number; y: number; width: number; height: number } | null;
  ctx: CanvasRenderingContext2D;
  currentSelectionTool: 'rectangular' | 'multi-cell' | 'magic-wand' | 'same-tile' | 'circular';
  debugMode: boolean;
  drawActiveEventPreview(): void;
  drawActiveHotspotPreview(): void;
  drawActorPlaceholders(): void;
  drawCircularSelectionPreview(): void;
  drawCollisionOverlay(): void;
  drawDebugInfo(): void;
  drawEventDragHover(): void;
  drawEvents(): void;
  drawGrid(): void;
  drawHeroPosition(): void;
  drawHover(): void;
  drawMiniMap(): void;
  drawNpcDragHover(): void;
  drawRectangularSelectionPreview(): void;
  drawSelection(): void;
  drawShapePreview(): void;
  drawStampPreview(): void;
  drawTiles(): void;
  eventDragHoverX: number;
  eventDragHoverY: number;
  getActiveLayer(): TileLayer | null;
  getContentVersion?(): number;
  getObjectsAtPosition(x: number, y: number): MapObject[];
  getVisibleMapBounds?(marginCells?: number): VisibleMapBounds | null;
  hoverX: number;
  hoverY: number;
  isDarkMode: boolean;
  isDrawingShape: boolean;
  isInteractionSettled?(): boolean;
  isSelecting: boolean;
  mapCanvas: HTMLCanvasElement;
  mapHeight: number;
  mapToScreen(mapX: number, mapY: number): { x: number; y: number };
  mapWidth: number;
  npcDragHoverX: number;
  npcDragHoverY: number;
  panX: number;
  panY: number;
  selection: { active: boolean; startX: number; startY: number; endX: number; endY: number; tiles: Array<{x: number, y: number, gid: number}>; };
  shapeDrawing: { active: boolean; startX: number; startY: number; endX: number; endY: number; preview: Array<{x: number, y: number}>; };
  tileLayers: TileLayer[];
  tileSizeX: number;
  tileSizeY: number;
  zoom: number;
}

export function draw(host: RenderOverlaysHost): void {
  // Clear canvas
  host.ctx.clearRect(0, 0, host.mapCanvas.width, host.mapCanvas.height);
  
  // Save context state
  host.ctx.save();
  
  // Apply zoom and pan transformations to the drawing context
  // Note: We don't apply transformations here since they're already applied in mapToScreen()
  
  // Draw grid (always stroked live as a vector — see drawGridLines — so it
  // stays a crisp 1px at every zoom and never jumps or blinks).
  host.drawGrid();
  
  // Draw tiles
  host.drawTiles();

  // Draw hover
  if (host.hoverX >= 0 && host.hoverY >= 0) {
    host.drawHover();
  }
  
  // Draw NPC drag hover (external drag-drop from NPC list)
  if (host.npcDragHoverX >= 0 && host.npcDragHoverY >= 0) {
    host.drawNpcDragHover();
  }

  // Draw event drag hover (external drag-drop from Event list)
  if (host.eventDragHoverX >= 0 && host.eventDragHoverY >= 0) {
    host.drawEventDragHover();
  }
  
  // Draw selection
  host.drawSelection();

  // Hero, actors, and events are drawn by drawTiles inside the object layer
  // depth pass so they sort with object tiles and stay below overlay layers.

  // Draw shape preview
  host.drawShapePreview();

  // Draw active event preview if interacting with EventDialog
  host.drawActiveEventPreview();

  // Draw active hotspot preview (pink overlay)
  host.drawActiveHotspotPreview();

  // Draw collision overlay last so collision borders are always on top.
  host.drawCollisionOverlay();
  
  // Restore context state
  host.ctx.restore();
  
  // Update mini map (not affected by zoom/pan)
  host.drawMiniMap();
  
  // Draw stamp preview
  host.drawStampPreview();
  
  // Draw debug info if enabled
  host.drawDebugInfo();
}

// ---------------------------------------------------------------------------
// Collision overlay view cache. Collision diamonds are static content, so we
// bake them at the exact host zoom into an offscreen bitmap that covers the
// visible cells plus a margin and blit that bitmap 1:1 per frame (no scaling,
// crisp lines, ~2 ms). A zoom gesture blits the stale bake scaled until the
// interaction settles (isCollisionDeferEnabled) and then re-bakes once at the
// final zoom. When a pan leaves the baked margin the bitmap is shifted in
// place and only the newly exposed cells are painted, so pan frames stay
// cheap instead of rebuilding an O(area) path every frame.
//
// The diamond geometry itself is cached in world space as Path2D batches per
// 64-cell chunk (built lazily, invalidated with the content version). A full
// bake fills those cached paths under a pan/zoom transform instead of walking
// every visible cell and issuing moveTo/lineTo per diamond on every bake.
// ---------------------------------------------------------------------------
const COLLISION_VIEW_MARGIN_RATIO = 0.5;
const COLLISION_VIEW_MAX_PIXELS = 12_000_000;
const COLLISION_VIEW_PAD_PX = 2;
const COLLISION_PATH_CHUNK = 64;

interface CollisionPathChunk {
  batches: Array<{ style: CollisionOverlayStyle; path: Path2D }>;
}

interface CollisionPathCache {
  version: number;
  data: ArrayLike<number>;
  mapWidth: number;
  mapHeight: number;
  chunks: Map<number, CollisionPathChunk>;
}

interface CollisionViewCache {
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  version: number;
  zoom: number;
  pxMinX: number;
  pxMinY: number;
  pxMaxX: number;
  pxMaxY: number;
  paths: CollisionPathCache | null;
}

interface CollisionViewRect {
  pxMinX: number;
  pxMinY: number;
  pxMaxX: number;
  pxMaxY: number;
}

const collisionCacheByHost = new WeakMap<object, CollisionViewCache>();

function getOrCreateCollisionCache(host: RenderOverlaysHost): CollisionViewCache {
  let cache = collisionCacheByHost.get(host as object);
  if (!cache) {
    cache = {
      canvas: null,
      ctx: null,
      version: -1,
      zoom: -1,
      pxMinX: 0,
      pxMinY: 0,
      pxMaxX: -1,
      pxMaxY: -1,
      paths: null,
    };
    collisionCacheByHost.set(host as object, cache);
  }
  return cache;
}

function clampCollisionCells(host: RenderOverlaysHost, bounds: VisibleMapBounds | null | undefined): VisibleMapBounds {
  return {
    minX: Math.max(0, bounds ? bounds.minX : 0),
    minY: Math.max(0, bounds ? bounds.minY : 0),
    maxX: Math.min(host.mapWidth - 1, bounds ? bounds.maxX : host.mapWidth - 1),
    maxY: Math.min(host.mapHeight - 1, bounds ? bounds.maxY : host.mapHeight - 1),
  };
}

// Visible viewport in cache pixels (world * zoom) for a cache baked at `zoom`.
// `zoom` may differ from host.zoom mid-gesture, where a stale bake is blitted
// scaled.
function collisionViewportPxRect(host: RenderOverlaysHost, zoom: number): CollisionViewRect {
  const offsetX = host.mapCanvas.width / 2 + host.panX;
  const offsetY = 100 + host.panY;
  const scale = zoom / host.zoom;
  return {
    pxMinX: -offsetX * zoom,
    pxMinY: -offsetY * zoom,
    pxMaxX: host.mapCanvas.width * scale - offsetX * zoom,
    pxMaxY: host.mapCanvas.height * scale - offsetY * zoom,
  };
}

// Bake rectangle: the visible viewport plus a margin (fraction of each
// dimension), capped at COLLISION_VIEW_MAX_PIXELS by shrinking the margin.
// The rectangle is axis-aligned in world pixels — never derived from map-cell
// bounds, whose rotated iso shape would inflate the canvas ~2x per axis.
function collisionBakeRect(host: RenderOverlaysHost, zoom: number): CollisionViewRect {
  const vis = collisionViewportPxRect(host, zoom);
  const width = vis.pxMaxX - vis.pxMinX;
  const height = vis.pxMaxY - vis.pxMinY;
  let marginX = Math.round(width * COLLISION_VIEW_MARGIN_RATIO);
  let marginY = Math.round(height * COLLISION_VIEW_MARGIN_RATIO);
  if ((width + marginX * 2) * (height + marginY * 2) > COLLISION_VIEW_MAX_PIXELS) {
    const grow = Math.sqrt(COLLISION_VIEW_MAX_PIXELS / Math.max(1, width * height));
    const factor = Math.max(0, (grow - 1) / 2);
    marginX = Math.floor(width * factor);
    marginY = Math.floor(height * factor);
  }
  return {
    pxMinX: Math.floor(vis.pxMinX - marginX),
    pxMinY: Math.floor(vis.pxMinY - marginY),
    pxMaxX: Math.ceil(vis.pxMaxX + marginX),
    pxMaxY: Math.ceil(vis.pxMaxY + marginY),
  };
}

// Cells whose diamond bounding box intersects the world rectangle behind
// `rect`; diamond (x, y) has its box at (x - y) * halfTileX ± halfTileX and
// (x + y) * halfTileY ± halfTileY.
function collisionCellsForRect(host: RenderOverlaysHost, rect: CollisionViewRect, zoom: number): VisibleMapBounds | null {
  const halfTileX = host.tileSizeX / 2;
  const halfTileY = host.tileSizeY / 2;
  const diffMin = rect.pxMinX / zoom / halfTileX - 1;
  const diffMax = rect.pxMaxX / zoom / halfTileX + 1;
  const sumMin = rect.pxMinY / zoom / halfTileY - 1;
  const sumMax = rect.pxMaxY / zoom / halfTileY + 1;
  const minX = Math.max(0, Math.ceil((diffMin + sumMin) / 2));
  const maxX = Math.min(host.mapWidth - 1, Math.floor((diffMax + sumMax) / 2));
  const minY = Math.max(0, Math.ceil((sumMin - diffMax) / 2));
  const maxY = Math.min(host.mapHeight - 1, Math.floor((sumMax - diffMin) / 2));
  if (minX > maxX || minY > maxY) return null;
  return { minX, minY, maxX, maxY };
}

function paintCollisionDiamonds(opts: {
  ctx: CanvasRenderingContext2D;
  collisionLayer: TileLayer;
  mapWidth: number;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  halfTileX: number;
  halfTileY: number;
  mapToScreen: (mapX: number, mapY: number) => { x: number; y: number };
  lineWidth: number;
  skip?: (mapX: number, mapY: number) => boolean;
}): void {
  const { ctx, collisionLayer, mapWidth, minX, minY, maxX, maxY, halfTileX, halfTileY, mapToScreen, lineWidth, skip } = opts;

  // Group diamonds by overlay style so the whole overlay is rasterized with a
  // handful of path batches instead of a beginPath/fill/stroke per cell.
  // Collision values are few (0-8), so the number of batches stays tiny.
  const batches = new Map<string, { style: CollisionOverlayStyle; cells: Array<[number, number]> }>();

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const gid = collisionLayer.data[y * mapWidth + x];
      if (gid <= 0) continue;
      if (skip && skip(x, y)) continue;
      const style = collisionOverlayStyle(gid);
      const key = `${style.stroke}\u0000${style.fill ?? ''}\u0000${style.dash.join(',')}`;
      let batch = batches.get(key);
      if (!batch) {
        batch = { style, cells: [] };
        batches.set(key, batch);
      }
      batch.cells.push([x, y]);
    }
  }

  ctx.save();
  ctx.globalAlpha = 1;
  ctx.lineWidth = lineWidth;

  for (const batch of batches.values()) {
    ctx.beginPath();
    for (const [x, y] of batch.cells) {
      const p = mapToScreen(x, y);
      ctx.moveTo(p.x, p.y - halfTileY);
      ctx.lineTo(p.x + halfTileX, p.y);
      ctx.lineTo(p.x, p.y + halfTileY);
      ctx.lineTo(p.x - halfTileX, p.y);
      ctx.closePath();
    }

    const style = batch.style;
    ctx.fillStyle = style.fill ?? 'rgba(0, 0, 0, 0)';
    ctx.strokeStyle = style.stroke;
    ctx.setLineDash(style.dash);
    if (style.fill) ctx.fill();
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function collisionPathsAvailable(): boolean {
  return typeof Path2D !== 'undefined';
}

function getCollisionPathCache(
  cache: CollisionViewCache,
  host: RenderOverlaysHost,
  collisionLayer: TileLayer,
  version: number,
): CollisionPathCache {
  const existing = cache.paths;
  if (
    existing &&
    existing.version === version &&
    existing.data === collisionLayer.data &&
    existing.mapWidth === host.mapWidth &&
    existing.mapHeight === host.mapHeight
  ) {
    return existing;
  }
  const created: CollisionPathCache = {
    version,
    data: collisionLayer.data,
    mapWidth: host.mapWidth,
    mapHeight: host.mapHeight,
    chunks: new Map(),
  };
  cache.paths = created;
  return created;
}

function getCollisionPathChunk(
  pathCache: CollisionPathCache,
  collisionLayer: TileLayer,
  chunkX: number,
  chunkY: number,
  halfTileX: number,
  halfTileY: number,
): CollisionPathChunk {
  const key = chunkY * 65536 + chunkX;
  let chunk = pathCache.chunks.get(key);
  if (chunk) return chunk;

  const batches = new Map<string, { style: CollisionOverlayStyle; path: Path2D }>();
  const minX = chunkX * COLLISION_PATH_CHUNK;
  const minY = chunkY * COLLISION_PATH_CHUNK;
  const maxX = Math.min(pathCache.mapWidth - 1, minX + COLLISION_PATH_CHUNK - 1);
  const maxY = Math.min(pathCache.mapHeight - 1, minY + COLLISION_PATH_CHUNK - 1);
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const gid = collisionLayer.data[y * pathCache.mapWidth + x];
      if (gid <= 0) continue;
      const style = collisionOverlayStyle(gid);
      const styleKey = `${style.stroke}|${style.fill ?? ''}|${style.dash.join(',')}`;
      let batch = batches.get(styleKey);
      if (!batch) {
        batch = { style, path: new Path2D() };
        batches.set(styleKey, batch);
      }
      const cx = (x - y) * halfTileX;
      const cy = (x + y) * halfTileY;
      batch.path.moveTo(cx, cy - halfTileY);
      batch.path.lineTo(cx + halfTileX, cy);
      batch.path.lineTo(cx, cy + halfTileY);
      batch.path.lineTo(cx - halfTileX, cy);
      batch.path.closePath();
    }
  }
  chunk = { batches: Array.from(batches.values()) };
  pathCache.chunks.set(key, chunk);
  return chunk;
}

function paintCollisionPathChunks(opts: {
  ctx: CanvasRenderingContext2D;
  pathCache: CollisionPathCache;
  collisionLayer: TileLayer;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  halfTileX: number;
  halfTileY: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  lineWidth: number;
}): void {
  const {
    ctx, pathCache, collisionLayer, minX, minY, maxX, maxY,
    halfTileX, halfTileY, zoom, offsetX, offsetY, lineWidth,
  } = opts;
  ctx.save();
  ctx.translate(offsetX, offsetY);
  ctx.scale(zoom, zoom);
  ctx.globalAlpha = 1;
  ctx.lineWidth = lineWidth / zoom;
  const chunkMinX = Math.floor(minX / COLLISION_PATH_CHUNK);
  const chunkMaxX = Math.floor(maxX / COLLISION_PATH_CHUNK);
  const chunkMinY = Math.floor(minY / COLLISION_PATH_CHUNK);
  const chunkMaxY = Math.floor(maxY / COLLISION_PATH_CHUNK);
  for (let cy = chunkMinY; cy <= chunkMaxY; cy++) {
    for (let cx = chunkMinX; cx <= chunkMaxX; cx++) {
      const chunk = getCollisionPathChunk(pathCache, collisionLayer, cx, cy, halfTileX, halfTileY);
      for (const batch of chunk.batches) {
        const style = batch.style;
        ctx.fillStyle = style.fill ?? 'rgba(0, 0, 0, 0)';
        ctx.strokeStyle = style.stroke;
        ctx.setLineDash(style.dash.map(d => d / zoom));
        if (style.fill) ctx.fill(batch.path);
        ctx.stroke(batch.path);
      }
    }
  }
  ctx.setLineDash([]);
  ctx.restore();
}

function drawCollisionDiamonds(host: RenderOverlaysHost, collisionLayer: TileLayer, lineWidth: number): void {
  const cells = clampCollisionCells(host, host.getVisibleMapBounds?.(2));
  if (collisionPathsAvailable()) {
    const cache = getOrCreateCollisionCache(host);
    const version = host.getContentVersion?.() ?? -1;
    const pathCache = getCollisionPathCache(cache, host, collisionLayer, version);
    paintCollisionPathChunks({
      ctx: host.ctx,
      pathCache,
      collisionLayer,
      minX: cells.minX,
      minY: cells.minY,
      maxX: cells.maxX,
      maxY: cells.maxY,
      halfTileX: host.tileSizeX / 2,
      halfTileY: host.tileSizeY / 2,
      zoom: host.zoom,
      offsetX: host.mapCanvas.width / 2 + host.panX,
      offsetY: 100 + host.panY,
      lineWidth,
    });
    return;
  }
  paintCollisionDiamonds({
    ctx: host.ctx,
    collisionLayer,
    mapWidth: host.mapWidth,
    minX: cells.minX,
    minY: cells.minY,
    maxX: cells.maxX,
    maxY: cells.maxY,
    halfTileX: (host.tileSizeX / 2) * host.zoom,
    halfTileY: (host.tileSizeY / 2) * host.zoom,
    mapToScreen: host.mapToScreen,
    lineWidth,
  });
}

function bakeCollisionViewCache(
  host: RenderOverlaysHost,
  cache: CollisionViewCache,
  collisionLayer: TileLayer,
  reuseOld: boolean,
): void {
  const zoom = host.zoom;
  const rect = collisionBakeRect(host, zoom);
  const width = rect.pxMaxX - rect.pxMinX;
  const height = rect.pxMaxY - rect.pxMinY;
  const oldCanvas = reuseOld ? cache.canvas : null;
  const oldPxMinX = cache.pxMinX;
  const oldPxMinY = cache.pxMinY;
  const oldPxMaxX = cache.pxMaxX;
  const oldPxMaxY = cache.pxMaxY;
  const oldZoom = cache.zoom;
  const canShift = oldCanvas !== null && Math.abs(oldZoom - zoom) <= 1e-6;

  let canvas: HTMLCanvasElement;
  if (
    !canShift &&
    cache.canvas &&
    cache.ctx &&
    cache.canvas.width === width &&
    cache.canvas.height === height
  ) {
    canvas = cache.canvas;
    cache.ctx.clearRect(0, 0, width, height);
  } else {
    canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const halfTileX = host.tileSizeX / 2;
  const halfTileY = host.tileSizeY / 2;
  const mapToScreen = (mapX: number, mapY: number) => ({
    x: (mapX - mapY) * halfTileX * zoom - rect.pxMinX,
    y: (mapX + mapY) * halfTileY * zoom - rect.pxMinY,
  });

  let skip: ((mapX: number, mapY: number) => boolean) | undefined;
  if (canShift && oldCanvas) {
    // Shift the previous bitmap by an integer pixel offset (cheap copy), then
    // paint only the cells whose diamonds are not fully inside the copied area.
    const shiftX = oldPxMinX - rect.pxMinX;
    const shiftY = oldPxMinY - rect.pxMinY;
    ctx.drawImage(oldCanvas, shiftX, shiftY);
    const pad = COLLISION_VIEW_PAD_PX / zoom;
    const sMinX = Math.max(oldPxMinX / oldZoom, rect.pxMinX / zoom) + pad;
    const sMaxX = Math.min(oldPxMaxX / oldZoom, rect.pxMaxX / zoom) - pad;
    const sMinY = Math.max(oldPxMinY / oldZoom, rect.pxMinY / zoom) + pad;
    const sMaxY = Math.min(oldPxMaxY / oldZoom, rect.pxMaxY / zoom) - pad;
    if (sMaxX > sMinX && sMaxY > sMinY) {
      // A diamond of cell (x, y) has its bounding box at
      // (x - y) * halfTileX ± halfTileX and (x + y) * halfTileY ± halfTileY.
      const loDiff = Math.ceil(sMinX / halfTileX + 1);
      const hiDiff = Math.floor(sMaxX / halfTileX - 1);
      const loSum = Math.ceil(sMinY / halfTileY + 1);
      const hiSum = Math.floor(sMaxY / halfTileY - 1);
      skip = (mapX: number, mapY: number) => {
        const diff = mapX - mapY;
        const sum = mapX + mapY;
        return diff >= loDiff && diff <= hiDiff && sum >= loSum && sum <= hiSum;
      };
    }
  }

  const cells = collisionCellsForRect(host, rect, zoom);
  if (cells) {
    if (skip || !collisionPathsAvailable()) {
      paintCollisionDiamonds({
        ctx,
        collisionLayer,
        mapWidth: host.mapWidth,
        minX: cells.minX,
        minY: cells.minY,
        maxX: cells.maxX,
        maxY: cells.maxY,
        halfTileX: halfTileX * zoom,
        halfTileY: halfTileY * zoom,
        mapToScreen,
        lineWidth: 2,
        skip,
      });
    } else {
      const version = host.getContentVersion?.() ?? -1;
      const pathCache = getCollisionPathCache(cache, host, collisionLayer, version);
      paintCollisionPathChunks({
        ctx,
        pathCache,
        collisionLayer,
        minX: cells.minX,
        minY: cells.minY,
        maxX: cells.maxX,
        maxY: cells.maxY,
        halfTileX,
        halfTileY,
        zoom,
        offsetX: -rect.pxMinX,
        offsetY: -rect.pxMinY,
        lineWidth: 2,
      });
    }
  }

  cache.canvas = canvas;
  cache.ctx = ctx;
  cache.zoom = zoom;
  cache.pxMinX = rect.pxMinX;
  cache.pxMinY = rect.pxMinY;
  cache.pxMaxX = rect.pxMaxX;
  cache.pxMaxY = rect.pxMaxY;
}

function blitCollisionViewCache(host: RenderOverlaysHost, cache: CollisionViewCache): void {
  if (!cache.canvas) return;
  host.ctx.globalAlpha = 1;
  const offsetX = host.mapCanvas.width / 2 + host.panX;
  const offsetY = 100 + host.panY;
  // The bitmap covers cache pixels [pxMinX, pxMaxX] x [pxMinY, pxMaxY], each
  // cache pixel being 1 / cache.zoom world units.
  const scale = host.zoom / cache.zoom;
  const originX = cache.pxMinX * scale + offsetX * host.zoom;
  const originY = cache.pxMinY * scale + offsetY * host.zoom;
  host.ctx.drawImage(
    cache.canvas,
    originX,
    originY,
    cache.canvas.width * scale,
    cache.canvas.height * scale,
  );
}

function collisionCacheCovers(host: RenderOverlaysHost, cache: CollisionViewCache): boolean {
  if (!cache.canvas) return false;
  const vis = collisionViewportPxRect(host, cache.zoom);
  const eps = 0.5;
  return (
    cache.pxMinX <= vis.pxMinX + eps &&
    cache.pxMaxX >= vis.pxMaxX - eps &&
    cache.pxMinY <= vis.pxMinY + eps &&
    cache.pxMaxY >= vis.pxMaxY - eps
  );
}

export function drawCollisionOverlay(host: RenderOverlaysHost): void {
  const collisionLayer = host.tileLayers.find(l => l.type === COLLISION_LAYER_TYPE && l.visible);
  if (!collisionLayer) return;

  // Below this on-screen tile width the collision diamonds turn into noise.
  if (host.tileSizeX * host.zoom < COLLISION_OVERLAY_LOD_MIN_TILE_PX) return;

  const visibleBounds = host.getVisibleMapBounds?.(2);
  if (!visibleBounds) {
    // No viewport query (stubs/tests): draw the visible path directly.
    drawCollisionDiamonds(host, collisionLayer, 2);
    return;
  }

  const cache = getOrCreateCollisionCache(host);
  const version = host.getContentVersion?.() ?? -1;
  const settled = host.isInteractionSettled?.() ?? true;
  const deferEnabled = isCollisionDeferEnabled();
  const zoomChanged = cache.canvas === null || Math.abs(cache.zoom - host.zoom) > 1e-6;

  if (cache.canvas === null || cache.version !== version) {
    // First build or content edit: bake immediately at the current zoom.
    bakeCollisionViewCache(host, cache, collisionLayer, false);
    cache.version = version;
    blitCollisionViewCache(host, cache);
    return;
  }

  if (zoomChanged) {
    if (settled || !deferEnabled) {
      // Interaction settled (or deferral disabled): re-bake once at the final zoom.
      bakeCollisionViewCache(host, cache, collisionLayer, false);
      cache.version = version;
      blitCollisionViewCache(host, cache);
      return;
    }
    if (collisionCacheCovers(host, cache)) {
      // Mid-zoom: blit the stale bake scaled so the zoom stays smooth.
      blitCollisionViewCache(host, cache);
      return;
    }
    // Mid-zoom and the stale bake no longer covers the view: fall back to the
    // direct path for this frame.
    drawCollisionDiamonds(host, collisionLayer, 2);
    return;
  }

  if (!collisionCacheCovers(host, cache)) {
    // Panned past the baked margin: shift the bitmap and paint only the newly
    // exposed cells so every pan frame stays cheap.
    bakeCollisionViewCache(host, cache, collisionLayer, true);
    cache.version = version;
  }
  blitCollisionViewCache(host, cache);
}

export function drawDebugInfo(host: RenderOverlaysHost): void {
  if (!host.debugMode) return;
  
  // Draw diamond boundaries for all tiles using EXACTLY the same logic as drawHover
  host.ctx.strokeStyle = 'rgba(255, 0, 0, 0.5)';
  host.ctx.lineWidth = 1;
  
  const bounds = host.getVisibleMapBounds?.(1);
  const minY = bounds ? Math.max(0, bounds.minY) : 0;
  const maxY = bounds ? Math.min(host.mapHeight - 1, bounds.maxY) : host.mapHeight - 1;
  const minX = bounds ? Math.max(0, bounds.minX) : 0;
  const maxX = bounds ? Math.min(host.mapWidth - 1, bounds.maxX) : host.mapWidth - 1;

  for (let tileY = minY; tileY <= maxY; tileY++) {
    for (let tileX = minX; tileX <= maxX; tileX++) {
      // Use the exact same positioning logic as drawHover
      const screenPos = host.mapToScreen(tileX, tileY);
      const halfTileX = (host.tileSizeX / 2) * host.zoom;
      const halfTileY = (host.tileSizeY / 2) * host.zoom;
      
      // Draw diamond shape using the same exact pattern as hover
      host.ctx.beginPath();
      host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
      host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
      host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
      host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
      host.ctx.closePath();
      host.ctx.stroke();
      
      // ALSO draw where the tile image would actually be positioned
      host.ctx.strokeStyle = 'rgba(0, 255, 0, 0.5)';
      host.ctx.lineWidth = 1;
      
// Calculate where the tile image is actually drawn (matching drawTile logic)
const scaledTileX = host.tileSizeX * host.zoom;
const scaledTileY = host.tileSizeY * host.zoom;
const groundY = screenPos.y + halfTileY;
const destX = screenPos.x - (scaledTileX / 2);
const destY = groundY - scaledTileY;
      
      // Draw rectangle showing where the tile image is actually placed
      host.ctx.strokeRect(destX, destY, scaledTileX, scaledTileY);
      
      // Reset color for coordinates
      host.ctx.strokeStyle = 'rgba(255, 0, 0, 0.5)';
      
      // Draw tile coordinates
      host.ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      host.ctx.font = '10px Arial';
      host.ctx.textAlign = 'center';
      host.ctx.fillText(`${tileX},${tileY}`, screenPos.x, screenPos.y);
    }
  }
}

export function drawGrid(host: RenderOverlaysHost): void {
  drawGridLines(host.ctx, host);
}

export function drawHover(host: RenderOverlaysHost): void {
  const screenPos = host.mapToScreen(host.hoverX, host.hoverY);
  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;
  
  // Check if we're hovering over an object on an interactive layer
  const activeLayer = host.getActiveLayer();
  const interactiveLayers = ['enemy', 'npc', 'object', 'event', 'background'];
  const hasObjectAtPosition = activeLayer && 
                             interactiveLayers.includes(activeLayer.type) && 
                             host.getObjectsAtPosition(host.hoverX, host.hoverY).length > 0;
  
  if (hasObjectAtPosition) {
    // Draw orange glow effect for objects
    host.ctx.save();
    
    // Create orange glow with multiple layers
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
    
    // Draw bright orange border
    host.ctx.shadowColor = 'transparent';
    host.ctx.shadowBlur = 0;
    host.ctx.strokeStyle = '#ff6b00';
    host.ctx.lineWidth = Math.max(1, Math.min(3, 3 / host.zoom));
    
    host.ctx.beginPath();
    host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
    host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
    host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
    host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
    host.ctx.closePath();
    host.ctx.stroke();
    
    host.ctx.restore();
  } else {
    // Hover outline: per drawing target colour (Map layer), blue elsewhere
    const t = activeLayer?.type;
    host.ctx.strokeStyle = t && t in MAP_TARGET_CURSOR ? MAP_TARGET_CURSOR[t as keyof typeof MAP_TARGET_CURSOR] : '#007acc';
    host.ctx.lineWidth = Math.max(1, Math.min(3, 2 / host.zoom)); // Scale line width inversely with zoom, but constrain to 1-3px
    
    host.ctx.beginPath();
    host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
    host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
    host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
    host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
    host.ctx.closePath();
    host.ctx.stroke();
  }
}

export function drawNpcDragHover(host: RenderOverlaysHost): void {
  const screenPos = host.mapToScreen(host.npcDragHoverX, host.npcDragHoverY);
  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;
  
  // Blue hover outline - same as default hover
  host.ctx.strokeStyle = '#007acc';
  host.ctx.lineWidth = Math.max(1, Math.min(3, 2 / host.zoom));
  
  host.ctx.beginPath();
  host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
  host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
  host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
  host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
  host.ctx.closePath();
  host.ctx.stroke();
}

export function drawEventDragHover(host: RenderOverlaysHost): void {
  const screenPos = host.mapToScreen(host.eventDragHoverX, host.eventDragHoverY);
  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  host.ctx.save();

  // Outline the target cell, then show the notification badge that will be placed.
  host.ctx.strokeStyle = 'rgba(249, 115, 22, 0.55)';
  host.ctx.lineWidth = Math.max(1, Math.min(2, 2 / host.zoom));
  host.ctx.beginPath();
  host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY);
  host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y);
  host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY);
  host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y);
  host.ctx.closePath();
  host.ctx.stroke();

  const radius = Math.max(6, Math.min(11, 8 * host.zoom));
  const centerY = screenPos.y - Math.max(2, halfTileY * 0.25);
  drawEventBadge(host.ctx, screenPos.x, centerY, radius, host.zoom);

  host.ctx.restore();
}

export function drawSelection(host: RenderOverlaysHost): void {
  // Draw selection preview for drag-based tools
  if (host.isSelecting && (host.currentSelectionTool === 'rectangular' || host.currentSelectionTool === 'circular')) {
    host.ctx.strokeStyle = '#ff6b00';
    host.ctx.lineWidth = Math.max(1, Math.min(2, 2 / host.zoom));
    host.ctx.setLineDash([5, 5]);

    if (host.currentSelectionTool === 'rectangular') {
      host.drawRectangularSelectionPreview();
    } else if (host.currentSelectionTool === 'circular') {
      host.drawCircularSelectionPreview();
    }

    host.ctx.setLineDash([]); // Reset line dash
  }

  // Draw active selection
  if (host.selection.active && host.selection.tiles.length > 0) {
    // Draw light blue fill for selected tiles
    host.ctx.fillStyle = 'rgba(59, 130, 246, 0.2)';
    host.ctx.strokeStyle = '#007acc';
    host.ctx.lineWidth = Math.max(1, Math.min(2.5, 2.5 / host.zoom));
    
    // Draw outline around each selected tile
    host.selection.tiles.forEach(tile => {
      const screenPos = host.mapToScreen(tile.x, tile.y);
      const halfTileX = (host.tileSizeX / 2) * host.zoom;
      const halfTileY = (host.tileSizeY / 2) * host.zoom;
      
      host.ctx.beginPath();
      host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
      host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
      host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
      host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
      host.ctx.closePath();
      host.ctx.fill();
      host.ctx.stroke();
    });
  }
}

export function drawRectangularSelectionPreview(host: RenderOverlaysHost): void {
  const minX = Math.min(host.selection.startX, host.selection.endX);
  const maxX = Math.max(host.selection.startX, host.selection.endX);
  const minY = Math.min(host.selection.startY, host.selection.endY);
  const maxY = Math.max(host.selection.startY, host.selection.endY);

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (x >= 0 && x < host.mapWidth && y >= 0 && y < host.mapHeight) {
        const screenPos = host.mapToScreen(x, y);
        const halfTileX = (host.tileSizeX / 2) * host.zoom;
        const halfTileY = (host.tileSizeY / 2) * host.zoom;
        
        host.ctx.beginPath();
        host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
        host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
        host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
        host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
        host.ctx.closePath();
        host.ctx.stroke();
      }
    }
  }
}

export function drawCircularSelectionPreview(host: RenderOverlaysHost): void {
  const radius = Math.sqrt(Math.pow(host.selection.endX - host.selection.startX, 2) + Math.pow(host.selection.endY - host.selection.startY, 2));
  const minX = Math.max(0, Math.floor(host.selection.startX - radius));
  const maxX = Math.min(host.mapWidth - 1, Math.ceil(host.selection.startX + radius));
  const minY = Math.max(0, Math.floor(host.selection.startY - radius));
  const maxY = Math.min(host.mapHeight - 1, Math.ceil(host.selection.startY + radius));

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const distance = Math.sqrt(Math.pow(x - host.selection.startX, 2) + Math.pow(y - host.selection.startY, 2));
      if (distance <= radius) {
        const screenPos = host.mapToScreen(x, y);
        const halfTileX = (host.tileSizeX / 2) * host.zoom;
        const halfTileY = (host.tileSizeY / 2) * host.zoom;
        
        host.ctx.beginPath();
        host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
        host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
        host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
        host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
        host.ctx.closePath();
        host.ctx.stroke();
      }
    }
  }
}

export function drawActiveEventPreview(host: RenderOverlaysHost): void {
  if (!host.activeEventPreview) return;
  const { x, y, width, height } = host.activeEventPreview;

  const w = Math.max(1, width);
  const h = Math.max(1, height);

  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  host.ctx.save();
  
  // Draw the full area with lighter transparency
  if (w > 1 || h > 1) {
    const c1 = host.mapToScreen(x, y);
    const c2 = host.mapToScreen(x + w - 1, y);
    const c3 = host.mapToScreen(x + w - 1, y + h - 1);
    const c4 = host.mapToScreen(x, y + h - 1);

    host.ctx.beginPath();
    host.ctx.moveTo(c1.x, c1.y - halfTileY); // Top
    host.ctx.lineTo(c2.x + halfTileX, c2.y); // Right
    host.ctx.lineTo(c3.x, c3.y + halfTileY); // Bottom
    host.ctx.lineTo(c4.x - halfTileX, c4.y); // Left
    host.ctx.closePath();

    host.ctx.fillStyle = 'rgba(255, 165, 0, 0.2)';
    host.ctx.fill();

    host.ctx.strokeStyle = 'rgba(255, 140, 0, 0.4)';
    host.ctx.lineWidth = Math.max(1, 1 * host.zoom);
    host.ctx.stroke();
  }

  // Draw the single cell (x,y) with stronger overlay
  const origin = host.mapToScreen(x, y);
  host.ctx.beginPath();
  host.ctx.moveTo(origin.x, origin.y - halfTileY); // Top
  host.ctx.lineTo(origin.x + halfTileX, origin.y); // Right
  host.ctx.lineTo(origin.x, origin.y + halfTileY); // Bottom
  host.ctx.lineTo(origin.x - halfTileX, origin.y); // Left
  host.ctx.closePath();

  host.ctx.fillStyle = 'rgba(255, 165, 0, 0.6)';
  host.ctx.fill();

  host.ctx.strokeStyle = 'rgba(255, 140, 0, 0.9)';
  host.ctx.lineWidth = Math.max(2, 2 * host.zoom);
  host.ctx.stroke();

  host.ctx.restore();
}

export function drawActiveHotspotPreview(host: RenderOverlaysHost): void {
  if (!host.activeHotspotPreview) return;
  const { x, y, width, height } = host.activeHotspotPreview;

  const w = Math.max(1, width);
  const h = Math.max(1, height);

  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  host.ctx.save();
  
  // Draw the full area with lighter pink transparency
  if (w > 1 || h > 1) {
    const c1 = host.mapToScreen(x, y);
    const c2 = host.mapToScreen(x + w - 1, y);
    const c3 = host.mapToScreen(x + w - 1, y + h - 1);
    const c4 = host.mapToScreen(x, y + h - 1);

    host.ctx.beginPath();
    host.ctx.moveTo(c1.x, c1.y - halfTileY); // Top
    host.ctx.lineTo(c2.x + halfTileX, c2.y); // Right
    host.ctx.lineTo(c3.x, c3.y + halfTileY); // Bottom
    host.ctx.lineTo(c4.x - halfTileX, c4.y); // Left
    host.ctx.closePath();

    host.ctx.fillStyle = 'rgba(236, 72, 153, 0.2)';
    host.ctx.fill();

    host.ctx.strokeStyle = 'rgba(219, 39, 119, 0.4)';
    host.ctx.lineWidth = Math.max(1, 1 * host.zoom);
    host.ctx.stroke();
  }

  // Draw the single cell (x,y) with stronger pink overlay
  const origin = host.mapToScreen(x, y);
  host.ctx.beginPath();
  host.ctx.moveTo(origin.x, origin.y - halfTileY); // Top
  host.ctx.lineTo(origin.x + halfTileX, origin.y); // Right
  host.ctx.lineTo(origin.x, origin.y + halfTileY); // Bottom
  host.ctx.lineTo(origin.x - halfTileX, origin.y); // Left
  host.ctx.closePath();

  host.ctx.fillStyle = 'rgba(236, 72, 153, 0.6)';
  host.ctx.fill();

  host.ctx.strokeStyle = 'rgba(219, 39, 119, 0.9)';
  host.ctx.lineWidth = Math.max(2, 2 * host.zoom);
  host.ctx.stroke();

  host.ctx.restore();
}

export function drawShapePreview(host: RenderOverlaysHost): void {
  if (!host.isDrawingShape || host.shapeDrawing.preview.length === 0) return;

  host.ctx.strokeStyle = '#0099ff';
  host.ctx.lineWidth = Math.max(1, Math.min(2, 2 / host.zoom));
  host.ctx.setLineDash([3, 3]);

  // Draw preview outline around each tile in the shape
  host.shapeDrawing.preview.forEach(point => {
    const screenPos = host.mapToScreen(point.x, point.y);
    const halfTileX = (host.tileSizeX / 2) * host.zoom;
    const halfTileY = (host.tileSizeY / 2) * host.zoom;
    
    host.ctx.beginPath();
    host.ctx.moveTo(screenPos.x, screenPos.y - halfTileY); // Top
    host.ctx.lineTo(screenPos.x + halfTileX, screenPos.y); // Right
    host.ctx.lineTo(screenPos.x, screenPos.y + halfTileY); // Bottom
    host.ctx.lineTo(screenPos.x - halfTileX, screenPos.y); // Left
    host.ctx.closePath();
    host.ctx.stroke();
  });

  host.ctx.setLineDash([]); // Reset line dash
}
