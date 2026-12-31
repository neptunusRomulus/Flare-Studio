import type { TileLayer, Tool, MapObject } from '@/types';
import { COLLISION_LAYER_TYPE } from './constants';
import { drawEventBadge, computeCoarseCacheZoom, computeGroundCacheGeometry, shouldUseGroundCache } from './renderDraw';
import type { RenderDrawHost } from './renderDraw';
import { MAP_TARGET_CURSOR } from '@/components/mapTargets';
import { collisionOverlayStyle } from '@/editor/collisionValues';
import type { CollisionOverlayStyle } from '@/editor/collisionValues';
import { drawGridLines } from './gridRender';
import type { VisibleMapBounds } from './viewportBounds';

// Level-of-detail threshold: below this on-screen tile width the collision
// overlay is skipped (it becomes noise and costs O(area) paths). The grid's
// own threshold lives in gridRender.ts.
const COLLISION_OVERLAY_LOD_MIN_TILE_PX = 4;
// Rebuilding the collision path every frame is only worth caching once more
// than this many cells are on screen; below it the per-cell path is cheaper
// and the upscaled bitmap would soften the lines.
const COLLISION_CACHE_MIN_CELLS = 4000;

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
// Collision overlay cache. Collision diamonds are static content, so at far
// zoom-out (where the visible bounds cover most of the map) we bake them once
// into an offscreen canvas at the coarse-cache zoom and blit a single scaled
// drawImage per frame instead of rebuilding an O(area) path every frame. The
// stroke width is baked at `2 / scale` so it stays ~2px on screen after the
// blit scales it back up.
// ---------------------------------------------------------------------------
interface CollisionOverlayCache {
  canvas: HTMLCanvasElement | null;
  ctx: CanvasRenderingContext2D | null;
  version: number;
  zoom: number;
  hostZoom: number;
  worldMinX: number;
  worldMinY: number;
}

const collisionCacheByHost = new WeakMap<object, CollisionOverlayCache>();

function getOrCreateCollisionCache(host: RenderOverlaysHost): CollisionOverlayCache {
  let cache = collisionCacheByHost.get(host as object);
  if (!cache) {
    cache = { canvas: null, ctx: null, version: -1, zoom: -1, hostZoom: -1, worldMinX: 0, worldMinY: 0 };
    collisionCacheByHost.set(host as object, cache);
  }
  return cache;
}

function makeCollisionCacheHost(
  host: RenderOverlaysHost,
  ctx: CanvasRenderingContext2D,
  zoom: number,
  worldMinX: number,
  worldMinY: number,
): RenderOverlaysHost {
  const cacheHost = Object.create(host) as RenderOverlaysHost;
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
  // Bake the whole map so any pan can reuse the same bitmap.
  cacheHost.getVisibleMapBounds = () => null;
  return cacheHost;
}

function drawCollisionDiamonds(host: RenderOverlaysHost, collisionLayer: TileLayer, lineWidth: number): void {
  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  const bounds = host.getVisibleMapBounds?.(2);
  const minY = bounds ? Math.max(0, bounds.minY) : 0;
  const maxY = bounds ? Math.min(host.mapHeight - 1, bounds.maxY) : host.mapHeight - 1;
  const minX = bounds ? Math.max(0, bounds.minX) : 0;
  const maxX = bounds ? Math.min(host.mapWidth - 1, bounds.maxX) : host.mapWidth - 1;

  // Group diamonds by overlay style so the whole overlay is rasterized with a
  // handful of path batches instead of a beginPath/fill/stroke per cell.
  // Collision values are few (0-8), so the number of batches stays tiny.
  const batches = new Map<string, { style: CollisionOverlayStyle; cells: Array<[number, number]> }>();

  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      const gid = collisionLayer.data[y * host.mapWidth + x];
      if (gid <= 0) continue;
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

  host.ctx.save();
  host.ctx.globalAlpha = 1;
  host.ctx.lineWidth = lineWidth;

  for (const batch of batches.values()) {
    host.ctx.beginPath();
    for (const [x, y] of batch.cells) {
      const p = host.mapToScreen(x, y);
      host.ctx.moveTo(p.x, p.y - halfTileY);
      host.ctx.lineTo(p.x + halfTileX, p.y);
      host.ctx.lineTo(p.x, p.y + halfTileY);
      host.ctx.lineTo(p.x - halfTileX, p.y);
      host.ctx.closePath();
    }

    const style = batch.style;
    host.ctx.fillStyle = style.fill ?? 'rgba(0, 0, 0, 0)';
    host.ctx.strokeStyle = style.stroke;
    host.ctx.setLineDash(style.dash);
    if (style.fill) host.ctx.fill();
    host.ctx.stroke();
  }
  host.ctx.setLineDash([]);
  host.ctx.restore();
}

