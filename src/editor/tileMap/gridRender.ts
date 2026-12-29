import type { VisibleMapBounds } from './viewportBounds';

// Below this on-screen tile width the grid becomes dense noise and the
// per-cell path cost stops being worth it.
export const GRID_LOD_MIN_TILE_PX = 8;

export interface GridRenderHost {
  isDarkMode: boolean;
  zoom: number;
  tileSizeX: number;
  tileSizeY: number;
  mapWidth: number;
  mapHeight: number;
  mapToScreen(mapX: number, mapY: number): { x: number; y: number };
  getVisibleMapBounds?(marginCells?: number): VisibleMapBounds | null;
}

/**
 * Draws the isometric tile-grid diamonds into `ctx`. Shared by the live
 * render path (renderOverlays) and the far-zoom ground cache (renderDraw) so
 * the grid is painted once into the cache instead of re-stroked every frame.
 */
export function drawGridDiamonds(ctx: CanvasRenderingContext2D, host: GridRenderHost): void {
  if (host.tileSizeX * host.zoom < GRID_LOD_MIN_TILE_PX) return;

  ctx.strokeStyle = host.isDarkMode ? '#666' : '#999';
  ctx.lineWidth = Math.max(1, Math.min(3, 2 / host.zoom));
  ctx.globalAlpha = 0.8;

  const bounds = host.getVisibleMapBounds?.(2);
  const minY = bounds ? Math.max(0, bounds.minY) : 0;
  const maxY = bounds ? Math.min(host.mapHeight - 1, bounds.maxY) : host.mapHeight - 1;
  const minX = bounds ? Math.max(0, bounds.minX) : 0;
  const maxX = bounds ? Math.min(host.mapWidth - 1, bounds.maxX) : host.mapWidth - 1;
  const halfTileX = (host.tileSizeX / 2) * host.zoom;
  const halfTileY = (host.tileSizeY / 2) * host.zoom;

  // One path for the whole visible grid instead of beginPath/stroke per cell.
  ctx.beginPath();
  for (let mapY = minY; mapY <= maxY; mapY++) {
    for (let mapX = minX; mapX <= maxX; mapX++) {
      const screenPos = host.mapToScreen(mapX, mapY);
      ctx.moveTo(screenPos.x, screenPos.y - halfTileY);
      ctx.lineTo(screenPos.x + halfTileX, screenPos.y);
      ctx.lineTo(screenPos.x, screenPos.y + halfTileY);
      ctx.lineTo(screenPos.x - halfTileX, screenPos.y);
      ctx.closePath();
    }
  }
  ctx.stroke();

  ctx.globalAlpha = 1;
}
