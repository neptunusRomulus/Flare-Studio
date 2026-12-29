export interface VisibleMapBounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface VisibleMapBoundsInput {
  canvasWidth: number;
  canvasHeight: number;
  tileSizeX: number;
  tileSizeY: number;
  zoom: number;
  panX: number;
  panY: number;
  mapWidth: number;
  mapHeight: number;
  marginCells?: number;
}

/**
 * Converts the canvas viewport into an inclusive map-cell rectangle using the
 * same isometric transform as TileMapEditor.mapToScreen. `marginCells` expands
 * the screen rect in tile units so tall tiles / sprites anchored just outside
 * the viewport still render.
 */
export function computeVisibleMapBounds(input: VisibleMapBoundsInput): VisibleMapBounds {
  const {
    canvasWidth,
    canvasHeight,
    tileSizeX,
    tileSizeY,
    zoom,
    panX,
    panY,
    mapWidth,
    mapHeight,
  } = input;
  const full: VisibleMapBounds = { minX: 0, minY: 0, maxX: mapWidth - 1, maxY: mapHeight - 1 };
  if (mapWidth <= 0 || mapHeight <= 0) return { minX: 0, minY: 0, maxX: -1, maxY: -1 };
  if (
    canvasWidth <= 0 ||
    canvasHeight <= 0 ||
    tileSizeX <= 0 ||
    tileSizeY <= 0 ||
    !Number.isFinite(zoom) ||
    zoom <= 0
  ) {
    return full;
  }

  const halfTileX = tileSizeX / 2;
  const halfTileY = tileSizeY / 2;
  const offsetX = canvasWidth / 2 + panX;
  const offsetY = 100 + panY;
  const marginCells = input.marginCells ?? 0;
  const padX = marginCells * tileSizeX * zoom;
  const padY = marginCells * tileSizeY * zoom;

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  const corners: Array<[number, number]> = [
    [-padX, -padY],
    [canvasWidth + padX, -padY],
    [-padX, canvasHeight + padY],
    [canvasWidth + padX, canvasHeight + padY],
  ];
  for (const [screenX, screenY] of corners) {
    const unzoomedX = screenX / zoom - offsetX;
    const unzoomedY = screenY / zoom - offsetY;
    const mapX = (unzoomedX / halfTileX + unzoomedY / halfTileY) / 2;
    const mapY = (unzoomedY / halfTileY - unzoomedX / halfTileX) / 2;
    if (mapX < minX) minX = mapX;
    if (mapX > maxX) maxX = mapX;
    if (mapY < minY) minY = mapY;
    if (mapY > maxY) maxY = mapY;
  }

  return {
    minX: Math.max(0, Math.floor(minX)),
    minY: Math.max(0, Math.floor(minY)),
    maxX: Math.min(mapWidth - 1, Math.ceil(maxX)),
    maxY: Math.min(mapHeight - 1, Math.ceil(maxY)),
  };
}