function renderCollisionCache(host: RenderOverlaysHost, cache: CollisionOverlayCache, collisionLayer: TileLayer): void {
  const coarseZoom = computeCoarseCacheZoom(host as unknown as RenderDrawHost);
  const geo = computeGroundCacheGeometry(host as unknown as RenderDrawHost, coarseZoom);
  cache.version = host.getContentVersion?.() ?? -1;
  cache.zoom = coarseZoom;
  cache.hostZoom = host.zoom;
  cache.worldMinX = geo.worldMinX;
  cache.worldMinY = geo.worldMinY;

  if (cache.canvas && cache.canvas.width === geo.width && cache.canvas.height === geo.height && cache.ctx) {
    cache.ctx.clearRect(0, 0, geo.width, geo.height);
  } else {
    const canvas = document.createElement('canvas');
    canvas.width = geo.width;
    canvas.height = geo.height;
    cache.canvas = canvas;
    cache.ctx = canvas.getContext('2d');
  }
  if (!cache.ctx) return;

  const cacheHost = makeCollisionCacheHost(host, cache.ctx, coarseZoom, geo.worldMinX, geo.worldMinY);
  // Bake the stroke width so it lands at ~2px after the blit scales by
  // host.zoom / coarseZoom.
  drawCollisionDiamonds(cacheHost, collisionLayer, 2 / (host.zoom / coarseZoom));
}

function blitCollisionCache(host: RenderOverlaysHost, cache: CollisionOverlayCache): void {
  if (!cache.canvas) return;
  host.ctx.globalAlpha = 1;
  const offsetX = host.mapCanvas.width / 2 + host.panX;
  const offsetY = 100 + host.panY;
  const originX = (cache.worldMinX + offsetX) * host.zoom;
  const originY = (cache.worldMinY + offsetY) * host.zoom;
  const scale = host.zoom / cache.zoom;
  host.ctx.drawImage(
    cache.canvas,
    originX,
    originY,
    cache.canvas.width * scale,
    cache.canvas.height * scale,
  );
}

export function drawCollisionOverlay(host: RenderOverlaysHost): void {
  const collisionLayer = host.tileLayers.find(l => l.type === COLLISION_LAYER_TYPE && l.visible);
  if (!collisionLayer) return;

  // Below this on-screen tile width the collision diamonds turn into noise.
  if (host.tileSizeX * host.zoom < COLLISION_OVERLAY_LOD_MIN_TILE_PX) return;

  // The cache only pays off once enough cells are visible that rebuilding the
  // path every frame is the bottleneck; with few cells the per-cell path is
  // cheaper and sharper (the cached bitmap is baked at the coarse zoom and
  // upscaled in the blur range).
  const bounds = host.getVisibleMapBounds?.(2);
  const visibleCells = bounds
    ? (bounds.maxX - bounds.minX + 1) * (bounds.maxY - bounds.minY + 1)
    : host.mapWidth * host.mapHeight;
  const useCache = visibleCells > COLLISION_CACHE_MIN_CELLS && shouldUseGroundCache(host as unknown as RenderDrawHost);

  if (useCache) {
    const cache = getOrCreateCollisionCache(host);
    const version = host.getContentVersion?.() ?? -1;
    const zoomChanged = Math.abs(cache.hostZoom - host.zoom) > 1e-6;
    // Content edits and the first build always re-bake. Zoom-triggered re-bakes
    // are deferred while the view interaction is in progress (isCollisionDeferEnabled):
    // a pinch emits a continuous zoom stream, and one full-map bake per frame
    // froze the UI on dense maps. The stale bake is blitted scaled meanwhile —
    // the stroke fatten/blur slightly, exactly like the ground cache — and
    // markInteractionActive schedules a settled redraw (~120 ms idle) that
    // re-bakes once at the final zoom so the ~2px stroke width never drifts.
    const settled = host.isInteractionSettled?.() ?? true;
    if (cache.canvas === null || cache.version !== version || (zoomChanged && (settled || !isCollisionDeferEnabled()))) {
      renderCollisionCache(host, cache, collisionLayer);
    }
    blitCollisionCache(host, cache);
    return;
  }

  drawCollisionDiamonds(host, collisionLayer, 2);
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
