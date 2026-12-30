// Below this on-screen tile width the grid becomes dense noise and the stroke
// cost stops being worth it.
export const GRID_LOD_MIN_TILE_PX = 8;

export interface GridRenderHost {
  isDarkMode: boolean;
  zoom: number;
  tileSizeX: number;
  tileSizeY: number;
  mapWidth: number;
  mapHeight: number;
  mapToScreen(mapX: number, mapY: number): { x: number; y: number };
}

/**
 * Draws the isometric tile grid as straight lattice lines instead of per-cell
 * diamonds. The full grid is exactly (mapWidth+1) + (mapHeight+1) shared edges,
 * so this is O(width+height) instead of O(width*height) and is cheap enough to
 * stroke live every frame.
 *
 * mapToScreen already returns final screen pixels (the zoom is baked into the
 * coordinates, not a ctx transform), so a constant 1px line stays exactly 1px
 * at every zoom. Because the grid is stroked as a live vector — never
 * rasterized into a scaled bitmap — it cannot blur, fatten, flicker or jump
 * the way a baked-then-upscaled stroke does.
 */
export function drawGridLines(ctx: CanvasRenderingContext2D, host: GridRenderHost): void {
  if (host.tileSizeX * host.zoom < GRID_LOD_MIN_TILE_PX) return;

  ctx.strokeStyle = host.isDarkMode ? '#666' : '#999';
  ctx.lineWidth = 1;
  ctx.globalAlpha = 0.8;

  ctx.beginPath();
  // Column lines: the shared edge between column x-1 and x. Each passes through
  // the midpoint of the diamonds' left/right edges, i.e. the tile center offset
  // by -0.5 in map X, traced from the top row to the bottom row.
  for (let x = 0; x <= host.mapWidth; x++) {
    const a = host.mapToScreen(x - 0.5, 0);
    const b = host.mapToScreen(x - 0.5, host.mapHeight);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  // Row lines: the shared edge between row y-1 and y (tile center offset by
  // -0.5 in map Y), traced from the left column to the right column.
  for (let y = 0; y <= host.mapHeight; y++) {
    const a = host.mapToScreen(0, y - 0.5);
    const b = host.mapToScreen(host.mapWidth, y - 0.5);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
  }
  ctx.stroke();

  ctx.globalAlpha = 1;
}
