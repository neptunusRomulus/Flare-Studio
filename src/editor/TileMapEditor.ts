import {
  TileLayer,
  TilesetInfo,
  MapObject,
  Tool,
  Stamp,
  StampTile,
  AssetRecord,
  ObjectInstance,
  PaintMode
} from '../types';
import { EVENT_INSTANCE_KEY_SET, normalizeEventScriptPath } from '@/editor/eventScripts';
import { npcFileForActor } from './npcInstances';
import { defaultActorName } from './actorNaming';
import { syncPresetIds } from './presetRegistry';
import {
  assignStudioInstanceIds,
  newStudioInstanceId,
  readStudioInstanceMeta,
  studioInstanceEntries,
  writeStudioInstanceMeta,
} from './studioInstanceIds';
import { placedOfType } from './entityPlacementRules';
import { applyExportLocation, updatesWithSyncedLocation } from './actorLocation';
import { enemyCategoryForObject } from '@/editor/enemyReadiness';
import { MAP_TARGET_CURSOR } from '@/components/mapTargets';
import { SharedSlotMap, SHARED_SLOT_LAYERS, slotGroup, mergeSharedSlotLists } from './sharedSlots';
import { classifyWheel, pinchFactor, panForZoomAt } from './wheelNav'
import { canvasToClient, clientToCanvas } from './canvasCoords';
import { findSlotForCellKey, mergeLegacySlotData, clearSlotCells, type SlotLike } from './slotCells';
import { parseTilesetDefTiles, defTilesForImage, tileDrawTopLeft } from './tilesetDef';
import { assignExportOffsets } from './tilesetIds';
import { TileDetector } from './tileDetection';
import { exportMapText, importMapText, isEditorOnlyLayerType, keysFor, slugFileName, tilePixelOffset } from '../adapters/flare/flareAdapter.cjs';
import { clipboardFromTiles, pasteTileGrid, type TileClipboard } from './tileClipboard';
import { stampFromSelection } from './stampTiles';
import {
  addMapLayer,
  canAddLayer,
  bucketFill as fillLayerRegion,
  deleteMapLayer,
  pushHistoryState,
  moveMapLayer,
  redoIndex,
  sortLayersByPriority,
  undoIndex,
} from './mapGrid';
import { mapHeaderForExport, type MapPresentation } from './studioDrafts';
import { isCoreTileLayerType as isCoreTileLayer } from './layerTypes';
import { debugLog, setDebugLogEnabled } from '@/lib/debugLog';
import {
  clearTilePalette,
  createLayerTab,
  createTilePalette,
  getActiveLayerTabId,
  getCurrentLayerActiveGid,
  getDetectedTileInfo,
  getDetectedTilesForLayer,
  getLayerTabs,
  getLayerTilesetImage,
  handleFileUpload,
  hasLayerTileset,
  importBrushImageToLayerTab,
  refreshTilePalette,
  removeLayerTab,
  removeLayerTileset,
  setActiveGid,
  setActiveGidCallback,
  setActiveLayerTab,
  setCurrentLayerActiveGid,
  setLayerTileset,
  setupPaletteEventDelegation,
  updateActiveGid,
  updateCurrentTileset,
  updateTilePaletteSelection,
  type PaletteTabsHost,
} from './tileMap/paletteTabs';
import {
  dispatchBrushEvent,
  handleBrushMerge,
  handleBrushRemove,
  handleBrushSeparate,
  mergeBrushes,
  performMerge,
  removeBrush,
  reorderBrush,
  separateBrush,
  type BrushOpsHost,
} from './tileMap/brushOps';
import {
  finishActorDrag,
  finishEventDrag,
  getDraggableActorAt,
  handleActorDrag,
  handleEventDrag,
  handleKeyDown,
  handleKeyUp,
  handleMouseDown,
  handleMouseLeave,
  handleMouseMove,
  handleMouseUp,
  handleWheel,
  openHeroEditDialog,
  type PointerInputHost,
} from './tileMap/pointerInput';
import {
  handleEyedropper,
  handleSelectionDrag,
  handleSelectionEnd,
  handleSelectionStart,
  handleShapeDrag,
  handleShapeEnd,
  handleShapeStart,
  handleStampClick,
  handleTileClick,
  screenToTile,
  type ToolInputHost,
} from './tileMap/toolInput';
import {
  draw,
  drawActiveEventPreview,
  drawActiveHotspotPreview,
  drawCircularSelectionPreview,
  drawCollisionOverlay,
  drawDebugInfo,
  drawEventDragHover,
  drawGrid,
  drawHover,
  drawNpcDragHover,
  drawRectangularSelectionPreview,
  drawSelection,
  drawShapePreview,
  type RenderOverlaysHost,
} from './tileMap/renderOverlays';
import {
  drawActorIcon,
  drawActorPlaceholder,
  drawActorPlaceholders,
  drawEventPlaceholder,
  drawEvents,
  drawGroundTile,
  drawHeroIcon,
  drawHeroPosition,
  drawMiniMap,
  drawObjectSprite,
  drawStampPreview,
  drawTile,
  drawTiles,
  type RenderDrawHost,
} from './tileMap/renderDraw';
import {
  ActorSpriteLoader,
  createBrowserActorSpriteApi,
  type SpriteLayers,
} from './tileMap/actorSprites';
import { RenderFrameScheduler } from './tileMap/frameScheduler';
import { computeVisibleMapBounds, type VisibleMapBounds } from './tileMap/viewportBounds';

export interface LayerTilesetEntry {
  image: HTMLImageElement | null;
  fileName: string | null;
  columns: number;
  rows: number;
  count: number;
  tileWidth?: number;
  tileHeight?: number;
  spacing?: number;
  margin?: number;
  sourcePath?: string | null;
  /** 'def' = sliced from a Flare tilesetdef (local ids = Flare tile ids); missing/'grid' = uniform grid. */
  tileSource?: 'def' | 'grid';
}

/** One palette slot (a tab in the Background/Object shared slot rail). */
export interface LayerTabState {
  id: number;
  name: string;
  data?: number[];
  tileset?: LayerTilesetEntry;
  detectedTiles?: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>;
  brushes?: Array<{ image: HTMLImageElement; fileName: string; width: number; height: number }>;
}

interface GlobalTilesetInfo extends LayerTilesetEntry {
  id: string;
  layerType: string;
  fileName: string;
  count: number;
  tileWidth: number;
  tileHeight: number;
  spacing: number;
  margin: number;
  sourcePath: string | null;
  offset: number;
  /** Local ids present, for def-sliced tilesets (export keeps Flare ids). */
  defIds?: number[] | null;
}

interface TilesetExportInfo {
  id: string;
  fileName: string;
  sourcePath: string | null;
  tileWidth: number;
  tileHeight: number;
  spacing: number;
  margin: number;
}

interface FlareExportOptions {
  pathOverrides?: Record<string, string>;
  mapName?: string;
}

export type SerializedDetectedTile = [number, {
  sourceX: number;
  sourceY: number;
  width: number;
  height: number;
  originX?: number;
  originY?: number;
}];

export interface SavedTilesetEntry {
  layerType?: string;
  fileName: string;
  name: string;
  columns?: number;
  rows?: number;
  count?: number;
  tileWidth?: number;
  tileHeight?: number;
  spacing?: number;
  margin?: number;
  sourcePath?: string | null;
  detectedTiles?: SerializedDetectedTile[];
  originX?: number;
  originY?: number;
  tileSource?: 'def' | 'grid';
}

export interface EditorProjectData {
  name?: string;
  width?: number;
  height?: number;
  /** Raw Flare map text for projects whose authored maps are still maps/*.txt. */
  flareMapText?: string;
  /** Authored Flare tilesetdef path from the map header. */
  tileset?: string;
  tileSize?: number;
  tileHeight?: number;
  orientation?: 'isometric' | 'orthogonal';
  backgroundColor?: string;
  parallax?: string;
  fogofwar?: string;
  save_fogofwar?: string;
  procgen_type?: string;
  procgen_unique_status?: string;
  procgen_reset_status?: string;
  layers?: TileLayer[];
  objects?: MapObject[];
  heroX?: number;
  heroY?: number;
  tilesets?: SavedTilesetEntry[];
  tilesetImages?: Record<string, string>;
  // Persist per-layer tab layout so each map can restore its own tab/palette state
  // Now includes per-tab painted data arrays to preserve painting data across tabs
  layerTabs?: Record<string, Array<{ id: number; name?: string; data?: number[]; tileset?: SavedTilesetEntry; detectedTiles?: SerializedDetectedTile[] }>>;
  // Persist which tab id was active per layer type
  layerActiveTabId?: Record<string, number>;
  // Persist active layer selection for tab switching
  activeLayerId?: number | null;
  minimap?: string | null;
  minimapMode?: 'orthogonal' | 'isometric';
  version?: string;
  tileContentThreshold?: number;
  objectSeparationSensitivity?: number;
  detectedTileData?: SerializedDetectedTile[];
  isStartingMap?: boolean;
  lastSaved?: string;
  // Serialized sprite objects placed on object/background layers (multi-cell palette paintings)
  placedSpriteObjects?: Record<string, Array<{
    id: number;
    anchorX: number;
    anchorY: number;
    gid: number;
    tilesetKey: string | null;
    width: number;
    height: number;
    sourceX: number;
    sourceY: number;
  }>>;
  // Schema versioning for backward-compatible migrations
  dataSchemaVersion?: string; // e.g., "1.0" (legacy), "1.1" (profiles), future "2.0"
  dataSchemaRevision?: number; // incremental counter within a version for refinements
  // Phase 1: Asset records and object instances (non-breaking additions)
  assetRecords?: Array<AssetRecord>;  // Serialized asset definitions
  objectInstances?: Array<ObjectInstance>; // Serialized placed objects
  paintMode?: PaintMode;  // Current paint mode (ground/object)
}

import { COLLISION_LAYER_TYPE, GAME_SETTINGS_LAYER_TYPE, INTERNAL_TILESET_FILENAMES, POWER_TREE_LAYER_TYPE, STATS_LAYER_TYPE, STRING_SETTINGS_LAYER_TYPE, TITLES_LAYER_TYPE, WORLD_SETTINGS_LAYER_TYPE } from './tileMap/constants';

export type EditorViewState = { zoom: number; panX: number; panY: number };

export type EditorUndoHistoryState = {
  history: Array<{ layers: TileLayer[]; objects: MapObject[]; cellKeys?: Array<[string, Array<string | null>]> }>;
  index: number;
};

export class TileMapEditor {
  public isStartingMap: boolean = false;
  public activeEventPreview: { x: number; y: number; width: number; height: number } | null = null;
  public activeHotspotPreview: { x: number; y: number; width: number; height: number } | null = null;
  private enemyCategories: string[] = [];

  public setActiveEventPreview(preview: { x: number; y: number; width: number; height: number } | null): void {
    const changed = JSON.stringify(this.activeEventPreview) !== JSON.stringify(preview);
    this.activeEventPreview = preview;
    if (changed) this.draw();
  }

  public setActiveHotspotPreview(preview: { x: number; y: number; width: number; height: number } | null): void {
    const changed = JSON.stringify(this.activeHotspotPreview) !== JSON.stringify(preview);
    this.activeHotspotPreview = preview;
    if (changed) this.draw();
  }
  public projectName: string = '';
  // Tileset image and metadata for legacy/global tileset usage
  public tilesetImage: HTMLImageElement | null = null;
  public tilesetFileName: string | null = null;
  public tilesetColumns: number = 0;
  public tilesetRows: number = 0;
  public tileCount: number = 0;

  public getTileCount(): number {
    return this.tileCount;
  }

  // Enemy categories (project-scoped, in-memory)
  public getEnemyCategories(): string[] {
    return [...this.enemyCategories];
  }

  public setEnemyCategories(categories: string[]): void {
    const deduped = Array.from(new Set(categories.map((c) => c.trim()).filter(Boolean)));
    this.enemyCategories = deduped;
  }

  public addEnemyCategory(name: string): string[] {
    const trimmed = name.trim();
    if (!trimmed) return this.getEnemyCategories();
    if (!this.enemyCategories.includes(trimmed)) {
      this.enemyCategories = [...this.enemyCategories, trimmed];
    }
    return this.getEnemyCategories();
  }

  // Tile content detection settings
  public setTileContentThreshold(threshold: number): void {
    this.tileContentThreshold = Math.max(0, Math.min(255, threshold));
  }

  public getTileContentThreshold(): number {
    return this.tileContentThreshold;
  }

  // Force regeneration of tile palette with current settings
  public refreshTilePalette(preserveOrder: boolean = false): void {
    refreshTilePalette(this as unknown as PaletteTabsHost, preserveOrder);
  }

  // Get information about detected tiles for debugging
  public getDetectedTileInfo(): Array<{gid: number, width: number, height: number, sourceX: number, sourceY: number}> {
    return getDetectedTileInfo(this as unknown as PaletteTabsHost);
  }

  // Get detected tiles for a specific layer (for per-layer save/load)
  public getDetectedTilesForLayer(layerType: string): Array<[number, { sourceX: number; sourceY: number; width: number; height: number }]> {
    return getDetectedTilesForLayer(this as unknown as PaletteTabsHost, layerType);
  }

  // Get the active GID for the current layer
  private getCurrentLayerActiveGid(): number {
    return getCurrentLayerActiveGid(this as unknown as PaletteTabsHost);
  }

  // Set the active GID for the current layer
  private setCurrentLayerActiveGid(gid: number): void {
    setCurrentLayerActiveGid(this as unknown as PaletteTabsHost, gid);
  }

  // Brush management methods
  public mergeBrushes(brushIds: number[]): void {
    mergeBrushes(this as unknown as BrushOpsHost, brushIds);
  }

  public separateBrush(brushId: number): void {
    separateBrush(this as unknown as BrushOpsHost, brushId);
  }

  public removeBrush(brushId: number): void {
    removeBrush(this as unknown as BrushOpsHost, brushId);
  }

  public reorderBrush(fromIndex: number, toIndex: number): void {
    reorderBrush(this as unknown as BrushOpsHost, fromIndex, toIndex);
  }

  private ctx!: CanvasRenderingContext2D;
  private tileDetector!: TileDetector;
  private mapCanvas: HTMLCanvasElement;
  private showMinimap: boolean = true;
  private minimapMode: 'orthogonal' | 'isometric' = 'isometric';
  private isDarkMode: boolean = false;
  private debugMode: boolean = false;

  // Canvas management for cleanup
  private drawScheduler = new RenderFrameScheduler();
  private resizeObserver: ResizeObserver | null = null;
  private boundResizeHandler: (() => void) | null = null;
  
  // Canvas event handlers for cleanup
  private boundMouseDown: ((event: MouseEvent) => void) | null = null;
  private boundMouseMove: ((event: MouseEvent) => void) | null = null;
  private boundMouseUp: ((event: MouseEvent) => void) | null = null;
  private boundMouseLeave: ((event: MouseEvent) => void) | null = null;
  private boundWheel: ((event: WheelEvent) => void) | null = null;
  private boundContextMenu: ((event: Event) => void) | null = null;
  private boundKeyDown: ((event: KeyboardEvent) => void) | null = null;
  private boundKeyUp: ((event: KeyboardEvent) => void) | null = null;

  // State variables
  private mapWidth: number = 20;
  private mapHeight: number = 15;
  private mapName: string = 'Untitled Map';
  private currentProjectPath: string | null = null;
  private actorSpriteLoader: ActorSpriteLoader<HTMLImageElement> | null = null;
  private tileSizeX: number = 192;
  private tileSizeY: number = 96;
  private orientation: 'isometric' | 'orthogonal' = 'isometric';
  private mapHeaderTileWidth: number | string | undefined;
  private mapHeaderTileHeight: number | string | undefined;
  private mapHeaderOrientation: string | undefined;
  private mapParallax = '';
  private mapBackgroundColor = '';
  private mapFog = '';
  private mapSaveFog = '';
  private mapProcgenType = '';
  private mapProcgenUnique = '';
  private mapProcgenReset = '';
  
  // Tile detection settings
  private tileContentThreshold: number = 10; // Minimum alpha value to consider as content
  private objectSeparationSensitivity: number = 0.5; // 0 = merge everything, 1 = separate aggressively
  
  // Variable-sized tile information
  private detectedTileData: Map<number, {
    sourceX: number;
    sourceY: number;
    width: number;
    height: number;
    originX?: number;
    originY?: number;
  }> = new Map();

  // Layer-specific tileset management
  private layerTilesets: Map<string, LayerTilesetEntry> = new Map();
  
  // Project-level tileset storage - preserves imported tilesets across all maps in the project
  private projectTilesets: Map<string, LayerTilesetEntry> = new Map();
  
  // PERSISTENT tileset image cache - survives tab switches
  // Key format: "projectPath|mapName|layerType_tabId" -> { image: HTMLImageElement, dataUrl: string }
  private static tilesetImageCache: Map<string, { image: HTMLImageElement; dataUrl: string }> = new Map();
  private static readonly TILESET_IMAGE_CACHE_LIMIT = 80;

  // Decoded tileset images shared across maps/tabs (data URL -> decoded <img>).
  // Avoids re-running image decode for the same tileset when switching maps.
  private static decodedTilesetImages: Map<string, { image: HTMLImageElement; bytes: number; lastUsed: number }> = new Map();
  private static decodedTilesetBytes = 0;
  private static readonly DECODED_TILESET_MAX_BYTES = 64 * 1024 * 1024;
  private static readonly DECODED_TILESET_MAX_ENTRIES = 64;
  
  private collisionTilesetLoading: boolean = false;
  private collisionTooltipEl: HTMLDivElement | null = null;
  private collisionTooltipHideTimeout: number | null = null;
  
  // Layer tab system: each layer type may have multiple tabs, each with its own tileset, detected tiles/brushes, AND painted data
  private nextLayerTabId: number = 1;
  private layerTabs: Map<string, LayerTabState[]> = new SharedSlotMap();

  // Active tab id per slot group (Background + Object share one)
  private layerActiveTabId: Map<string, number> = new SharedSlotMap();
  
  // Per-layer detected tile data
  private layerTileData: Map<string, Map<number, {
    sourceX: number;
    sourceY: number;
    width: number;
    height: number;
    originX?: number;
    originY?: number;
  }>> = new Map();

  // Per-layer, per-cell tileset key (stores the tileset fileName used for each cell)
  // Key: layerType -> Array of length mapWidth*mapHeight with fileName or null
  private layerCellTilesetKey: Map<string, Array<string | null>> = new Map();

  // Per-layer active tile selection
  private layerActiveGid: Map<string, number> = new Map();
  
  // Legacy tileset management (for backward compatibility)
  private tilesets: TilesetInfo[] = [];
  private tilesetTileWidth?: number;
  private tilesetTileHeight?: number;
  private tilesetSpacing?: number;
  private tilesetMargin?: number;
  private tilesetSourcePath: string | null = null;

  // Layer management
  private tileLayers: TileLayer[] = [];
  private activeLayerId: number | null = null;
  private nextLayerId: number = 1;

  // Collision and object management
  private collisionData: number[] = [];
  private objects: MapObject[] = [];
  private selectedObject: MapObject | null = null;
  private nextObjectId: number = 1;
  private selectedObjectId: number | null = null;
  private hiddenObjectIds = new Set<number>();
  private isDraggingActor: boolean = false;
  private draggingActorId: number | null = null;
  private actorDragOrigin: { x: number; y: number } | null = null;
  private isDraggingEvent: boolean = false;
  private draggingEventObjectId: number | null = null;
  private eventDragOrigin: { x: number; y: number } | null = null;
    private hoveredEventIndex: number = 0;
  // These are rendered as single sprites, not per-cell tiles
  // Key: layerType, Value: array of placed objects
  private placedSpriteObjects: Map<string, Array<{
    id: number;
    anchorX: number;  // Grid cell X (anchor/footprint position)
    anchorY: number;  // Grid cell Y
    gid: number;      // The primary tile gid (for looking up sprite data)
    tilesetKey: string | null;  // Which tileset this sprite came from
    width: number;    // Sprite width in pixels
    height: number;   // Sprite height in pixels
    sourceX: number;  // Source X in tileset
    sourceY: number;  // Source Y in tileset
  }>> = new Map();
  private nextSpriteObjectId: number = 1;

  // Phase 1: Asset Record and Object Instance storage containers (non-breaking additions)
  // These run in parallel with legacy placedSpriteObjects during migration
  private assetRecords: Map<string, AssetRecord> = new Map();      // id -> AssetRecord
  private objectInstances: Map<string, ObjectInstance> = new Map(); // id -> ObjectInstance
  // Phase 8: Spatial index for fast instance lookups by occupied grid cell
  private objectInstanceCellIndex: Map<string, Set<string>> = new Map(); // "x,y" -> instance ids
  private objectInstanceIndexCells: Map<string, string[]> = new Map();   // instance id -> occupied cell keys
  private nextAssetRecordId: number = 1;
  private nextObjectInstanceId: number = 1;
  private paintMode: 'ground' | 'object' = 'ground';               // Current paint mode

  // Hero position management
  private heroX: number = 0;
  private heroY: number = 0;
  /** Written to the map header only when the user set a track. The engine default is not hardcoded. */
  private mapMusic: string = '';
  /**
   * Tile ids loaded from a Flare map file. Unpainted cells are written back as
   * those ids so a second export does not add the tileset offset again.
   * Not verified in-game.
   */
  private importedTileSnapshots: Map<string, number[]> = new Map();
  /** `[tilesets]` entries of the last raw map file, loaded asynchronously after the project path is known. */
  private pendingImportedTilesets: Array<{ file: string; tileWidth?: number; tileHeight?: number; spacing?: number; margin?: number }> = [];
  /** `tileset=` header of the last raw map file (resolved async against project + dependency mods). */
  private pendingImportedMapTileset: string | null = null;
  /** Invalidates async tileset restores when another map starts loading. */
  private mapLoadToken: number = 0;
  /** Bumped whenever map content/layers/objects/tabs change; cheap minimap cache signature. */
  private contentVersion: number = 0;
  private isDraggingHero: boolean = false;
  private clickStartX: number = 0;
  private clickStartY: number = 0;
  private hasMovedSinceClick: boolean = false;

  // Tool and interaction state
  private tool: Tool = 'tiles';
  private currentTool: 'brush' | 'eraser' | 'bucket' = 'brush';
  private currentSelectionTool: 'rectangular' | 'multi-cell' | 'magic-wand' | 'same-tile' | 'circular' = 'rectangular';
  private currentShapeTool: 'rectangle' | 'circle' | 'line' = 'rectangle';
  private currentStampMode: 'select' | 'create' | 'place' = 'select';
  private activeGid: number = 0;
  // Multi-selection of palette brushes when user holds Ctrl/Cmd and clicks
  private multiSelectedBrushes: Set<number> = new Set();
  private isMouseDown: boolean = false;

  // Selection state
  private selection: {
    active: boolean;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    tiles: Array<{x: number, y: number, gid: number}>;
  } = {
    active: false,
    startX: -1,
    startY: -1,
    endX: -1,
    endY: -1,
    tiles: []
  };
  private isSelecting: boolean = false;
  private tileClipboard: TileClipboard | null = null;

  // Shape drawing state
  private shapeDrawing: {
    active: boolean;
    startX: number;
    startY: number;
    endX: number;
    endY: number;
    preview: Array<{x: number, y: number}>;
  } = {
    active: false,
    startX: -1,
    startY: -1,
    endX: -1,
    endY: -1,
    preview: []
  };
  private isDrawingShape: boolean = false;

  // Hover state
  private hoverX: number = -1;
  private hoverY: number = -1;

  // NPC drag hover state (for external drag-drop from NPC list)
  private npcDragHoverX: number = -1;
  private npcDragHoverY: number = -1;

  // Event drag hover state (for external drag-drop from Event list)
  private eventDragHoverX: number = -1;
  private eventDragHoverY: number = -1;

  // Zoom and pan state
  private zoom: number = 1;
  private panX: number = 0;
  private panY: number = 0;
  private isPanning: boolean = false;
  private lastPanX: number = 0;
  private lastPanY: number = 0;
  private spacePressed: boolean = false;
  private isMiddlePanning: boolean = false;

  // Interaction settle tracking for the ground-layer cache: while zooming or
  // panning the cache keeps scaling the previous bitmap (soft); once the
  // interaction is idle for SETTLE_DELAY_MS we rebuild it crisp.
  private interactionSettled: boolean = true;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;

  // History system for undo/redo
  private history: Array<{ layers: TileLayer[], objects: MapObject[], cellKeys?: Array<[string, Array<string | null>]> }> = [];
  private historyIndex: number = -1;
  private maxHistorySize: number = 50;
  private isApplyingHistory: boolean = false;

  // Auto-save system
  private hasUnsavedChanges: boolean = false;
  private autoSaveTimeout: number | null = null;
  private lastSaveTimestamp: number = 0;
  private autoSaveCallback: (() => void) | null = null;
  private saveStatusCallback: ((status: 'saving' | 'saved' | 'error' | 'unsaved' | 'backed-up') => void) | null = null;
  private backedUpAt: number | null = null;
  private crashBackupPaused = false;
  private crashBackupEnricher: ((snapshot: Record<string, unknown>) => Record<string, unknown> | Promise<Record<string, unknown>>) | null = null;
  private shouldClearCrashBackup: (() => boolean) | null = null;
  private onMapFullySaved: ((mapName: string) => void) | null = null;
  // Callback to notify React app about active GID changes
  private activeGidCallback: ((gid: number) => void) | null = null;
  // Callback to notify about undo stack changes (for persistence)
  private undoStateChangeCallback: (() => void) | null = null;
  private readonly AUTO_SAVE_DELAY = 8000; // 8 seconds for tile changes
  private readonly IMMEDIATE_SAVE_DELAY = 2000; // 2 seconds for critical changes
  private autoSaveEnabled: boolean = true;

  // Save locking to prevent edits during save
  private isSaveLocked: boolean = false;
  private saveLockCallback: ((locked: boolean) => void) | null = null;

  // Tab-switching flag: true while the grid is cleared and the next map is loading.
  // Auto-save checks this and skips to prevent overwriting a previous map with an empty grid.
  private isTabSwitching: boolean = false;
  
  // Manual save callback (called when user presses Ctrl+S)
  private manualSaveCallback: (() => Promise<void>) | null = null;

  private ensureCollisionTileset(): void {
    if (this.layerTilesets.has(COLLISION_LAYER_TYPE) || this.collisionTilesetLoading) {
      return;
    }
    // Load collision tileset if not already loaded
    this.loadDefaultCollisionTileset();
  }


  private clearCollisionBrushTooltipHideTimeout(): void {
    if (this.collisionTooltipHideTimeout !== null) {
      window.clearTimeout(this.collisionTooltipHideTimeout);
      this.collisionTooltipHideTimeout = null;
    }
  }

  private getCollisionTooltipElement(): HTMLDivElement | null {
    if (typeof document === 'undefined') {
      return null;
    }

    if (!this.collisionTooltipEl) {
      const el = document.createElement('div');
      el.dataset.collisionTooltip = 'true';
      el.setAttribute('role', 'tooltip');
      el.setAttribute('aria-hidden', 'true');
      el.style.position = 'fixed';
      el.style.pointerEvents = 'none';
      el.style.zIndex = '9999';
      el.style.maxWidth = '260px';
      el.style.padding = '6px 10px';
      el.style.fontSize = '12px';
      el.style.lineHeight = '1.2';
      el.style.fontWeight = '500';
      el.style.color = '#f5f5f5';
      el.style.background = 'rgba(15, 15, 16, 0.92)';
      el.style.border = '1px solid rgba(255, 255, 255, 0.08)';
      el.style.borderRadius = '8px';
      el.style.boxShadow = '0 12px 32px rgba(0, 0, 0, 0.35)';
      el.style.backdropFilter = 'blur(4px)';
      el.style.opacity = '0';
      el.style.transform = 'translateY(0)';
      el.style.transition = 'opacity 120ms ease, transform 120ms ease';
      el.style.whiteSpace = 'nowrap';
      el.style.display = 'none';
      document.body.appendChild(el);
      this.collisionTooltipEl = el;
    }

    return this.collisionTooltipEl;
  }

  private positionCollisionBrushTooltip(tooltipEl: HTMLDivElement, wrapper: HTMLElement, event?: MouseEvent): boolean {
    const margin = 12;
    const rect = wrapper.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const cursorX = event ? event.clientX : rect.left + rect.width / 2;
    let top = (event ? event.clientY : rect.top) - tooltipEl.offsetHeight - margin;
    let below = false;

    if (top < margin) {
      below = true;
      top = (event ? event.clientY : rect.bottom) + margin;
    }

    let left = cursorX - tooltipEl.offsetWidth / 2;
    if (left < margin) {
      left = margin;
    } else if (left + tooltipEl.offsetWidth > vw - margin) {
      left = vw - margin - tooltipEl.offsetWidth;
    }

    if (top + tooltipEl.offsetHeight > vh - margin) {
      top = Math.max(margin, vh - margin - tooltipEl.offsetHeight);
    }

    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;

    return below;
  }

  private showCollisionBrushTooltip(wrapper: HTMLElement, text: string, event: MouseEvent): void {
    const tooltipEl = this.getCollisionTooltipElement();
    if (!tooltipEl) {
      return;
    }

    this.clearCollisionBrushTooltipHideTimeout();
    tooltipEl.textContent = text;
    tooltipEl.setAttribute('aria-hidden', 'false');
    tooltipEl.style.display = 'block';
    tooltipEl.style.opacity = '0';

    const below = this.positionCollisionBrushTooltip(tooltipEl, wrapper, event);
    tooltipEl.style.transform = `translateY(${below ? '6px' : '-6px'})`;

    requestAnimationFrame(() => {
      tooltipEl.style.opacity = '1';
      tooltipEl.style.transform = 'translateY(0)';
    });
  }

  private updateCollisionBrushTooltipPosition(wrapper: HTMLElement, event: MouseEvent): void {
    const tooltipEl = this.collisionTooltipEl;
    if (!tooltipEl || tooltipEl.style.display === 'none') {
      return;
    }

    this.clearCollisionBrushTooltipHideTimeout();
    this.positionCollisionBrushTooltip(tooltipEl, wrapper, event);
    tooltipEl.style.transform = 'translateY(0)';
  }

  private getLayerTilesetOrFallback(layerType: string): LayerTilesetEntry | null {
    // Collision layer NEVER uses tabs - always use built-in tileset
    if (layerType === COLLISION_LAYER_TYPE) {
      const existing = this.layerTilesets.get(layerType);
      if (existing && existing.image) {
        return existing;
      }
      return null;
    }
    
    // PREFER the active tab's tileset for this layer (per-map scoping)
    const activeTabId = this.layerActiveTabId.get(layerType);
    if (activeTabId) {
      const tabs = this.layerTabs.get(layerType) || [];
      const activeTab = tabs.find(t => t.id === activeTabId);
      if (activeTab && activeTab.tileset && activeTab.tileset.image) {
        return activeTab.tileset;
      }
    }

    // Fallback to shared layerTilesets (used during restore/load operations)
    const existing = this.layerTilesets.get(layerType);
    if (existing && existing.image) {
      return existing;
    }

    // Legacy global tileset fallback (for backward compatibility)
    if (layerType === 'background' && this.tilesetImage && this.tilesetFileName) {
      const columns = this.tilesetColumns || Math.max(1, Math.floor(this.tilesetImage.width / this.tileSizeX));
      const rows = this.tilesetRows || Math.max(1, Math.floor(this.tilesetImage.height / this.tileSizeY));
      const count = this.tileCount || Math.max(1, columns * rows);
      const tileWidth = this.tilesetTileWidth ?? Math.round(this.tilesetImage.width / Math.max(columns, 1));
      const tileHeight = this.tilesetTileHeight ?? Math.round(this.tilesetImage.height / Math.max(rows, 1));

      return {
        image: this.tilesetImage,
        fileName: this.tilesetFileName,
        columns,
        rows,
        count,
        tileWidth,
        tileHeight,
        spacing: this.tilesetSpacing ?? 0,
        margin: this.tilesetMargin ?? 0,
        sourcePath: this.tilesetSourcePath ?? null
      };
    }

    return existing ?? null;
  }

  /**
   * Generate a cache key for tileset images.
   * Format: "projectPath|mapName|layerType_tabId"
   */
  private getTilesetCacheKey(layerType: string, tabId: number): string {
    const projectPath = this.currentProjectPath || 'local';
    const mapName = this.mapName || 'untitled';
    return `${projectPath}|${mapName}|${layerType}_tab${tabId}`;
  }

  /**
   * Store a tileset image in the persistent cache.
   */
  private cacheTilesetImage(layerType: string, tabId: number, image: HTMLImageElement, dataUrl: string): void {
    const key = this.getTilesetCacheKey(layerType, tabId);
    if (!TileMapEditor.tilesetImageCache.has(key) && TileMapEditor.tilesetImageCache.size >= TileMapEditor.TILESET_IMAGE_CACHE_LIMIT) {
      const oldest = TileMapEditor.tilesetImageCache.keys().next().value;
      if (oldest !== undefined) TileMapEditor.tilesetImageCache.delete(oldest);
    }
    TileMapEditor.tilesetImageCache.set(key, { image, dataUrl });
  }

  private static dataUrlCacheKey(dataUrl: string): string {
    // FNV-1a over the full string; length included to make accidental collisions negligible.
    let hash = 0x811c9dc5;
    for (let i = 0; i < dataUrl.length; i++) {
      hash ^= dataUrl.charCodeAt(i);
      hash = Math.imul(hash, 0x01000193);
    }
    return `${dataUrl.length}:${hash >>> 0}`;
  }

  /** Return a previously decoded tileset image for this data URL, if still cached. */
  public static getCachedDecodedTilesetImage(dataUrl: string | null | undefined): HTMLImageElement | null {
    if (!dataUrl) return null;
    const key = TileMapEditor.dataUrlCacheKey(dataUrl);
    const entry = TileMapEditor.decodedTilesetImages.get(key);
    if (!entry) return null;
    entry.lastUsed = Date.now();
    return entry.image;
  }

  private static rememberDecodedTilesetImage(dataUrl: string, image: HTMLImageElement): void {
    if (!dataUrl) return;
    const key = TileMapEditor.dataUrlCacheKey(dataUrl);
    if (TileMapEditor.decodedTilesetImages.has(key)) return;
    const width = image.naturalWidth || image.width || 0;
    const height = image.naturalHeight || image.height || 0;
    const bytes = Math.max(1, width * height * 4);
    if (bytes > TileMapEditor.DECODED_TILESET_MAX_BYTES) return;
    while (
      TileMapEditor.decodedTilesetImages.size >= TileMapEditor.DECODED_TILESET_MAX_ENTRIES ||
      TileMapEditor.decodedTilesetBytes + bytes > TileMapEditor.DECODED_TILESET_MAX_BYTES
    ) {
      let oldestKey: string | null = null;
      let oldestTime = Infinity;
      for (const [k, v] of TileMapEditor.decodedTilesetImages) {
        if (v.lastUsed < oldestTime) {
          oldestTime = v.lastUsed;
          oldestKey = k;
        }
      }
      if (!oldestKey) break;
      const evicted = TileMapEditor.decodedTilesetImages.get(oldestKey);
      if (evicted) TileMapEditor.decodedTilesetBytes -= evicted.bytes;
      TileMapEditor.decodedTilesetImages.delete(oldestKey);
    }
    TileMapEditor.decodedTilesetImages.set(key, { image, bytes, lastUsed: Date.now() });
    TileMapEditor.decodedTilesetBytes += bytes;
  }

  /** Decode a data URL image, reusing a cached decoded image when possible. */
  public static loadImageFromDataUrl(dataUrl: string): Promise<HTMLImageElement> {
    const cached = TileMapEditor.getCachedDecodedTilesetImage(dataUrl);
    if (cached) return Promise.resolve(cached);
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        TileMapEditor.rememberDecodedTilesetImage(dataUrl, img);
        resolve(img);
      };
      img.onerror = () => reject(new Error('Failed to load image from data URL'));
      img.src = dataUrl;
    });
  }

  /**
   * Retrieve a tileset image from the persistent cache.
   */
  private getCachedTilesetImage(layerType: string, tabId: number): { image: HTMLImageElement; dataUrl: string } | null {
    const key = this.getTilesetCacheKey(layerType, tabId);
    const cached = TileMapEditor.tilesetImageCache.get(key);
    if (cached) {
      return cached;
    }
    return null;
  }

  /**
   * Check if a tileset image exists in cache.
   */
  private hasCachedTilesetImage(layerType: string, tabId: number): boolean {
    const key = this.getTilesetCacheKey(layerType, tabId);
    return TileMapEditor.tilesetImageCache.has(key);
  }

  private hideCollisionBrushTooltip(immediate: boolean = false): void {
    const tooltipEl = this.collisionTooltipEl;
    if (!tooltipEl) {
      return;
    }

    this.clearCollisionBrushTooltipHideTimeout();

    tooltipEl.setAttribute('aria-hidden', 'true');
    tooltipEl.style.opacity = '0';

    if (immediate) {
      tooltipEl.style.display = 'none';
      return;
    }

    this.collisionTooltipHideTimeout = window.setTimeout(() => {
      if (this.collisionTooltipEl === tooltipEl) {
        tooltipEl.style.display = 'none';
      }
      this.collisionTooltipHideTimeout = null;
    }, 150);
  }

  private snapshotLayerGids(): Map<string, { unique: number[]; nonZeroCount: number }> {
    const snapshot = new Map<string, { unique: number[]; nonZeroCount: number }>();
    for (const layer of this.tileLayers) {
      const uniqueSet = new Set<number>();
      let nonZeroCount = 0;
      for (const gid of layer.data) {
        if (gid > 0) {
          nonZeroCount++;
          uniqueSet.add(gid);
        }
      }
      snapshot.set(layer.type, { unique: Array.from(uniqueSet).sort((a, b) => a - b), nonZeroCount });
    }
    return snapshot;
  }

  private logLayerGidChanges(
    before: Map<string, { unique: number[]; nonZeroCount: number }>,
    after: Map<string, { unique: number[]; nonZeroCount: number }>,
    sourceLayerType: string
  ): void {
    for (const [layerType, afterInfo] of after.entries()) {
      if (layerType === sourceLayerType) {
        continue;
      }
      const beforeInfo = before.get(layerType);
      if (!beforeInfo) {
        continue;
      }
      const uniqueChanged =
        beforeInfo.unique.length !== afterInfo.unique.length ||
        beforeInfo.unique.some((value, index) => value !== afterInfo.unique[index]);
      const countChanged = beforeInfo.nonZeroCount !== afterInfo.nonZeroCount;

      if (uniqueChanged || countChanged) {
        void uniqueChanged;
      }
    }
  }



  constructor(mapCanvas: HTMLCanvasElement) {
    this.mapCanvas = mapCanvas;
    this.tileDetector = new TileDetector({
      tileSizeX: this.tileSizeX,
      tileSizeY: this.tileSizeY,
      contentThreshold: this.tileContentThreshold,
      objectSeparationSensitivity: this.objectSeparationSensitivity
    });
    this.initializeCanvas();
    this.initializeState();
    this.bindEvents();
    this.createDefaultLayers();
    
    // Save initial state for undo/redo
    this.saveState();
    
    this.draw();
  }

  // Internal helper to update activeGid and notify callback
  private updateActiveGid(gid: number): void {
    updateActiveGid(this as unknown as PaletteTabsHost, gid);
  }

  // Allow external code (React) to observe active GID changes
  public setActiveGidCallback(cb: ((gid: number) => void) | null): void {
    setActiveGidCallback(this as unknown as PaletteTabsHost, cb);
  }

  // Public method to set the active GID for the current layer
  public setActiveGid(gid: number): void {
    setActiveGid(this as unknown as PaletteTabsHost, gid);
  }

  private initializeCanvas(): void {
    const ctx = this.mapCanvas.getContext('2d');
    
    if (!ctx) {
      throw new Error('Unable to get canvas context');
    }

    this.ctx = ctx;

    // Set up canvas properties
    this.ctx.imageSmoothingEnabled = false;
    
    // Clean up previous observers if they exist
    this.cleanupCanvasObservers();
    
    // Set canvas dimensions to fill the available container
    this.resizeCanvas();
    
    // Create bound resize handler to allow proper cleanup
    this.boundResizeHandler = () => this.resizeCanvas();
    
    // Listen for window resize to adjust canvas size
    window.addEventListener('resize', this.boundResizeHandler);
    
    // Use ResizeObserver for more accurate container size tracking
    if (window.ResizeObserver) {
      // Coalesce to one resize per animation frame (dock slide animations resize the container every frame)
      let rafId = 0;
      this.resizeObserver = new ResizeObserver(() => {
        if (rafId) return;
        rafId = requestAnimationFrame(() => { rafId = 0; this.resizeCanvas(); });
      });
      if (this.mapCanvas.parentElement) {
        this.resizeObserver.observe(this.mapCanvas.parentElement);
      }
    }
  }

  private cleanupCanvasObservers(): void {
    // Clean up previous resize observer
    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
    
    // Clean up previous window resize listener
    if (this.boundResizeHandler) {
      window.removeEventListener('resize', this.boundResizeHandler);
      this.boundResizeHandler = null;
    }
  }

  private cleanupCanvasEvents(): void {
    // Clean up canvas-specific event listeners
    if (this.boundMouseDown) {
      this.mapCanvas.removeEventListener('mousedown', this.boundMouseDown);
      this.boundMouseDown = null;
    }
    
    if (this.boundMouseMove) {
      this.mapCanvas.removeEventListener('mousemove', this.boundMouseMove);
      this.boundMouseMove = null;
    }
    
    if (this.boundMouseUp) {
      this.mapCanvas.removeEventListener('mouseup', this.boundMouseUp);
      this.boundMouseUp = null;
    }
    
    if (this.boundMouseLeave) {
      this.mapCanvas.removeEventListener('mouseleave', this.boundMouseLeave);
      this.boundMouseLeave = null;
    }
    
    if (this.boundWheel) {
      this.mapCanvas.removeEventListener('wheel', this.boundWheel);
      this.boundWheel = null;
    }
    
    if (this.boundContextMenu) {
      this.mapCanvas.removeEventListener('contextmenu', this.boundContextMenu);
      this.boundContextMenu = null;
    }

    if (this.boundKeyDown) {
      window.removeEventListener('keydown', this.boundKeyDown, true);
      this.boundKeyDown = null;
    }

    if (this.boundKeyUp) {
      window.removeEventListener('keyup', this.boundKeyUp, true);
      this.boundKeyUp = null;
    }
  }

  private eventToCanvas(event: { clientX: number; clientY: number }): { x: number; y: number } {
    return clientToCanvas(event.clientX, event.clientY, this.mapCanvas);
  }

  private resizeCanvas(): void {
    const container = this.mapCanvas.parentElement;
    const cssW = Math.max(400, Math.floor(container ? container.clientWidth : 400));
    const cssH = Math.max(300, Math.floor(container ? container.clientHeight : 300));
    const dpr = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
    const width = Math.max(1, Math.round(cssW * dpr));
    const height = Math.max(1, Math.round(cssH * dpr));
    this.mapCanvas.style.width = `${cssW}px`;
    this.mapCanvas.style.height = `${cssH}px`;
    if (this.mapCanvas.width !== width || this.mapCanvas.height !== height) {
      this.mapCanvas.width = width;
      this.mapCanvas.height = height;
      this.draw();
    }
  }

  private initializeState(): void {
    // Initialize collision data
    this.collisionData = new Array(this.mapWidth * this.mapHeight).fill(0);
  }

  private bindEvents(): void {
    // Clean up any existing canvas event listeners first
    this.cleanupCanvasEvents();
    
    // Create bound handlers
    this.boundMouseDown = this.handleMouseDown.bind(this);
    this.boundMouseMove = this.handleMouseMove.bind(this);
    this.boundMouseUp = this.handleMouseUp.bind(this);
    this.boundMouseLeave = this.handleMouseLeave.bind(this);
    this.boundWheel = this.handleWheel.bind(this);
    this.boundContextMenu = (e) => e.preventDefault();
    
    // Mouse events for the main canvas
    this.mapCanvas.addEventListener('mousedown', this.boundMouseDown);
    this.mapCanvas.addEventListener('mousemove', this.boundMouseMove);
    this.mapCanvas.addEventListener('mouseup', this.boundMouseUp);
    this.mapCanvas.addEventListener('mouseleave', this.boundMouseLeave);
    this.mapCanvas.addEventListener('contextmenu', this.boundContextMenu);
    
    // Zoom events
    this.mapCanvas.addEventListener('wheel', this.boundWheel);
    
    // Keyboard events on window capture so shortcuts stay reliable across focus shifts.
    this.boundKeyDown = this.handleKeyDown.bind(this);
    this.boundKeyUp = this.handleKeyUp.bind(this);
    window.addEventListener('keydown', this.boundKeyDown, true);
    window.addEventListener('keyup', this.boundKeyUp, true);
    
    // Focus the canvas to receive keyboard events
    this.mapCanvas.tabIndex = 0;
  }

  /** Make sure settings rail layers exist on maps saved before those layers existed. */
  private ensureSettingsLayers(): void {
    const ensure = (type: string, name: string) => {
      const existing = this.tileLayers.find((layer) => layer.type === type);
      if (existing) {
        if (type === GAME_SETTINGS_LAYER_TYPE && existing.name === 'Game Settings') existing.name = name;
        return;
      }
      const maxId = this.tileLayers.reduce((max, layer) => Math.max(max, layer.id), 0);
      this.tileLayers.push({
        id: maxId + 1,
        name,
        type,
        data: new Array(this.mapWidth * this.mapHeight).fill(0),
        visible: true,
        transparency: 1.0,
      });
      this.nextLayerId = Math.max(this.nextLayerId, maxId + 2);
    };
    ensure(GAME_SETTINGS_LAYER_TYPE, 'UI Settings');
    ensure(WORLD_SETTINGS_LAYER_TYPE, 'World Settings');
    ensure(STRING_SETTINGS_LAYER_TYPE, 'Localization');
    ensure(TITLES_LAYER_TYPE, 'Titles');
    ensure(STATS_LAYER_TYPE, 'Stats');
    ensure(POWER_TREE_LAYER_TYPE, 'Power Tree');
  }

  private createDefaultLayers(): void {

      // Create default layers (Rules -> Statuses -> Actions -> Items -> Skills -> Books -> NPC -> Enemy -> Event -> Collision -> Object -> Background -> UI Settings -> World Settings -> Localization -> Titles -> Stats -> Power Tree)
      this.tileLayers = [
        {
          id: 1,
          name: 'Rules',
          type: 'rules',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 10,
          name: 'Statuses',
          type: 'status',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 9,
          name: 'Actions',
          type: 'actions',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 2,
          name: 'Items',
          type: 'items',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 18,
          name: 'Skills',
          type: 'skills',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 12,
          name: 'Books',
          type: 'books',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 3,
          name: 'NPC Layer',
          type: 'npc',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 4,
          name: 'Enemy Layer',
          type: 'enemy',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 5,
          name: 'Event Layer',
          type: 'event',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 6,
          name: 'Collision Layer',
          type: 'collision',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 7,
          name: 'Object Layer',
          type: 'object',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 8,
          name: 'Background Layer',
          type: 'background',
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 11,
          name: 'UI Settings',
          type: GAME_SETTINGS_LAYER_TYPE,
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 13,
          name: 'World Settings',
          type: WORLD_SETTINGS_LAYER_TYPE,
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 14,
          name: 'Localization',
          type: STRING_SETTINGS_LAYER_TYPE,
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 15,
          name: 'Titles',
          type: TITLES_LAYER_TYPE,
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 16,
          name: 'Stats',
          type: STATS_LAYER_TYPE,
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        },
        {
          id: 17,
          name: 'Power Tree',
          type: POWER_TREE_LAYER_TYPE,
          data: new Array(this.mapWidth * this.mapHeight).fill(0),
          visible: true,
          transparency: 1.0
        }
      ];

      // Set the background layer as active by default
      this.activeLayerId = 8;
      this.nextLayerId = 19;
      this.sortLayersByPriority();
    // Initialize layer tabs for background and object with one tab each
    try {
      // Clear any previous tab data
      this.layerTabs.clear();
      this.layerActiveTabId.clear();
      // Create one tab for object and background if those layers exist
      const hasObject = this.tileLayers.some(l => l.type === 'object');
      const hasBackground = this.tileLayers.some(l => l.type === 'background');
      if (hasObject) {
        const id = this.createLayerTab('object');
        this.setActiveLayerTab('object', id);
      }
      if (hasBackground && !this.layerTabs.has('background')) {
        const id = this.createLayerTab('background');
        this.setActiveLayerTab('background', id);
      }
    } catch (_e) { void _e; }

    // Load collision tileset as default for every project
    this.loadDefaultCollisionTileset();

    // Initialize per-layer cell tileset key arrays
    for (const l of this.tileLayers) {
      const arr = new Array(this.mapWidth * this.mapHeight).fill(null);
      this.layerCellTilesetKey.set(l.type, arr);
    }
  }

  private loadDefaultCollisionTileset(): void {
    const candidates = Array.from(INTERNAL_TILESET_FILENAMES);
    if (candidates.length === 0) {
      return;
    }

    const image = new Image();

    const loadCandidate = (index: number): void => {
      if (index >= candidates.length) {
        this.collisionTilesetLoading = false;
        return;
      }

      const candidateFile = candidates[index];
      const resolvedPath = this.resolveInternalAssetPath(candidateFile);
      if (!resolvedPath) {
        loadCandidate(index + 1);
        return;
      }

      image.onload = () => {
        const columns = Math.max(1, Math.floor(image.width / this.tileSizeX));
        const rows = Math.max(1, Math.floor(image.height / this.tileSizeY));
        const count = Math.max(1, columns * rows);

        this.layerTilesets.set(COLLISION_LAYER_TYPE, {
          image,
          fileName: candidateFile,
          columns,
          rows,
          count,
          tileWidth: this.tileSizeX,
          tileHeight: this.tileSizeY,
          spacing: 0,
          margin: 0,
          sourcePath: resolvedPath
        });

        this.collisionTilesetLoading = false;

        // If collision layer is currently active, refresh the palette
        if (this.getCurrentLayerType() === COLLISION_LAYER_TYPE) {
          this.updateCurrentTileset(COLLISION_LAYER_TYPE);
          this.refreshTilePalette(true);
          this.draw();
        }
      };

      image.onerror = (_error) => {
        void _error;
        loadCandidate(index + 1);
      };

      this.collisionTilesetLoading = true;
      image.src = resolvedPath;
    };

    loadCandidate(0);
  }

  private getDraggableActorAt(x: number, y: number): MapObject | null {
    return getDraggableActorAt(this as unknown as PointerInputHost, x, y);
  }

  private handleActorDrag(x: number, y: number): void {
    handleActorDrag(this as unknown as PointerInputHost, x, y);
  }

  private handleEventDrag(x: number, y: number): void {
    handleEventDrag(this as unknown as PointerInputHost, x, y);
  }

  private handleMouseDown(event: MouseEvent): void {
    handleMouseDown(this as unknown as PointerInputHost, event);
  }

  private handleMouseMove(event: MouseEvent): void {
    handleMouseMove(this as unknown as PointerInputHost, event);
  }

  private finishActorDrag(): void {
    finishActorDrag(this as unknown as PointerInputHost);
  }

  private finishEventDrag(): void {
    finishEventDrag(this as unknown as PointerInputHost);
  }

  private handleMouseUp(): void {
    handleMouseUp(this as unknown as PointerInputHost);
    this.scheduleDraw();
  }

  private handleMouseLeave(): void {
    handleMouseLeave(this as unknown as PointerInputHost);
  }

  private openHeroEditDialog(): void {
    openHeroEditDialog(this as unknown as PointerInputHost);
  }

  private handleWheel(event: WheelEvent): void {
    handleWheel(this as unknown as PointerInputHost, event);
  }

  private handleKeyDown(event: KeyboardEvent): void {
    handleKeyDown(this as unknown as PointerInputHost, event);
  }

  private handleKeyUp(event: KeyboardEvent): void {
    handleKeyUp(this as unknown as PointerInputHost, event);
  }

  public screenToTile(screenX: number, screenY: number): { x: number, y: number } | null {
    return screenToTile(this as unknown as ToolInputHost, screenX, screenY);
  }

  private handleStampClick(x: number, y: number, isRightClick: boolean): void {
    handleStampClick(this as unknown as ToolInputHost, x, y, isRightClick);
  }

  private handleTileClick(x: number, y: number, isRightClick: boolean): void {
    handleTileClick(this as unknown as ToolInputHost, x, y, isRightClick);
  }

  // Selection event handlers
  private handleSelectionStart(x: number, y: number, isRightClick: boolean): void {
    handleSelectionStart(this as unknown as ToolInputHost, x, y, isRightClick);
  }

  private handleSelectionDrag(x: number, y: number): void {
    handleSelectionDrag(this as unknown as ToolInputHost, x, y);
  }

  private handleSelectionEnd(): void {
    handleSelectionEnd(this as unknown as ToolInputHost);
  }

  // Shape event handlers
  private handleShapeStart(x: number, y: number, isRightClick: boolean): void {
    handleShapeStart(this as unknown as ToolInputHost, x, y, isRightClick);
  }

  private handleShapeDrag(x: number, y: number): void {
    handleShapeDrag(this as unknown as ToolInputHost, x, y);
  }

  private handleShapeEnd(): void {
    handleShapeEnd(this as unknown as ToolInputHost);
  }

  // Eyedropper functionality
  private handleEyedropper(x: number, y: number): number | null {
    return handleEyedropper(this as unknown as ToolInputHost, x, y);
  }

  public updateTilePaletteSelection(): void {
    updateTilePaletteSelection(this as unknown as PaletteTabsHost);
  }

  public getContentVersion(): number {
    return this.contentVersion;
  }

  private bumpContentVersion(): void {
    this.contentVersion++;
  }

  private draw(): void {
    // A scheduled interaction frame will render the latest state; skip direct
    // synchronous redraws made earlier in the same pointer/wheel event.
    if (this.drawScheduler.isScheduled()) return;
    draw(this as unknown as RenderOverlaysHost);
  }

  private scheduleDraw(): void {
    if (this.drawScheduler.isScheduled()) return;
    this.drawScheduler.schedule(() => this.draw());
  }

  private isInteractionSettled(): boolean {
    return this.interactionSettled;
  }

  private markInteractionActive(): void {
    this.interactionSettled = false;
    if (this.settleTimer !== null) clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      this.interactionSettled = true;
      this.scheduleDraw();
    }, 120);
  }

  private getVisibleMapBounds(marginCells = 0): VisibleMapBounds | null {
    if (!this.mapCanvas || this.mapCanvas.width <= 0 || this.mapCanvas.height <= 0) return null;
    return computeVisibleMapBounds({
      canvasWidth: this.mapCanvas.width,
      canvasHeight: this.mapCanvas.height,
      tileSizeX: this.tileSizeX,
      tileSizeY: this.tileSizeY,
      zoom: this.zoom,
      panX: this.panX,
      panY: this.panY,
      mapWidth: this.mapWidth,
      mapHeight: this.mapHeight,
      marginCells,
    });
  }

  private drawCollisionOverlay(): void {
    drawCollisionOverlay(this as unknown as RenderOverlaysHost);
  }

  // Coordinate transformation methods for isometric rendering with zoom and pan
  private mapToScreen(mapX: number, mapY: number): { x: number, y: number } {
    // Calculate the basic isometric screen coordinates (top point of diamond)
    const screenX = (mapX - mapY) * (this.tileSizeX / 2);
    const screenY = (mapX + mapY) * (this.tileSizeY / 2);
    
    // Apply zoom and pan transformations
    const offsetX = this.mapCanvas.width / 2 + this.panX;
    const offsetY = 100 + this.panY;
    
    return {
      x: (screenX + offsetX) * this.zoom,
      y: (screenY + offsetY) * this.zoom
    };
  }

  public getTileScreenPosition(mapX: number, mapY: number): { x: number, y: number } {
    return this.mapToScreen(mapX, mapY);
  }

  public screenToMap(screenX: number, screenY: number): { x: number, y: number } {
    // Apply inverse transformations in reverse order
    // First, apply inverse zoom
    const unzoomedX = screenX / this.zoom;
    const unzoomedY = screenY / this.zoom;
    
    // Then, apply inverse offset
    const offsetX = this.mapCanvas.width / 2 + this.panX;
    const offsetY = 100 + this.panY;
    const adjustedX = unzoomedX - offsetX;
    const adjustedY = unzoomedY - offsetY;
    
    // Offset from center back to corner (move from center to corner for calculation)
    const cornerX = adjustedX - (this.tileSizeX / 2);
    const cornerY = adjustedY - (this.tileSizeY / 2);
    
    // Convert to map coordinates using inverse isometric transformation
    // Forward: screenX = (mapX - mapY) * (tileSizeX / 2), screenY = (mapX + mapY) * (tileSizeY / 2)
    // Inverse: solve for mapX and mapY
    const halfTileX = this.tileSizeX / 2;
    const halfTileY = this.tileSizeY / 2;
    
    const mapX = (cornerX / halfTileX + cornerY / halfTileY) / 2;
    const mapY = (cornerY / halfTileY - cornerX / halfTileX) / 2;
    
    return {
      x: Math.floor(mapX),
      y: Math.floor(mapY)
    };
  }

  // NPC drag hover methods for external drag-drop
  public setNpcDragHover(screenX: number, screenY: number): { x: number, y: number } | null {
    // Use the same tile detection as normal hover (screenToTile)
    const mapCoords = this.screenToTile(screenX, screenY);
    
    // Check if coordinates are valid and within map bounds
    if (mapCoords && mapCoords.x >= 0 && mapCoords.x < this.mapWidth && 
        mapCoords.y >= 0 && mapCoords.y < this.mapHeight) {
      // Only redraw if position changed
      if (this.npcDragHoverX !== mapCoords.x || this.npcDragHoverY !== mapCoords.y) {
        this.npcDragHoverX = mapCoords.x;
        this.npcDragHoverY = mapCoords.y;
        this.draw();
      }
      return mapCoords;
    } else {
      // Only redraw if was previously valid
      if (this.npcDragHoverX !== -1 || this.npcDragHoverY !== -1) {
        this.npcDragHoverX = -1;
        this.npcDragHoverY = -1;
        this.draw();
      }
      return null;
    }
  }

  public clearNpcDragHover(): void {
    if (this.npcDragHoverX !== -1 || this.npcDragHoverY !== -1) {
      this.npcDragHoverX = -1;
      this.npcDragHoverY = -1;
      this.draw();
    }
  }

  // Event drag hover methods for external drag-drop
  public setEventDragHover(screenX: number, screenY: number): { x: number, y: number } | null {
    // Use the same tile detection as normal hover (screenToTile)
    const mapCoords = this.screenToTile(screenX, screenY);
    
    // Check if coordinates are valid and within map bounds
    if (mapCoords && mapCoords.x >= 0 && mapCoords.x < this.mapWidth && 
        mapCoords.y >= 0 && mapCoords.y < this.mapHeight) {
      // Only redraw if position changed
      if (this.eventDragHoverX !== mapCoords.x || this.eventDragHoverY !== mapCoords.y) {
        this.eventDragHoverX = mapCoords.x;
        this.eventDragHoverY = mapCoords.y;
        this.draw();
      }
      return mapCoords;
    } else {
      // Only redraw if was previously valid
      if (this.eventDragHoverX !== -1 || this.eventDragHoverY !== -1) {
        this.eventDragHoverX = -1;
        this.eventDragHoverY = -1;
        this.draw();
      }
      return null;
    }
  }

  public clearEventDragHover(): void {
    if (this.eventDragHoverX !== -1 || this.eventDragHoverY !== -1) {
      this.eventDragHoverX = -1;
      this.eventDragHoverY = -1;
      this.draw();
    }
  }

  // Ray casting methods for accurate tile picking
  private screenToWorld(screenX: number, screenY: number): { x: number, y: number } {
    // This must exactly reverse the mapToScreen transformation
    // mapToScreen: (centeredWorld + offset) * zoom = screen
    // screenToWorld: screen / zoom - offset = centeredWorld
    
    const unzoomedX = screenX / this.zoom;
    const unzoomedY = screenY / this.zoom;
    
    const offsetX = this.mapCanvas.width / 2 + this.panX;
    const offsetY = 100 + this.panY;
    
    // This gives us the centered world coordinates (matching mapToScreen output format)
    return {
      x: unzoomedX - offsetX,
      y: unzoomedY - offsetY
    };
  }

  private raycastToTile(worldX: number, worldY: number): { x: number, y: number } | null {
    // Simple brute force approach for accuracy - check all tiles
    // This is more reliable than trying to optimize with estimates
    const candidates: Array<{ x: number, y: number, distance: number }> = [];
    
    // Convert world position to screen for distance calculations
    const worldScreen = this.worldToScreen(worldX, worldY);
    
    for (let tileY = 0; tileY < this.mapHeight; tileY++) {
      for (let tileX = 0; tileX < this.mapWidth; tileX++) {
        if (this.isPointInTileDiamond(worldX, worldY, tileX, tileY)) {
          // Calculate distance from mouse to tile center in screen space
          const tileScreen = this.mapToScreen(tileX, tileY);
          const distance = Math.sqrt(
            Math.pow(worldScreen.x - tileScreen.x, 2) + 
            Math.pow(worldScreen.y - tileScreen.y, 2)
          );
          candidates.push({ x: tileX, y: tileY, distance });
        }
      }
    }
    
    // Return the closest tile if any candidates found
    if (candidates.length > 0) {
      candidates.sort((a, b) => a.distance - b.distance);
      return { x: candidates[0].x, y: candidates[0].y };
    }
    
    return null;
  }

  private isPointInTileDiamond(worldX: number, worldY: number, tileX: number, tileY: number): boolean {
    // Use the exact same positioning as the debug grid and tile rendering
    const screenPos = this.mapToScreen(tileX, tileY);
    
    // Convert world coordinates to screen coordinates for comparison
    const worldScreen = this.worldToScreen(worldX, worldY);
    
    // Calculate local coordinates relative to the tile center
    const localX = worldScreen.x - screenPos.x;
    const localY = worldScreen.y - screenPos.y;
    
    // Check if point is inside diamond using the diamond equation
    // For a diamond centered at origin with half-widths w and h:
    // |x/w| + |y/h| <= 1
    const halfWidth = (this.tileSizeX / 2) * this.zoom;
    const halfHeight = (this.tileSizeY / 2) * this.zoom;
    
    // Use slightly smaller diamond for better edge detection and avoid floating point edge cases
    const tolerance = 0.90; // Shrink diamond by 10% to avoid edge cases
    
    const normalizedX = Math.abs(localX / halfWidth);
    const normalizedY = Math.abs(localY / halfHeight);
    
    return (normalizedX + normalizedY) <= tolerance;
  }

  private tileToWorld(tileX: number, tileY: number): { x: number, y: number } {
    // Return the basic isometric coordinates (no centering offset)
    return {
      x: (tileX - tileY) * (this.tileSizeX / 2),
      y: (tileX + tileY) * (this.tileSizeY / 2)
    };
  }

  private worldToScreen(worldX: number, worldY: number): { x: number, y: number } {
    const offsetX = this.mapCanvas.width / 2 + this.panX;
    const offsetY = 100 + this.panY;
    
    return {
      x: (worldX + offsetX) * this.zoom,
      y: (worldY + offsetY) * this.zoom
    };
  }

  // Debug methods
  private drawDebugInfo(): void {
    drawDebugInfo(this as unknown as RenderOverlaysHost);
  }

  public toggleDebugMode(): void {
    this.debugMode = !this.debugMode;
    setDebugLogEnabled(this.debugMode);
    this.draw();
  }

  public getDebugMode(): boolean {
    return this.debugMode;
  }

  // Zoom and pan methods
  public setZoom(newZoom: number): void {
    this.zoom = Math.max(0.1, Math.min(5, newZoom)); // Clamp between 0.1x and 5x
    this.markInteractionActive();
    this.scheduleDraw();
  }

  private zoomAtCursor(newZoom: number, cursorX: number, cursorY: number): void {
    const oldZoom = this.zoom;
    const z = Math.max(0.1, Math.min(5, newZoom));
    this.panX = panForZoomAt(this.panX, cursorX, oldZoom, z);
    this.panY = panForZoomAt(this.panY, cursorY, oldZoom, z);
    this.setZoom(z);
  }

  public getZoom(): number {
    return this.zoom;
  }

  /** Light per-tab view state (zoom + pan) preserved across map switches. */
  public getViewState(): EditorViewState {
    return { zoom: this.zoom, panX: this.panX, panY: this.panY };
  }

  public setViewState(state: Partial<EditorViewState> | null | undefined): void {
    if (!state) return;
    if (typeof state.zoom === 'number' && Number.isFinite(state.zoom)) {
      this.zoom = Math.max(0.1, Math.min(5, state.zoom));
    }
    if (typeof state.panX === 'number' && Number.isFinite(state.panX)) this.panX = state.panX;
    if (typeof state.panY === 'number' && Number.isFinite(state.panY)) this.panY = state.panY;
    this.draw();
  }

  /** Undo/redo history snapshot; only kept per tab when the user leaves the history setting on. */
  public getUndoHistoryState(): EditorUndoHistoryState {
    return { history: this.history, index: this.historyIndex };
  }

  public setUndoHistoryState(state: EditorUndoHistoryState | null | undefined): void {
    if (!state || !Array.isArray(state.history)) return;
    this.history = state.history;
    this.historyIndex = Math.max(-1, Math.min(state.history.length - 1, Math.floor(state.index)));
    this.undoStateChangeCallback?.();
  }

  /** Start a fresh undo history at the current map state without marking the map as changed. */
  public resetUndoHistory(): void {
    this.history = [{
      layers: this.tileLayers.map(layer => ({ ...layer, data: [...layer.data] })),
      objects: this.objects.map(obj => ({ ...obj })),
      cellKeys: Array.from(this.layerCellTilesetKey.entries()).map(([k, v]) => [k, [...v]] as [string, Array<string | null>]),
    }];
    this.historyIndex = 0;
    this.undoStateChangeCallback?.();
  }

  public zoomIn(): void {
    this.setZoom(this.zoom * 1.2);
  }

  public zoomOut(): void {
    this.setZoom(this.zoom / 1.2);
  }

  public resetZoom(): void {
    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.draw();
  }

  public toggleMinimapMode(): void {
    this.minimapMode = this.minimapMode === 'orthogonal' ? 'isometric' : 'orthogonal';
    this.draw();
  }

  public getMinimapMode(): 'orthogonal' | 'isometric' {
    return this.minimapMode;
  }

  public setMinimapMode(mode: 'orthogonal' | 'isometric'): void {
    if (this.minimapMode !== mode) {
      this.minimapMode = mode;
      this.draw();
    }
  }

  public toggleMinimap(): void {
    this.showMinimap = !this.showMinimap;
    this.draw();
  }

  public getMinimapWindowScale(): number {
    return this.minimapWindowScale;
  }

  public setMinimapWindowScale(scale: number): void {
    const clampedScale = Math.max(0.5, Math.min(3.0, scale));
    if (this.minimapWindowScale !== clampedScale) {
      this.minimapWindowScale = clampedScale;
      this.scheduleDraw();
    }
  }

  // During sidebar open/close animations we can avoid recomputing minimap
  // coordinates to prevent jitter. When this flag is true the drawMiniMap
  // function will reuse the last computed coordinates until transitions end.
  private sidebarTransitioning: boolean = false;
  private lastMiniMapBounds: { x: number; y: number; w: number; h: number } | null = null;
  private minimapWindowScale: number = 1.0;
  private minimapPanX: number = 0;
  private minimapPanY: number = 0;
  private isMinimapPanning: boolean = false;
  private lastMinimapPanX: number = 0;
  private lastMinimapPanY: number = 0;
  private isResizingMinimap: boolean = false;
  private lastMinimapResizeX: number = 0;
  private lastMinimapResizeY: number = 0;
  private minimapZoom: number = 1.0;
  private minimapHoverCoords: { x: number; y: number } | null = null;

  public getIsResizingMinimap(): boolean {
    return this.isResizingMinimap;
  }

  public setSidebarTransitioning(flag: boolean): void {
    this.sidebarTransitioning = !!flag;
    if (!this.sidebarTransitioning) {
      // Clear cache when transition finishes so next draw computes fresh pos
      this.lastMiniMapBounds = null;
    }
  }

  public getLastMiniMapBounds(): { x: number; y: number; w: number; h: number } | null {
    return this.lastMiniMapBounds;
  }

  public setMinimapHoverCoords(coords: { x: number; y: number } | null): void {
    this.minimapHoverCoords = coords;
  }

  public getMinimapHoverCoords(): { x: number; y: number } | null {
    return this.minimapHoverCoords;
  }

  public getMinimapPan(): { x: number, y: number } {
    return { x: this.minimapPanX, y: this.minimapPanY };
  }

  public getMinimapZoom(): number {
    return this.minimapZoom;
  }

  public panToTile(tileX: number, tileY: number): void {
    // Determine where the tile is right now in raw screen space without any pan
    // Reset pan temporarily to calculate absolute offset
    this.panX = 0;
    this.panY = 0;
    const absScreenPos = this.mapToScreen(tileX, tileY);
    
    // We want this position to map to the center of the canvas
    const targetScreenX = this.mapCanvas.width / 2;
    const targetScreenY = this.mapCanvas.height / 2;
    
    // Calculate new pan required
    this.panX = (targetScreenX - absScreenPos.x) / this.zoom;
    this.panY = (targetScreenY - absScreenPos.y) / this.zoom;
    
    this.markInteractionActive();
    this.scheduleDraw();
  }

  /** Center a tile and zoom in to at least minZoom without zooming out. */
  public focusTile(tileX: number, tileY: number, minZoom = 1.5): void {
    if (this.zoom < minZoom) this.setZoom(minZoom);
    this.panToTile(tileX, tileY);
  }

  public setPan(deltaX: number, deltaY: number): void {
    this.panX += deltaX;
    this.panY += deltaY;
    this.markInteractionActive();
    this.scheduleDraw();
  }

  // Public method to trigger canvas resize
  public resizeCanvasToContainer(): void {
    this.resizeCanvas();
  }

  private drawGrid(): void {
    drawGrid(this as unknown as RenderOverlaysHost);
  }

  // Object layers that need special rendering (Y-sorted, bottom-center anchor)
  private readonly objectLayerTypes = ['object', 'npc', 'enemy', 'event'];
  
  // Threshold for determining if a sprite is a "tall object" vs a "ground tile"
  // Sprites taller than this will be rendered as objects regardless of layer
  private get tallSpriteThreshold(): number {
    return this.tileSizeY * 1.5;
  }

  /**
   * Check if a sprite should be rendered as an object (tall/oversized) or as a ground tile.
   * Ground tiles use the project tile size (64x32 unless tileset config says otherwise).
   * Anything larger is considered a tall object (walls, trees, pillars).
   */
  private isTallSprite(width: number, height: number): boolean {
    // A sprite is "tall" if it exceeds the base tile dimensions
    // We allow small tolerance for sprites that are close to tile size
    return height > this.tallSpriteThreshold || width > this.tileSizeX * 1.5;
  }

  private drawTiles(): void {
    drawTiles(this as unknown as RenderDrawHost);
  }

  /**
   * Draw a ground tile - these are true isometric floor tiles (64x32).
   * Ground tiles are clipped to tile boundaries and drawn in layer order.
   */
  private drawGroundTile(
    x: number,
    y: number,
    gid: number,
    layerTileset: { image: HTMLImageElement | null; fileName: string | null; columns: number; rows: number; count: number },
    layerTileData: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>
  ): void {
    drawGroundTile(this as unknown as RenderDrawHost, x, y, gid, layerTileset, layerTileData);
  }

  /**
   * Draw an object sprite with bottom-center anchoring (no clipping).
   * Objects can be larger than tiles and should be positioned so their
   * bottom-center aligns with the tile's ground point.
   */
  private drawObjectSprite(
    x: number,
    y: number,
    gid: number,
    layerTileset: { image: HTMLImageElement | null; fileName: string | null; columns: number; rows: number; count: number },
    layerTileData: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>
  ): void {
    drawObjectSprite(this as unknown as RenderDrawHost, x, y, gid, layerTileset, layerTileData);
  }

  private drawTile(x: number, y: number, gid: number): void {
    drawTile(this as unknown as RenderDrawHost, x, y, gid);
  }

  private drawHover(): void {
    drawHover(this as unknown as RenderOverlaysHost);
  }

  // Draw NPC drag hover highlight (same blue effect as regular hover)
  private drawNpcDragHover(): void {
    drawNpcDragHover(this as unknown as RenderOverlaysHost);
  }

  private drawEventDragHover(): void {
    drawEventDragHover(this as unknown as RenderOverlaysHost);
  }

  private drawEvents(): void {
    drawEvents(this as unknown as RenderDrawHost);
  }

  private drawEventPlaceholder(event: MapObject): void {
    drawEventPlaceholder(this as unknown as RenderDrawHost, event);
  }

  private drawSelection(): void {
    drawSelection(this as unknown as RenderOverlaysHost);
  }

  private drawRectangularSelectionPreview(): void {
    drawRectangularSelectionPreview(this as unknown as RenderOverlaysHost);
  }

  private drawCircularSelectionPreview(): void {
    drawCircularSelectionPreview(this as unknown as RenderOverlaysHost);
  }

  private drawActiveEventPreview(): void {
    drawActiveEventPreview(this as unknown as RenderOverlaysHost);
  }

  private drawActiveHotspotPreview(): void {
    drawActiveHotspotPreview(this as unknown as RenderOverlaysHost);
  }

  private drawShapePreview(): void {
    drawShapePreview(this as unknown as RenderOverlaysHost);
  }

  private drawHeroPosition(): void {
    drawHeroPosition(this as unknown as RenderDrawHost);
  }

  private drawHeroIcon(centerX: number, centerY: number): void {
    drawHeroIcon(this as unknown as RenderDrawHost, centerX, centerY);
  }

  private getActorLayerType(object: MapObject): 'npc' | 'enemy' | null {
    if (object.type === 'npc' || object.category === 'npc') {
      return 'npc';
    }
    if (object.type === 'enemy' || object.category === 'enemy' || object.category === 'creature' || object.type === 'creature') {
      return object.category === 'npc' ? 'npc' : 'enemy';
    }
    return null;
  }

  private getActorLayerByType(type: 'npc' | 'enemy'): TileLayer | null {
    return this.tileLayers.find(layer => layer.type === type) || null;
  }

  /** Sets which enemy instances are hidden from the grid without touching map data. */
  public setHiddenObjectIds(ids: Iterable<number>): void {
    this.hiddenObjectIds = new Set(ids);
    this.bumpContentVersion();
    this.scheduleDraw();
  }

  public isObjectHidden(object: MapObject): boolean {
    return this.getActorLayerType(object) === 'enemy' && this.hiddenObjectIds.has(object.id);
  }

  private actorUsesPlaceholder(object: MapObject): boolean {
    const actorLayerType = this.getActorLayerType(object);
    if (!actorLayerType) return false;
    if (this.isObjectHidden(object)) return false;
    // Don't show placeholder for unplaced actors (x < 0 or y < 0)
    if (object.x < 0 || object.y < 0) return false;
    const layer = this.getActorLayerByType(actorLayerType);
    // If no layer exists for this actor type, always show placeholder
    if (!layer) return true;
    const index = object.y * this.mapWidth + object.x;
    if (index < 0 || index >= layer.data.length) return true;
    // Show placeholder if no tile is assigned at this position
    return layer.data[index] === 0;
  }

  private drawActorPlaceholders(): void {
    drawActorPlaceholders(this as unknown as RenderDrawHost);
  }

  private drawActorPlaceholder(object: MapObject, actorType: 'npc' | 'enemy'): void {
    drawActorPlaceholder(this as unknown as RenderDrawHost, object, actorType);
  }

  private drawActorIcon(centerX: number, centerY: number, actorType: 'npc' | 'enemy'): void {
    drawActorIcon(this as unknown as RenderDrawHost, centerX, centerY, actorType);
  }

  private getActorSpriteLoader(): ActorSpriteLoader<HTMLImageElement> | null {
    if (!this.actorSpriteLoader) {
      const api = createBrowserActorSpriteApi();
      this.actorSpriteLoader = api ? new ActorSpriteLoader(api) : null;
    }
    return this.actorSpriteLoader;
  }

  private getActorSprite(object: MapObject): SpriteLayers | null {
    const actorType = this.getActorLayerType(object);
    if (!actorType) return null;
    const loader = this.getActorSpriteLoader();
    if (!loader) return null;
    return loader.getActor(actorType, object, this.currentProjectPath, () => {
      this.bumpContentVersion();
      this.draw();
    });
  }

  private getHeroSprite(): SpriteLayers | null {
    const loader = this.getActorSpriteLoader();
    if (!loader) return null;
    return loader.getHero(this.currentProjectPath, () => {
      this.bumpContentVersion();
      this.draw();
    });
  }

  private drawStampPreview(): void {
    drawStampPreview(this as unknown as RenderDrawHost);
  }

  private drawMiniMap(): void {
    drawMiniMap(this as unknown as RenderDrawHost);
  }

  // Public methods for React to interact with
  public handleFileUpload(file: File, type: 'tileset' | 'layerTileset', options?: { skipAutoSlice?: boolean }): void {
    handleFileUpload(this as unknown as PaletteTabsHost, file, type, options);
  }

  private setupPaletteEventDelegation(): void {
    setupPaletteEventDelegation(this as unknown as PaletteTabsHost);
  }

  private paletteClickListener: ((e: Event) => void) | null = null;

  private createTilePaletteRetries = 0;
  private maxPaletteRetries = 10;

  private createTilePalette(preserveOrder: boolean = false): void {
    createTilePalette(this as unknown as PaletteTabsHost, preserveOrder);
  }

  // Brush management interaction handlers
  private handleBrushMerge(tileIndex: number, wrapper: HTMLElement): void {
    handleBrushMerge(this as unknown as BrushOpsHost, tileIndex, wrapper);
  }

  private performMerge(firstTileIndex: number, secondTileIndex: number): void {
    performMerge(this as unknown as BrushOpsHost, firstTileIndex, secondTileIndex);
  }

  private handleBrushSeparate(tileIndex: number): void {
    handleBrushSeparate(this as unknown as BrushOpsHost, tileIndex);
  }

  private handleBrushRemove(tileIndex: number): void {
    handleBrushRemove(this as unknown as BrushOpsHost, tileIndex);
  }

  private dispatchBrushEvent(action: string, data: number | { from: number; to: number }): void {
    dispatchBrushEvent(this as unknown as BrushOpsHost, action, data);
  }

  private updateActiveTile(): void {
    const activeGidSpan = document.getElementById('activeGid');
    if (activeGidSpan) {
      activeGidSpan.textContent = this.activeGid.toString();
    }
    
    // Update selected tile visual
    const tiles = document.querySelectorAll('.palette-tile');
    tiles.forEach(tile => {
      tile.classList.remove('selected', 'multi-selected');
      const idx = parseInt(tile.getAttribute('data-tile-index') || '0');
      if (idx === this.activeGid && this.activeGid > 0) {
        tile.classList.add('selected');
      }
      if (this.multiSelectedBrushes.has(idx)) {
        tile.classList.add('multi-selected');
      }
    });
  }

  public resizeMap(width: number, height: number): void {
    const oldWidth = this.mapWidth;
    const oldHeight = this.mapHeight;
    this.mapWidth = width;
    this.mapHeight = height;
    
    // Resize layer data — tiles outside the new bounds are dropped (filled with 0)
    for (const layer of this.tileLayers) {
      const newData = new Array(width * height).fill(0);
      for (let y = 0; y < Math.min(height, oldHeight); y++) {
        for (let x = 0; x < Math.min(width, oldWidth); x++) {
          const oldIndex = y * oldWidth + x;
          const newIndex = y * width + x;
          if (oldIndex < layer.data.length) {
            newData[newIndex] = layer.data[oldIndex];
          }
        }
      }
      layer.data = newData;
    }
    
    this.draw();

    // Trigger immediate auto-save for critical changes
    this.markAsChanged(true);
  }

  public addLayer(name: string, type: string): boolean {
    const layerType = String(type || '').trim();
    if (!layerType || this.isEditorOnlyLayerType(layerType)) return false;
    if (this.isFlareTileLayer(layerType) && !this.isCoreTileLayerType(layerType)) {
      return this.addCustomLayer(layerType);
    }
    const added = addMapLayer(this.tileLayers, this.nextLayerId, name, layerType, this.mapWidth, this.mapHeight);
    if (!added) return false;

    this.saveState();
    this.tileLayers = added.layers;
    this.nextLayerId = added.nextId;
    this.activeLayerId = added.layer.id;
    this.ensureLayerRuntime(layerType);
    if (layerType !== COLLISION_LAYER_TYPE) {
      const tabId = this.createLayerTab(layerType);
      if (tabId >= 0) this.setActiveLayerTab(layerType, tabId);
    }
    this.draw();
    this.markAsChanged(true);
    return true;
  }

  /** Add a named Flare tile layer. Extra layers are inserted just below the object split. */
  public addCustomLayer(type: string): boolean {
    const layerType = String(type || '').trim();
    if (!layerType || !/^[A-Za-z0-9_-]+$/.test(layerType)) return false;
    if (this.isEditorOnlyLayerType(layerType) || !this.isFlareTileLayer(layerType)) return false;
    if (this.isCoreTileLayerType(layerType)) return false;
    if (!canAddLayer(this.tileLayers, layerType)) return false;

    const layer = {
      id: this.nextLayerId++,
      name: layerType,
      type: layerType,
      data: new Array(this.mapWidth * this.mapHeight).fill(0),
      visible: true,
      transparency: 1.0,
    };
    const objectIndex = this.tileLayers.findIndex(entry => entry.type === 'object');
    const insertAt = objectIndex >= 0 ? objectIndex : this.tileLayers.length;
    this.saveState();
    this.tileLayers = [
      ...this.tileLayers.slice(0, insertAt),
      layer,
      ...this.tileLayers.slice(insertAt),
    ];
    this.activeLayerId = layer.id;
    this.ensureLayerRuntime(layerType);
    const tabId = this.createLayerTab(layerType);
    if (tabId >= 0) this.setActiveLayerTab(layerType, tabId);
    this.draw();
    this.markAsChanged(true);
    return true;
  }

  /** Rename an extra tile layer's engine type while carrying its tiles and tileset slots. */
  public renameCustomLayer(layerId: number, newType: string): boolean {
    const layer = this.tileLayers.find(entry => entry.id === layerId);
    const layerType = String(newType || '').trim();
    if (!layer || !this.isFlareTileLayer(layer.type) || this.isCoreTileLayerType(layer.type)) return false;
    if (!layerType || layerType === layer.type) return false;
    if (!/^[A-Za-z0-9_-]+$/.test(layerType)) return false;
    if (this.isEditorOnlyLayerType(layerType) || this.isCoreTileLayerType(layerType)) return false;
    if (!canAddLayer(this.tileLayers, layerType)) return false;

    const oldType = layer.type;
    const carry = <T,>(map: Map<string, T>): T | undefined => {
      const value = map.get(oldType);
      if (value !== undefined) {
        map.delete(oldType);
        map.set(layerType, value);
      }
      return value;
    };
    this.saveState();
    layer.type = layerType;
    layer.name = layerType;
    carry(this.layerTabs);
    carry(this.layerActiveTabId);
    carry(this.layerTilesets);
    carry(this.layerTileData);
    carry(this.layerCellTilesetKey);
    carry(this.layerActiveGid);
    this.draw();
    this.markAsChanged(true);
    return true;
  }

  /** Move an engine tile layer one step in authored file order. */
  public moveLayer(layerId: number, direction: -1 | 1): boolean {
    const flareLayers = this.tileLayers.filter(layer => this.isFlareTileLayer(layer.type));
    const current = flareLayers.findIndex(layer => layer.id === layerId);
    if (current < 0) return false;
    const neighbour = flareLayers[current + direction];
    if (!neighbour) return false;
    // Swap with the adjacent tile layer even when editor-only pseudo layers sit between them.
    if (!moveMapLayer(flareLayers, layerId, direction)) return false;
    const a = this.tileLayers.findIndex(layer => layer.id === layerId);
    const b = this.tileLayers.findIndex(layer => layer.id === neighbour.id);
    if (a < 0 || b < 0) return false;
    this.saveState();
    this.tileLayers = [...this.tileLayers];
    [this.tileLayers[a], this.tileLayers[b]] = [this.tileLayers[b], this.tileLayers[a]];
    this.draw();
    this.markAsChanged(true);
    return true;
  }

  private isCoreTileLayerType(type: string): boolean {
    return isCoreTileLayer(type);
  }

  private isEditorOnlyLayerType(type: string): boolean {
    return isEditorOnlyLayerType(type);
  }

  private ensureLayerRuntime(layerType: string): void {
    const size = this.mapWidth * this.mapHeight;
    const keys = this.layerCellTilesetKey.get(layerType);
    if (!keys || keys.length !== size) {
      this.layerCellTilesetKey.set(layerType, new Array(size).fill(null));
    }
    this.layerTileData.delete(layerType);
    this.detectedTileData.clear();
  }

  private sortLayersByPriority(): void {
    this.tileLayers = sortLayersByPriority(this.tileLayers);
  }

  public deleteLayer(layerId: number): boolean {
    const layer = this.tileLayers.find(entry => entry.id === layerId);
    if (!layer || this.isCoreTileLayerType(layer.type) || !this.isFlareTileLayer(layer.type)) return false;
    const removed = deleteMapLayer(this.tileLayers, layerId, this.activeLayerId);
    if (!removed) return false;
    this.saveState();
    this.tileLayers = removed.layers;
    this.activeLayerId = removed.activeLayerId;
    this.layerTabs.delete(layer.type);
    this.layerActiveTabId.delete(layer.type);
    this.layerTilesets.delete(layer.type);
    this.layerCellTilesetKey.delete(layer.type);
    this.layerTileData.delete(layer.type);
    this.layerActiveGid.delete(layer.type);
    this.draw();
    this.markAsChanged(true);
    return true;
  }

  public setActiveLayer(layerId: number): void {
    this.activeLayerId = layerId;
    
    // Update tileset for the new active layer
    const activeLayer = this.tileLayers.find(l => l.id === layerId);
    if (activeLayer) {
      const tabs = this.layerTabs.get(activeLayer.type) || [];
      if (tabs.length > 0) {
        const resolvedTabId = this.getActiveLayerTabId(activeLayer.type) ?? tabs[0].id;
        this.setActiveLayerTab(activeLayer.type, resolvedTabId);
      } else {
        this.updateCurrentTileset(activeLayer.type);
      }
    }
    
    this.draw();
  }

  public toggleLayerVisibility(layerId: number): void {
    const layer = this.tileLayers.find(l => l.id === layerId);
    if (layer) {
      layer.visible = !layer.visible;
      this.bumpContentVersion();
      // Defer to the animation frame so the eye-icon click returns instantly
      // instead of blocking on a synchronous full redraw (O(area) ground-cache
      // rebuild + collision overlay + minimap).
      this.scheduleDraw();
    }
  }

  public setLayerTransparency(layerId: number, transparency: number): void {
    const layer = this.tileLayers.find(l => l.id === layerId);
    if (layer) {
      layer.transparency = Math.max(0, Math.min(1, transparency)); // Clamp between 0 and 1
      this.bumpContentVersion();
      this.scheduleDraw();
    }
  }

  public setMapName(name: string | null | undefined): void {
    if (typeof name === 'string') {
      const trimmed = name.trim();
      this.mapName = trimmed.length > 0 ? trimmed : 'Untitled Map';
    } else {
      this.mapName = 'Untitled Map';
    }
  }

  public setCurrentProjectPath(path: string | null): void {
    if (this.currentProjectPath !== path) {
      this.actorSpriteLoader?.clear();
    }
    this.currentProjectPath = path;
    if (!path || typeof window === 'undefined' || !window.electronAPI?.readFile) return;
    const requested = path;
    const indexPath = `${path.replace(/\\/g, '/').replace(/\/$/, '')}/project.json`;
    void window.electronAPI.readFile(indexPath).then((text) => {
      if (this.currentProjectPath !== requested || !text) return;
      try {
        const tile = JSON.parse(text).tile as { width?: number; height?: number; orientation?: string } | undefined;
        if (tile && typeof tile === 'object') this.setGroundTileSize(tile);
      } catch {
        /* keep the current tile size */
      }
    }).catch(() => undefined);
  }

  public getGroundTileSize(): { width: number; height: number; orientation: 'isometric' | 'orthogonal' } {
    return { width: this.tileSizeX, height: this.tileSizeY, orientation: this.orientation };
  }

  public setGroundTileSize(tile: { width?: number; height?: number; orientation?: string }, redraw = true): void {
    const width = Math.floor(Number(tile.width));
    const height = Math.floor(Number(tile.height));
    if (Number.isFinite(width) && width > 0) this.tileSizeX = width;
    if (Number.isFinite(height) && height > 0) this.tileSizeY = height;
    if (tile.orientation === 'orthogonal' || tile.orientation === 'isometric') this.orientation = tile.orientation;
    this.tileDetector.setTileSize(this.tileSizeX, this.tileSizeY);
    if (redraw) this.draw();
  }

  public getMapPresentation(): MapPresentation {
    return {
      backgroundColor: this.mapBackgroundColor,
      parallax: this.mapParallax,
      fogofwar: this.mapFog,
      save_fogofwar: this.mapSaveFog,
      procgen_type: this.mapProcgenType,
      procgen_unique_status: this.mapProcgenUnique,
      procgen_reset_status: this.mapProcgenReset,
    };
  }

  public setMapPresentation(next: Partial<MapPresentation>): void {
    if (typeof next.backgroundColor === 'string') this.mapBackgroundColor = next.backgroundColor;
    if (typeof next.parallax === 'string') this.mapParallax = next.parallax;
    if (typeof next.fogofwar === 'string') this.mapFog = next.fogofwar;
    if (typeof next.save_fogofwar === 'string') this.mapSaveFog = next.save_fogofwar;
    if (typeof next.procgen_type === 'string') this.mapProcgenType = next.procgen_type;
    if (typeof next.procgen_unique_status === 'string') this.mapProcgenUnique = next.procgen_unique_status;
    if (typeof next.procgen_reset_status === 'string') this.mapProcgenReset = next.procgen_reset_status;
  }

  private clearMapHeaderTileMetrics(): void {
    this.mapHeaderTileWidth = undefined;
    this.mapHeaderTileHeight = undefined;
    this.mapHeaderOrientation = undefined;
  }

  private setMapHeaderTileMetrics(header: {
    tilewidth?: number | string;
    tileheight?: number | string;
    orientation?: string;
  }): void {
    this.mapHeaderTileWidth = header.tilewidth;
    this.mapHeaderTileHeight = header.tileheight;
    this.mapHeaderOrientation = header.orientation;
  }

  public getCurrentProjectPath(): string | null {
    return this.currentProjectPath;
  }

  public getMapName(): string {
    return this.mapName;
  }

  /** The editor does not track the on-disk project file size, so conflict checks keep a zero baseline. */
  public getCurrentProjectFileSize(): number {
    return 0;
  }

  public setMapSize(width: number, height: number): void {
    this.mapWidth = width;
    this.mapHeight = height;
    
    // Reinitialize collision data
    this.collisionData = new Array(width * height).fill(0);
    
    // Initialize all layers with fresh empty data for the new dimensions.
    // This method is called during new-map creation (after resetForNewProject),
    // so layer data must always start clean — never carry over from a previous map.
    this.tileLayers.forEach(layer => {
      layer.data = new Array(width * height).fill(0);
    });

    // Re-initialize per-layer cell tileset key arrays for the new dimensions
    for (const l of this.tileLayers) {
      this.layerCellTilesetKey.set(l.type, new Array(width * height).fill(null));
    }
    
    this.draw();
  }

  // Clear all tile data and objects on the map (reset to empty grid)
  public clearMapGrid(): void {
    try {
      // Log counts before clearing for debugging
      try {
        for (const layer of this.tileLayers) {
          const nonZero = layer.data.reduce((acc, v) => acc + (v && v > 0 ? 1 : 0), 0);
          debugLog(`clearMapGrid: before clear layer=${layer.name} id=${layer.id} nonZero=${nonZero}`);
        }
      } catch (e) { void e; }

      this.collisionData = new Array(this.mapWidth * this.mapHeight).fill(0);
      for (const layer of this.tileLayers) {
        layer.data = new Array(this.mapWidth * this.mapHeight).fill(0);
      }
      // reset per-layer cell tileset keys
      for (const key of Array.from(this.layerCellTilesetKey.keys())) {
        this.layerCellTilesetKey.set(key, new Array(this.mapWidth * this.mapHeight).fill(null));
      }
      // clear objects, sprite objects and detected tiles
      this.objects = [];
      this.placedSpriteObjects.clear();
      try { this.detectedTileData.clear(); } catch { /* ignore */ }
      this.clearSelection();
      try {
        for (const layer of this.tileLayers) {
          const nonZero = layer.data.reduce((acc, v) => acc + (v && v > 0 ? 1 : 0), 0);
          debugLog(`clearMapGrid: after clear layer=${layer.name} id=${layer.id} nonZero=${nonZero}`);
        }
      } catch (e) { void e; }
      this.bumpContentVersion();
      this.draw();
    } catch (_e) {
      // eslint-disable-next-line no-console
      void _e;
    }
  }

  public renameLayer(layerId: number, newName: string): void {
    const layer = this.tileLayers.find(l => l.id === layerId);
    if (layer) {
      layer.name = newName;
    }
  }

  public changeLayerType(layerId: number, newType: string, newName: string): boolean {
    const layer = this.tileLayers.find(l => l.id === layerId);
    if (layer) {
      layer.type = newType;
      layer.name = newName;
      this.sortLayersByPriority();
      return true;
    }
    return false;
  }

  public setLayerType(layerId: number, newType: string): void {
    const layer = this.tileLayers.find(l => l.id === layerId);
    if (layer) {
      layer.type = newType;
      this.sortLayersByPriority();
    }
  }

  public getLayers(): TileLayer[] {
    return this.tileLayers;
  }

  public getActiveLayerId(): number | null {
    return this.activeLayerId;
  }

  public getHoverCoordinates(): { x: number; y: number } | null {
    if (this.hoverX >= 0 && this.hoverY >= 0) {
      return { x: this.hoverX, y: this.hoverY };
    }
    return null;
  }

  public getGidAtHover(): number {
    const layer = this.getActiveLayer();
    if (!layer || this.hoverX < 0 || this.hoverY < 0) return 0;
    const index = this.hoverY * this.mapWidth + this.hoverX;
    return layer.data[index] || 0;
  }

  public getGidAt(x: number, y: number): number {
    const layer = this.getActiveLayer();
    if (!layer || x < 0 || y < 0 || x >= this.mapWidth || y >= this.mapHeight) return 0;
    const index = y * this.mapWidth + x;
    return layer.data[index] || 0;
  }

  private copySelection(): void {
    if (!this.selection.active || this.selection.tiles.length === 0) return;
    const layer = this.getActiveLayer();
    const keys = layer ? this.layerCellTilesetKey.get(layer.type) : undefined;
    const tiles = this.selection.tiles.map((tile) => ({
      x: tile.x,
      y: tile.y,
      gid: tile.gid,
      tilesetKey: keys ? keys[tile.y * this.mapWidth + tile.x] ?? null : null,
    }));
    this.tileClipboard = clipboardFromTiles(tiles);
  }

  private pasteSelection(): void {
    if (!this.tileClipboard) return;
    const layer = this.getActiveLayer();
    if (!layer) return;
    const originX = this.hoverX >= 0 ? this.hoverX : this.tileClipboard.originX;
    const originY = this.hoverY >= 0 ? this.hoverY : this.tileClipboard.originY;
    this.saveState();
    const pasted = pasteTileGrid(layer.data, this.mapWidth, this.mapHeight, this.tileClipboard, originX, originY);
    layer.data = pasted.data;
    if (pasted.tilesetWrites.length > 0) {
      let keys = this.layerCellTilesetKey.get(layer.type);
      if (!keys) {
        keys = new Array(this.mapWidth * this.mapHeight).fill(null);
        this.layerCellTilesetKey.set(layer.type, keys);
      }
      for (const write of pasted.tilesetWrites) keys[write.index] = write.key;
    }
    this.draw();
  }

  public getActiveLayer(): TileLayer | null {
    if (this.activeLayerId !== null) {
      return this.tileLayers.find(l => l.id === this.activeLayerId) || null;
    }
    return null;
  }

  // Tool management methods
  public setCurrentTool(tool: 'brush' | 'eraser' | 'bucket'): void {
    this.currentTool = tool;
    this.tool = 'tiles'; // Set main tool mode to tiles for brush tools
  }

  public getCurrentTool(): 'brush' | 'eraser' | 'bucket' {
    return this.currentTool;
  }

  // Clear any multi-selected brushes and reset to single brush selection
  public clearMultiSelectedBrushes(): void {
    if (this.multiSelectedBrushes.size > 0) {
      this.multiSelectedBrushes.clear();
      // Trigger a palette refresh to update the UI
      this.updateTilePaletteSelection();
    }
  }

  // Selection tool management methods
  public setCurrentSelectionTool(tool: 'rectangular' | 'multi-cell' | 'magic-wand' | 'same-tile' | 'circular'): void {
    this.currentSelectionTool = tool;
    this.tool = 'selection'; // Set main tool mode to selection
  }

  public getCurrentSelectionTool(): 'rectangular' | 'multi-cell' | 'magic-wand' | 'same-tile' | 'circular' {
    return this.currentSelectionTool;
  }

  // Shape tool management methods
  public setCurrentShapeTool(tool: 'rectangle' | 'circle' | 'line'): void {
    this.currentShapeTool = tool;
    this.tool = 'shape'; // Set main tool mode to shape
  }

  public getCurrentShapeTool(): 'rectangle' | 'circle' | 'line' {
    return this.currentShapeTool;
  }

  // Eyedropper tool management methods
  public setEyedropperTool(): void {
    this.tool = 'eyedropper';
    this.mapCanvas.style.cursor = 'crosshair'; // Will be updated to eyedropper cursor
  }

  public isEyedropperActive(): boolean {
    return this.tool === 'eyedropper';
  }

  // Callback for when eyedropper switches back to brush tool
  private eyedropperCallback: (() => void) | null = null;
  private objectsChangedCallback: ((objects: MapObject[]) => void) | null = null;
  private objectContextMenuCallback: ((objectId: number, screenX: number, screenY: number) => void) | null = null;
  public suppressClick: boolean = false;
  private cellRightClickCallback: ((cellX: number, cellY: number, screenX: number, screenY: number) => void) | null = null;

  // Stamp tool state
  private stamps: Map<string, import('../types').Stamp> = new Map();
  private activeStamp: import('../types').Stamp | null = null;
  private stampPreview: { x: number; y: number; width: number; height: number; visible: boolean } = { x: 0, y: 0, width: 0, height: 0, visible: false };
  private stampCallback: ((stamps: import('../types').Stamp[]) => void) | null = null;
  private heroEditCallback: ((currentX: number, currentY: number, mapWidth: number, mapHeight: number, onConfirm: (x: number, y: number) => void) => void) | null = null;
  private eventEditCallback: ((eventId: number) => void) | null = null;
  private objectEditCallback: ((objectId: number) => void) | null = null;

  public setEyedropperCallback(callback: (() => void) | null): void {
    this.eyedropperCallback = callback;
  }

  public setObjectsChangedCallback(callback: ((objects: MapObject[]) => void) | null): void {
    this.objectsChangedCallback = callback;
    if (callback) {
      callback(this.getMapObjects());
    }
  }

  public setObjectContextMenuCallback(callback: ((objectId: number, screenX: number, screenY: number) => void) | null): void {
    this.objectContextMenuCallback = callback;
  }

  public setCellRightClickCallback(callback: ((cellX: number, cellY: number, screenX: number, screenY: number) => void) | null): void {
    this.cellRightClickCallback = callback;
  }

  // Stamp tool management methods
  public setStampTool(): void {
    this.tool = 'stamp';
    this.mapCanvas.style.cursor = 'crosshair';
    this.stampPreview = { x: 0, y: 0, width: 0, height: 0, visible: false };
  }

  public isStampActive(): boolean {
    return this.tool === 'stamp';
  }

  public setCurrentStampMode(mode: 'select' | 'create' | 'place'): void {
    this.currentStampMode = mode;
    this.stampPreview.visible = mode === 'place' && this.activeStamp !== null;
    this.draw();
  }

  public getCurrentStampMode(): 'select' | 'create' | 'place' {
    return this.currentStampMode;
  }

  public createStampFromSelection(name: string): boolean {
    if (!this.selection.active || this.selection.tiles.length === 0) {
      return false;
    }

    const currentLayerId = this.activeLayerId || 0;
    const built = stampFromSelection(this.selection.tiles, currentLayerId);
    if (!built) return false;

    const stamp: import('../types').Stamp = {
      id: Date.now().toString(),
      name,
      width: built.width,
      height: built.height,
      tiles: built.tiles
    };

    this.stamps.set(stamp.id, stamp);
    this.clearSelection();
    
    // Notify callback about stamp changes
    if (this.stampCallback) {
      this.stampCallback(Array.from(this.stamps.values()));
    }

    return true;
  }

  /**
   * Create a stamp from a tileset palette selection and activate it for placement.
   * Expected selection shape: { x, y, width, height, cols, rows } where sizes are pixels
   * These stamps should always be placed as individual tiles, not sprite objects.
   */
  public setTileSelection(selection: { x: number; y: number; width: number; height: number; cols: number; rows: number; tileWidth?: number; tileHeight?: number }): boolean {
    if (!selection || !this.tilesetImage) return false;

    // Prefer tile size provided by the palette selection (UI), then per-tileset metadata, then editor defaults
    const tileW = selection.tileWidth ?? this.tilesetTileWidth ?? this.tileSizeX;
    const tileH = selection.tileHeight ?? this.tilesetTileHeight ?? this.tileSizeY;
    const cols = this.tilesetColumns || Math.max(1, Math.floor(this.tilesetImage.width / tileW));

    // compute starting cell indices in the tileset
    const startCol = Math.round(selection.x / tileW);
    const startRow = Math.round(selection.y / tileH);
    const stampTiles: import('../types').StampTile[] = [];
    const currentLayerId = this.activeLayerId || 0;

    for (let ry = 0; ry < selection.rows; ry++) {
      for (let cx = 0; cx < selection.cols; cx++) {
        const cellCol = startCol + cx;
        const cellRow = startRow + ry;
        if (cellCol < 0 || cellRow < 0) continue;

        // More robust mapping: match detected tiles by source coordinates
        const expectedX = Math.round(cellCol * tileW);
        const expectedY = Math.round(cellRow * tileH);
        let foundGid: number | null = null;
        for (const [dGid, data] of this.detectedTileData.entries()) {
          if (Math.abs((data.sourceX || 0) - expectedX) <= 2 && Math.abs((data.sourceY || 0) - expectedY) <= 2) {
            foundGid = dGid;
            break;
          }
        }

        if (foundGid !== null) {
          stampTiles.push({ tileId: foundGid, layerId: currentLayerId, x: cx, y: ry });
        } else {
          // Fallback: always use grid-based formula if no detected mapping
          // This ensures multi-cell selections work even if tile detection is incomplete
          const gidFallback = cellRow * cols + cellCol + 1;
          stampTiles.push({ tileId: gidFallback, layerId: currentLayerId, x: cx, y: ry });
        }
      }
    }

    if (stampTiles.length === 0) return false;

    const stamp: import('../types').Stamp = {
      id: `tileset-${Date.now()}`,
      name: 'Tileset Selection',
      width: selection.cols,
      height: selection.rows,
      tiles: stampTiles,
      fromPaletteSelection: true  // Mark this so it places as individual tiles, not sprite objects
    };

    this.stamps.set(stamp.id, stamp);
    // Activate stamp for placement and switch tool to stamp
    this.setActiveStamp(stamp.id);
    this.setStampTool();
    if (this.stampCallback) {
      this.stampCallback(Array.from(this.stamps.values()));
    }

    return true;
  }

  public setActiveStamp(stampId: string | null): void {
    if (stampId && this.stamps.has(stampId)) {
      this.activeStamp = this.stamps.get(stampId)!;
      this.currentStampMode = 'place';
      this.stampPreview.visible = true;
    } else {
      this.activeStamp = null;
      this.stampPreview.visible = false;
    }
    this.draw();
  }

  public getStamps(): import('../types').Stamp[] {
    return Array.from(this.stamps.values());
  }

  public deleteStamp(stampId: string): boolean {
    if (this.stamps.has(stampId)) {
      this.stamps.delete(stampId);
      if (this.activeStamp && this.activeStamp.id === stampId) {
        this.activeStamp = null;
        this.stampPreview.visible = false;
      }
      
      // Notify callback about stamp changes
      if (this.stampCallback) {
        this.stampCallback(Array.from(this.stamps.values()));
      }
      
      this.draw();
      return true;
    }
    return false;
  }

  public hasMovedDuringClick(): boolean {
    return this.hasMovedSinceClick;
  }

  public setStampCallback(callback: ((stamps: import('../types').Stamp[]) => void) | null): void {
    this.stampCallback = callback;
  }

  public setHeroEditCallback(callback: ((currentX: number, currentY: number, mapWidth: number, mapHeight: number, onConfirm: (x: number, y: number) => void) => void) | null): void {
    this.heroEditCallback = callback;
  }

  public setEventEditCallback(callback: ((eventId: number) => void) | null): void {
    this.eventEditCallback = callback;
  }

  public setObjectEditCallback(callback: ((objectId: number) => void) | null): void {
    this.objectEditCallback = callback;
  }

  private placeStamp(gridX: number, gridY: number): void {
    if (!this.activeStamp) return;

    // Get the target layer
    const activeLayer = this.tileLayers.find(l => l.id === this.activeLayerId);
    if (!activeLayer) return;
    
    // Check if this is an object layer that should use sprite-based rendering
    const isObjectLayer = this.objectLayerTypes.includes(activeLayer.type) || activeLayer.type === 'background';

    // Calculate the bounding box of the stamp in map coordinates to clamp placement
    // so all tiles fit within the map bounds
    if (this.orientation === 'isometric') {
      // For isometric, we need to find the extent of all target positions
      // Isometric mapping: targetX = gridX + cx + ry, targetY = gridY - cx + ry
      let minOffsetX = 0, maxOffsetX = 0, minOffsetY = 0, maxOffsetY = 0;
      
      for (const stampTile of this.activeStamp.tiles) {
        if (stampTile.tileId === 0) continue; // Skip placeholder tiles
        const cx = stampTile.x;
        const ry = stampTile.y;
        const offsetX = cx + ry;
        const offsetY = -cx + ry;
        minOffsetX = Math.min(minOffsetX, offsetX);
        maxOffsetX = Math.max(maxOffsetX, offsetX);
        minOffsetY = Math.min(minOffsetY, offsetY);
        maxOffsetY = Math.max(maxOffsetY, offsetY);
      }
      
      // For isometric, don't clamp at all - let individual tiles skip out of bounds
      // This allows free painting at all edges
      // (The placement loop will skip any tiles that go outside map bounds)
    } else {
      // Orthogonal: simple clamping based on stamp dimensions
      gridX = Math.max(0, Math.min(gridX, this.mapWidth - this.activeStamp.width));
      gridY = Math.max(0, Math.min(gridY, this.mapHeight - this.activeStamp.height));
    }

    const nonZeroTiles = this.activeStamp.tiles.filter(t => t.tileId !== 0);
    // Get the current tileset info
    const layerType = activeLayer.type;
    let tilesetFileName: string | null = null;
    const activeTabId = this.layerActiveTabId.get(layerType);
    const tabs = this.layerTabs.get(layerType) || [];
    if (activeTabId) {
      const tab = tabs.find(t => t.id === activeTabId);
      if (tab && tab.tileset && tab.tileset.fileName) tilesetFileName = tab.tileset.fileName;
    }
    if (!tilesetFileName) {
      const lt = this.layerTilesets.get(layerType);
      if (lt && lt.fileName) tilesetFileName = lt.fileName;
    }
    if (!tilesetFileName && this.tilesetFileName) tilesetFileName = this.tilesetFileName;

    // For object/background layers with multi-cell or tall stamps, create a single sprite object
    // instead of writing individual tiles to each cell
    if (isObjectLayer && nonZeroTiles.length > 0) {
      // Check if any of the tiles are tall sprites
      let hasTallSprites = false;
      let combinedSourceX = Infinity, combinedSourceY = Infinity;
      let combinedMaxX = 0, combinedMaxY = 0;
      const primaryGid = nonZeroTiles[0].tileId;
      
      // Get tile data to determine if sprites are tall
      const layerTileData = this.layerTileData.get(layerType) || new Map();
      let activeTabDetectedTiles: Map<number, { sourceX: number; sourceY: number; width: number; height: number }> | null = null;
      if (activeTabId) {
        const activeTab = tabs.find(t => t.id === activeTabId);
        if (activeTab && activeTab.detectedTiles) {
          activeTabDetectedTiles = activeTab.detectedTiles as Map<number, { sourceX: number; sourceY: number; width: number; height: number }>;
        }
      }
      
      // Calculate the combined bounding box of all tiles in the stamp
      for (const stampTile of nonZeroTiles) {
        const tileData = layerTileData.get(stampTile.tileId) || 
                         activeTabDetectedTiles?.get(stampTile.tileId) ||
                         this.detectedTileData.get(stampTile.tileId);
        
       
        let sourceX: number, sourceY: number, width: number, height: number;
        
        if (tileData) {
          if (tileData.height > this.tallSpriteThreshold) {
            hasTallSprites = true;
          }
          sourceX = tileData.sourceX;
          sourceY = tileData.sourceY;
          width = tileData.width;
          height = tileData.height;
        } else {
          // Fallback: calculate source position using grid-based formula
          // This allows multi-cell stamps to combine even without explicit tile data
          const gid = stampTile.tileId - 1; // Convert to 0-based
          const cols = this.tilesetColumns || Math.max(1, Math.floor((this.tilesetImage?.width || this.tileSizeX) / this.tileSizeX));
          sourceX = (gid % cols) * this.tileSizeX;
          sourceY = Math.floor(gid / cols) * this.tileSizeY;
          width = this.tileSizeX;
          height = this.tileSizeY;
        }
        
        // Track the combined source region in the tileset
        combinedSourceX = Math.min(combinedSourceX, sourceX);
        combinedSourceY = Math.min(combinedSourceY, sourceY);
        combinedMaxX = Math.max(combinedMaxX, sourceX + width);
        combinedMaxY = Math.max(combinedMaxY, sourceY + height);
      }
   
      // If this is a multi-tile stamp or has tall sprites, create a single sprite object
      // But only if we have valid tile data for the stamps (combinedSourceX !== Infinity)
      if ((nonZeroTiles.length > 1 || hasTallSprites) && combinedSourceX !== Infinity) {
        // After bounds clamping above, gridX and gridY are already at the correct top-left position
        // No need to add offsets again - they're already accounted for in the clamping
        const anchorX = gridX;
        const anchorY = gridY;
        
        // Use the combined source bounds from all tiles
        const spriteWidth = combinedMaxX - combinedSourceX;
        const spriteHeight = combinedMaxY - combinedSourceY;
        const sourceX = combinedSourceX;
        const sourceY = combinedSourceY;
        
        // Create a sprite object entry
        let spriteObjects = this.placedSpriteObjects.get(layerType);
        if (!spriteObjects) {
          spriteObjects = [];
          this.placedSpriteObjects.set(layerType, spriteObjects);
        }
        
        // Remove any existing sprite object at this position
        const existingIndex = spriteObjects.findIndex(obj => obj.anchorX === anchorX && obj.anchorY === anchorY);
        if (existingIndex !== -1) {
          spriteObjects.splice(existingIndex, 1);
        }
        
        // ALSO clear old tiles in layer.data for the stamp region
        // This ensures old painted tiles are removed when placing a sprite object stamp
        for (const stampTile of this.activeStamp.tiles) {
          const targetX = gridX + stampTile.x;
          const targetY = gridY + stampTile.y;
          if (targetX >= 0 && targetX < this.mapWidth && targetY >= 0 && targetY < this.mapHeight) {
            const targetIndex = targetY * this.mapWidth + targetX;
            // Remove old sprite object at each cell
            const oldValue = activeLayer.data[targetIndex];
            if (oldValue && oldValue > 0) {
              this.removeSpriteObjectAt(activeLayer.type, targetX, targetY);
            }
            // Clear the layer data (will be rendered via sprite object instead)
            activeLayer.data[targetIndex] = 0;
          }
        }
        
        spriteObjects.push({
          id: this.nextSpriteObjectId++,
          anchorX,
          anchorY,
          gid: primaryGid,
          tilesetKey: tilesetFileName,
          width: spriteWidth,
          height: spriteHeight,
          sourceX,
          sourceY
        });
        
        this.saveState();
        this.draw();
        return;
      }
    }

    // Standard tile-based placement for ground tiles and non-tall sprites
    for (const stampTile of this.activeStamp.tiles) {
      let targetX: number;
      let targetY: number;
      
      if (this.orientation === 'isometric') {
        const cx = stampTile.x;
        const ry = stampTile.y;
        targetX = gridX + cx + ry;
        targetY = gridY - cx + ry;
      } else {
        targetX = gridX + stampTile.x;
        targetY = gridY + stampTile.y;
      }
      
      if (targetX < 0 || targetX >= this.mapWidth || targetY < 0 || targetY >= this.mapHeight) {
        continue;
      }
      
      const targetIndex = targetY * this.mapWidth + targetX;
      let targetLayer = this.tileLayers.find(l => l.id === stampTile.layerId);
      
      if (!targetLayer && this.activeLayerId !== null) {
        targetLayer = this.tileLayers.find(l => l.id === this.activeLayerId);
      }

      if (targetLayer) {
        if (stampTile.tileId !== 0) {
          const effectivePaintMode = this.getEffectivePaintModeForLayer(targetLayer.type);
          // Phase 4: Paint mode branching
          if (effectivePaintMode === 'object') {
            // Object mode: create ObjectInstance for each stamp tile
            // instead of painting to layer.data
            const asset = this.resolveOrCreateAssetRecordForGid(stampTile.tileId, targetLayer.type);
            if (asset) {
              const instance: ObjectInstance = {
                id: `obj_${this.nextObjectInstanceId++}`,
                assetRecordId: asset.id,
                gridX: targetX,
                gridY: targetY,
                layerId: targetLayer.id.toString(),
                properties: {}
              };
              this.addObjectInstance(instance);
            }
          } else {
            // Ground mode: paint to layer.data as normal
            // Remove any existing sprite object at this position so the new stamp replaces it
            const existingValue = targetLayer.data[targetIndex];
            if (existingValue && existingValue > 0) {
              this.removeSpriteObjectAt(targetLayer.type, targetX, targetY);
            }

            targetLayer.data[targetIndex] = stampTile.tileId;
            try {
              const lType = targetLayer.type;
              let arr = this.layerCellTilesetKey.get(lType);
              if (!arr) {
                arr = new Array(this.mapWidth * this.mapHeight).fill(null);
                this.layerCellTilesetKey.set(lType, arr);
              }
              arr[targetIndex] = tilesetFileName;
            } catch (_e) { void _e; }
          }
        }
      }
    }

    this.saveState();
    this.draw();
  }

  /**
   * Remove a sprite object at a given position from the placedSpriteObjects storage.
   * Used when erasing tiles on object layers.
   */
  private removeSpriteObjectAt(layerType: string, x: number, y: number): void {
    const spriteObjects = this.placedSpriteObjects.get(layerType);
    if (!spriteObjects) return;
    
    // Remove sprite objects that:
    // 1. Have their anchor at this exact position, OR
    // 2. Cover this position (for multi-cell sprites)
    const indicesToRemove: number[] = [];
    
    for (let i = 0; i < spriteObjects.length; i++) {
      const obj = spriteObjects[i];
      
      // Check exact anchor match
      if (obj.anchorX === x && obj.anchorY === y) {
        indicesToRemove.push(i);
        continue;
      }
      
      // Check if this sprite covers the given position
      // Calculate sprite bounds in map cells
      const spriteWidthInCells = Math.ceil((obj.width || this.tileSizeX) / this.tileSizeX);
      const spriteHeightInCells = Math.ceil((obj.height || this.tileSizeY) / this.tileSizeY);
      
      const minX = obj.anchorX;
      const maxX = obj.anchorX + spriteWidthInCells - 1;
      const minY = obj.anchorY;
      const maxY = obj.anchorY + spriteHeightInCells - 1;
      
      if (x >= minX && x <= maxX && y >= minY && y <= maxY) {
        indicesToRemove.push(i);
      }
    }
    
    // Remove in reverse order to maintain correct indices
    for (let i = indicesToRemove.length - 1; i >= 0; i--) {
      spriteObjects.splice(indicesToRemove[i], 1);
    }
  }

  /**
   * Build a simple stamp layout from the currently multi-selected brushes.
   * This arranges selected tiles into a compact grid (row-major) where each
   * cell corresponds to one map tile (using grid cell units). The tileIds
   * are placed in the order they were selected.
   */
  private buildStampFromMultiSelection(): Stamp | null {
    debugLog(`[STAMP] buildStampFromMultiSelection called, multiSelectedBrushes=[${Array.from(this.multiSelectedBrushes.values()).join(',')}]`);
    if (this.multiSelectedBrushes.size === 0) {
      debugLog(`[STAMP] No brushes selected, returning null`);
      return null;
    }
    const gids = Array.from(this.multiSelectedBrushes.values());
    const n = gids.length;
    const cols = Math.ceil(Math.sqrt(n));
    const rows = Math.ceil(n / cols);

    const tiles: StampTile[] = [];
    for (let i = 0; i < n; i++) {
      const gid = gids[i];
      const sx = i % cols;
      const sy = Math.floor(i / cols);
      tiles.push({ tileId: gid, layerId: this.activeLayerId ?? 0, x: sx, y: sy });

    }

    debugLog(`[STAMP] Built stamp with ${tiles.length} tiles, ${cols}x${rows} layout`);

    return {
      id: `multiselection-${Date.now()}`,
      name: 'MultiSelectStamp',
      width: cols,
      height: rows,
      tiles
    };
  }

  private placeMultiSelectionAt(gridX: number, gridY: number): void {
    const stamp = this.buildStampFromMultiSelection();
    if (!stamp) return;

    debugLog(`placeMultiSelectionAt: starting at gridX=${gridX} gridY=${gridY} with ${stamp.tiles.length} tiles`);

    // Place each tile relative to gridX/gridY
    for (const t of stamp.tiles) {
      const targetX = gridX + t.x;
      const targetY = gridY + t.y;
      if (targetX < 0 || targetY < 0 || targetX >= this.mapWidth || targetY >= this.mapHeight) {
        debugLog(`  [SKIP] tile at (${targetX}, ${targetY}) is out of bounds`);
        continue;
      }
      const index = targetY * this.mapWidth + targetX;
      const layer = this.tileLayers.find(l => l.id === (t.layerId || this.activeLayerId));
      if (layer) {
        const oldValue = layer.data[index];
        debugLog(`  [PLACE] layer=${layer.name} (${targetX},${targetY}) index=${index} oldValue=${oldValue} newValue=${t.tileId}`);
        
        // Remove any existing sprite/object at this position so the new stamp replaces it
        try {
          const existing = layer.data[index];
          if (existing && existing > 0) {
            debugLog(`    [REMOVE_OBJECT] removing sprite object at (${targetX}, ${targetY})`);
            this.removeSpriteObjectAt(layer.type, targetX, targetY);
          }
        } catch (e) { 
          console.error(`    [ERROR] failed to remove object:`, e);
          void e; 
        }

        layer.data[index] = t.tileId;
        debugLog(`    [VERIFY] after set: layer.data[${index}] = ${layer.data[index]}`);

        // Record which tileset (tab) this painted cell came from so tabs don't collide
        try {
          this.recordCellSlotKey(layer.type, index);
        } catch (_e) { void _e; }

        // Legacy map-object creation applies to event/enemy/npc layers only.
        // Object layer uses ObjectInstances and should not create placeholder map objects.
        try {
          if (layer.type === 'event' || layer.type === 'enemy' || layer.type === 'npc') {
            if (t.tileId > 0) {
              this.createObjectFromTile(targetX, targetY, layer.type, t.tileId);
            } else {
              this.removeObjectAtPosition(targetX, targetY);
            }
          }
        } catch (e) { void e; }
      }
    }

    this.saveState();
    this.draw();
  }

  public clearSelection(): void {
    this.selection.active = false;
    this.selection.tiles = [];
    this.draw();
  }

  public hasActiveSelection(): boolean {
    return this.selection.active && this.selection.tiles.length > 0;
  }

  public getSelection(): Array<{x: number, y: number, gid: number}> {
    return [...this.selection.tiles];
  }

  private isInSelection(x: number, y: number): boolean {
    if (!this.selection.active || this.selection.tiles.length === 0) {
      return true; // If no selection, all tiles are "in selection"
    }
    return this.selection.tiles.some(tile => tile.x === x && tile.y === y);
  }

  // Selection operations
  public selectAll(): void {
    const layer = this.tileLayers.find(l => l.id === this.activeLayerId);
    if (!layer) return;

    this.selection.tiles = [];
    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const index = y * this.mapWidth + x;
        const gid = layer.data[index];
        this.selection.tiles.push({x, y, gid});
      }
    }
    this.selection.active = true;
    this.draw();
  }

  public deleteSelection(): void {
    if (!this.selection.active || this.selection.tiles.length === 0) return;

    const layer = this.tileLayers.find(l => l.id === this.activeLayerId);
    if (!layer) return;

    this.saveState();
    
    // Clear all selected tiles
    this.selection.tiles.forEach(tile => {
      const index = tile.y * this.mapWidth + tile.x;
      layer.data[index] = 0;
      this.clearCellSlotKey(layer.type, index);
    });

    this.clearSelection();
    this.markAsChanged();
    this.draw();
  }

  public fillSelection(): void {
    if (!this.selection.active || this.selection.tiles.length === 0 || this.activeGid === 0) return;

    const layer = this.tileLayers.find(l => l.id === this.activeLayerId);
    if (!layer) return;

    this.saveState();
    
    // Fill all selected tiles with active GID
    this.selection.tiles.forEach(tile => {
      const index = tile.y * this.mapWidth + tile.x;
      layer.data[index] = this.activeGid;
      this.recordCellSlotKey(layer.type, index);
    });

    this.markAsChanged();
    this.draw();
  }

  // Bucket fill implementation using flood fill algorithm
  private bucketFill(layer: TileLayer, startX: number, startY: number, newValue: number): void {
    // `inSelection` is only asked about cells that are actually filled, so we can
    // collect the painted indices there and stamp the active slot on each of them.
    const filledIndices: number[] = [];
    fillLayerRegion(
      layer.data,
      this.mapWidth,
      this.mapHeight,
      startX,
      startY,
      newValue,
      (x, y) => {
        const inSelection = this.isInSelection(x, y);
        if (inSelection) filledIndices.push(y * this.mapWidth + x);
        return inSelection;
      },
    );
    for (const index of filledIndices) {
      if (newValue > 0) this.recordCellSlotKey(layer.type, index);
      else this.clearCellSlotKey(layer.type, index);
    }
  }

  // Selection algorithms
  private toggleSelectionCell(layer: TileLayer, x: number, y: number): void {
    if (x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight) return;

    const existingIndex = this.selection.tiles.findIndex((tile) => tile.x === x && tile.y === y);

    if (existingIndex >= 0) {
      this.selection.tiles.splice(existingIndex, 1);
    } else {
      const index = y * this.mapWidth + x;
      const gid = layer.data[index];
      this.selection.tiles.push({ x, y, gid });
    }

    this.selection.active = this.selection.tiles.length > 0;
  }

  private selectRectangular(layer: TileLayer, startX: number, startY: number, endX: number, endY: number): void {
    this.selection.tiles = [];
    
    const minX = Math.min(startX, endX);
    const maxX = Math.max(startX, endX);
    const minY = Math.min(startY, endY);
    const maxY = Math.max(startY, endY);

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (x >= 0 && x < this.mapWidth && y >= 0 && y < this.mapHeight) {
          const index = y * this.mapWidth + x;
          const gid = layer.data[index];
          this.selection.tiles.push({x, y, gid});
        }
      }
    }
    
    this.selection.active = true;
  }

  private selectMagicWand(layer: TileLayer, startX: number, startY: number): void {
    const targetGid = layer.data[startY * this.mapWidth + startX];
    this.selection.tiles = [];
    
    const stack: Array<{x: number, y: number}> = [{x: startX, y: startY}];
    const visited = new Set<number>();

    while (stack.length > 0) {
      const {x, y} = stack.pop()!;
      const index = y * this.mapWidth + x;

      if (x < 0 || x >= this.mapWidth || y < 0 || y >= this.mapHeight || visited.has(index)) {
        continue;
      }

      if (layer.data[index] !== targetGid) {
        continue;
      }

      visited.add(index);
      this.selection.tiles.push({x, y, gid: targetGid});

      stack.push({x: x + 1, y: y});
      stack.push({x: x - 1, y: y});
      stack.push({x: x, y: y + 1});
      stack.push({x: x, y: y - 1});
    }
    
    this.selection.active = true;
  }

  private selectSameTile(layer: TileLayer, startX: number, startY: number): void {
    const targetGid = layer.data[startY * this.mapWidth + startX];
    this.selection.tiles = [];

    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const index = y * this.mapWidth + x;
        if (layer.data[index] === targetGid) {
          this.selection.tiles.push({x, y, gid: targetGid});
        }
      }
    }
    
    this.selection.active = true;
  }

  private selectCircular(layer: TileLayer, centerX: number, centerY: number, endX: number, endY: number): void {
    this.selection.tiles = [];
    
    const radius = Math.sqrt(Math.pow(endX - centerX, 2) + Math.pow(endY - centerY, 2));

    for (let y = 0; y < this.mapHeight; y++) {
      for (let x = 0; x < this.mapWidth; x++) {
        const distance = Math.sqrt(Math.pow(x - centerX, 2) + Math.pow(y - centerY, 2));
        if (distance <= radius) {
          const index = y * this.mapWidth + x;
          const gid = layer.data[index];
          this.selection.tiles.push({x, y, gid});
        }
      }
    }
    
    this.selection.active = true;
  }

  // Shape drawing algorithms
  private drawRectangleShape(startX: number, startY: number, endX: number, endY: number): Array<{x: number, y: number}> {
    const points: Array<{x: number, y: number}> = [];
    
    const minX = Math.min(startX, endX);
    const maxX = Math.max(startX, endX);
    const minY = Math.min(startY, endY);
    const maxY = Math.max(startY, endY);

    // Draw rectangle outline
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        // Only draw the border of the rectangle
        if (x === minX || x === maxX || y === minY || y === maxY) {
          if (x >= 0 && x < this.mapWidth && y >= 0 && y < this.mapHeight) {
            points.push({x, y});
          }
        }
      }
    }
    
    return points;
  }

  private drawCircleShape(centerX: number, centerY: number, endX: number, endY: number): Array<{x: number, y: number}> {
    const points: Array<{x: number, y: number}> = [];
    const radius = Math.sqrt(Math.pow(endX - centerX, 2) + Math.pow(endY - centerY, 2));

    // Bresenham's circle algorithm adapted for outline
    for (let angle = 0; angle < 360; angle += 1) {
      const radians = (angle * Math.PI) / 180;
      const x = Math.round(centerX + radius * Math.cos(radians));
      const y = Math.round(centerY + radius * Math.sin(radians));
      
      if (x >= 0 && x < this.mapWidth && y >= 0 && y < this.mapHeight) {
        // Avoid duplicate points
        if (!points.some(p => p.x === x && p.y === y)) {
          points.push({x, y});
        }
      }
    }
    
    return points;
  }

  private drawLineShape(startX: number, startY: number, endX: number, endY: number): Array<{x: number, y: number}> {
    const points: Array<{x: number, y: number}> = [];

    // Bresenham's line algorithm
    const dx = Math.abs(endX - startX);
    const dy = Math.abs(endY - startY);
    const sx = startX < endX ? 1 : -1;
    const sy = startY < endY ? 1 : -1;
    let err = dx - dy;

    let x = startX;
    let y = startY;

    let finished = false;
    while (!finished) {
      if (x >= 0 && x < this.mapWidth && y >= 0 && y < this.mapHeight) {
        points.push({x, y});
      }

      if (x === endX && y === endY) {
        finished = true;
        continue;
      }

      const e2 = 2 * err;
      if (e2 > -dy) {
        err -= dy;
        x += sx;
      }
      if (e2 < dx) {
        err += dx;
        y += sy;
      }
    }

    return points;
  }

  private resolveInternalAssetPath(fileName: string): string {
    if (typeof window === 'undefined') {
      return fileName;
    }

    try {
      const url = new URL(fileName, window.location.href);
      return url.toString();
    } catch {
      return fileName;
    }
  }

  private normalizePath(input: string): string {
    return input.replace(/\\/g, '/');
  }

  private normalizeTilesetKey(key: string | null | undefined): string | null {
    if (!key) return null;

    let normalized = this.normalizePath(key).trim();
    if (!normalized) return null;

    // Use basename to avoid path prefix differences.
    if (normalized.includes('/')) {
      normalized = normalized.split('/').pop() || normalized;
    }

    // Strip repeated tab prefixes (legacy/rehydrated keys can accumulate these).
    const uniqueKeyPattern = /^[a-zA-Z]+_tab\d+_/;
    while (uniqueKeyPattern.test(normalized)) {
      normalized = normalized.replace(uniqueKeyPattern, '');
    }

    return normalized || null;
  }

  private registerTilesetOffsetAliases(offsets: Map<string, number>, fileName: string, offset: number): void {
    if (!offsets.has(fileName)) {
      offsets.set(fileName, offset);
    }

    const normalized = this.normalizeTilesetKey(fileName);
    if (normalized && !offsets.has(normalized)) {
      offsets.set(normalized, offset);
    }
  }

  private resolveTilesetOffset(offsets: Map<string, number>, rawKey: string | null | undefined): number | undefined {
    if (!rawKey) return undefined;

    const direct = offsets.get(rawKey);
    if (typeof direct === 'number') return direct;

    const normalized = this.normalizeTilesetKey(rawKey);
    if (!normalized) return undefined;

    return offsets.get(normalized);
  }

  private isInternalTilesetFile(fileName: string | null | undefined): boolean {
    return !!fileName && INTERNAL_TILESET_FILENAMES.has(fileName.toLowerCase());
  }

  private extractFileSourcePath(file: File): string | null {
    const candidate = (file as File & { path?: string }).path;
    if (candidate && typeof candidate === 'string') {
      return this.normalizePath(candidate);
    }
    // Electron 32+ removed File.path; ask the preload bridge instead.
    try {
      const api = (window as unknown as { electronAPI?: { getPathForFile?: (f: File) => string | null } }).electronAPI;
      const real = api?.getPathForFile?.(file);
      if (real) return this.normalizePath(real);
    } catch {
      // fall through to the file name
    }
    if (file.name) {
      return file.name;
    }
    return null;
  }

  // Layer-specific tileset management - now scoped per active tab
  public setLayerTileset(layerType: string, file: File, options?: { skipApply?: boolean }): void {
    setLayerTileset(this as unknown as PaletteTabsHost, layerType, file, options);
  }

  public getCurrentLayerType(): string | null {
    const activeLayer = this.tileLayers.find(l => l.id === this.activeLayerId);
    return activeLayer ? activeLayer.type : null;
  }

  public hasLayerTileset(layerType: string): boolean {
    return hasLayerTileset(this as unknown as PaletteTabsHost, layerType);
  }

  public getLayerTilesetImage(layerType: string): HTMLImageElement | null {
    return getLayerTilesetImage(this as unknown as PaletteTabsHost, layerType);
  }

  // Tab management API
  public createLayerTab(layerType: string, name?: string): number {
    return createLayerTab(this as unknown as PaletteTabsHost, layerType, name);
  }

  public getLayerTabs(layerType: string) {
    return getLayerTabs(this as unknown as PaletteTabsHost, layerType);
  }

  public setActiveLayerTab(layerType: string, tabId: number): void {
    setActiveLayerTab(this as unknown as PaletteTabsHost, layerType, tabId);
    this.bumpContentVersion();
  }

  public importBrushImageToLayerTab(
    layerType: string,
    tabId: number,
    file: File,
    projectPath?: string,
    overrideSensitivity?: number,
    forceIsometric?: boolean,
    _manualTileWidth?: number,
    _manualTileHeight?: number,
    forceGridSlicing?: boolean,
    defTiles?: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>
  ): Promise<void> {
    return importBrushImageToLayerTab(this as unknown as PaletteTabsHost, layerType, tabId, file, projectPath, overrideSensitivity, forceIsometric, _manualTileWidth, _manualTileHeight, forceGridSlicing, defTiles);
  }

  /**
   * Read the Flare tilesetdefs file that belongs to an imported image, if one
   * exists, and return its tiles keyed by their Flare tile ids.
   */
  private async loadTilesetDefTiles(file: File): Promise<Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }> | null> {
    try {
      const api = (window as unknown as { electronAPI?: { findTilesetDef?: (p: string) => Promise<{ path: string; text: string } | null> } }).electronAPI;
      const sourcePath = this.extractFileSourcePath(file);
      if (!api?.findTilesetDef || !sourcePath || !/[\\/]/.test(sourcePath)) return null;
      const found = await api.findTilesetDef(sourcePath);
      if (!found?.text) return null;
      const tiles = parseTilesetDefTiles(found.text);
      if (tiles.size > 0) {
        debugLog(`Loaded ${tiles.size} tiles from ${found.path}`);
      }
      return tiles.size > 0 ? tiles : null;
    } catch (err) {
      console.warn('Could not read tileset definition:', err);
      return null;
    }
  }

  public removeLayerTab(layerType: string, tabId: number): void {
    removeLayerTab(this as unknown as PaletteTabsHost, layerType, tabId);
  }

  public getActiveLayerTabId(layerType: string): number | null {
    return getActiveLayerTabId(this as unknown as PaletteTabsHost, layerType);
  }

  public updateCurrentTileset(layerType: string): void {
    updateCurrentTileset(this as unknown as PaletteTabsHost, layerType);
  }

  private clearTilePalette(): void {
    clearTilePalette(this as unknown as PaletteTabsHost);
  }

  public clearLayer(): void {
    if (this.activeLayerId !== null) {
      const layer = this.tileLayers.find(l => l.id === this.activeLayerId);
      if (layer) {
        this.saveState();
        layer.data.fill(0);
        
        // Also remove all sprite objects for this layer to ensure a clean clear
        const spriteObjects = this.placedSpriteObjects.get(layer.type);
        if (spriteObjects) {
          spriteObjects.length = 0; // Clear the array
        }

        const instanceIds = this.getObjectInstancesByLayer(layer.id.toString()).map(inst => inst.id);
        for (const id of instanceIds) {
          this.removeObjectInstance(id);
        }
        
        this.markAsChanged();
      }
    }
    this.draw();
  }

  public removeLayerTileset(): void {
    removeLayerTileset(this as unknown as PaletteTabsHost);
  }

  // Flare export system
  public exportFlareMap(): void {
    if (!this.tilesetImage || !this.tilesetFileName) {
      alert('Please load a tileset first before exporting.');
      return;
    }

    // Generate both the map TXT and tilesetdefs.txt with enhanced Flare compatibility
    const mapTxt = this.generateFlareMapTxt();
    const tilesetDef = this.generateFlareTilesetDef();

    // Create and download map.txt
    this.downloadFile(mapTxt, 'map.txt', 'text/plain');
    
    // Create and download tilesetdefs/tileset.txt
    this.downloadFile(tilesetDef, 'tileset.txt', 'text/plain');
    
    debugLog('Flare-compatible map exported successfully!');
    debugLog('📁 Files exported:');
    debugLog('  • map.txt (place in maps/ folder)');
    debugLog('  • tileset.txt (place in tilesetdefs/ folder)');
    debugLog('🎮 Format: Fully compatible with Flare Engine');
    
    // Log global tileset mapping for debugging
    this.logGlobalTilesetMapping();
  }

  // Debug helper: Log the global tileset mapping
  private logGlobalTilesetMapping(): void {
    debugLog('??? Global Tileset Mapping:');
    const globalTilesets = this.collectGlobalTilesets();
    for (const tileset of globalTilesets) {
      const endOffset = tileset.offset + tileset.count - 1;
      debugLog(`  ${tileset.fileName} (${tileset.layerType}): IDs ${tileset.offset}-${endOffset} (${tileset.count} tiles)`);
    }
  }

  // Silent auto-save export (no alerts, no downloads)
  public autoSaveExport(): boolean {
    // Crash backup is allowed without a tileset or painted tiles (objects, NPC, events, hero).
    if (this.crashBackupPaused) return false;
    if (!this.currentProjectPath) return false;
    try {
      this.saveToLocalStorage();
      return true;
    } catch (_error) {
      void _error;
      return false;
    }
  }

  private assignTilesetOffsets(tilesets: GlobalTilesetInfo[]): void {
    // Calculate cumulative offsets for each tileset.
    // Offset starts at 1 (0 is reserved for empty/no-tile), and each tileset
    // gets offset = cumulative count
    const offsets = assignExportOffsets(tilesets);
    tilesets.forEach((tileset, i) => { tileset.offset = offsets[i]; });
  }

  /** Tab whose tileset is this entry (same object or same file name) on the layer. */
  private findTabForTileset(layerType: string, fileName: string | null | undefined) {
    if (!fileName) return undefined;
    const norm = this.normalizeTilesetKey(fileName);
    return (this.layerTabs.get(layerType) || []).find(t => t.tileset?.fileName && (t.tileset.fileName === fileName || this.normalizeTilesetKey(t.tileset.fileName) === norm));
  }

  private defIdsForTileset(layerType: string, tileset: LayerTilesetEntry): number[] | null {
    if (tileset.tileSource !== 'def') return null;
    const tab = this.findTabForTileset(layerType, tileset.fileName);
    const tiles = tab?.detectedTiles ?? this.layerTileData.get(layerType);
    return tiles && tiles.size > 0 ? [...tiles.keys()].sort((a, b) => a - b) : null;
  }

  private collectGlobalTilesets(): GlobalTilesetInfo[] {
    const results: GlobalTilesetInfo[] = [];
    const added = new Set<string>();

    const pushTileset = (entry: {
      layerType: string;
      fileName: string | null;
      count: number;
      columns: number;
      rows: number;
      tileWidth: number;
      tileHeight: number;
      spacing: number;
      margin: number;
      sourcePath: string | null;
      image: HTMLImageElement | null;
      defIds?: number[] | null;
    }) => {
      if (!entry.fileName) {
        return;
      }

      if (this.isInternalTilesetFile(entry.fileName)) {
        return;
      }
      const uniqueKey = `${entry.fileName}:${entry.sourcePath ?? ''}`;
      if (added.has(uniqueKey)) {
        return;
      }
      const columns = Math.max(1, entry.columns);
      const rows = Math.max(1, entry.rows);
      const count = Math.max(1, entry.count);
      const tileWidth = Math.max(1, entry.tileWidth || this.tileSizeX);
      const tileHeight = Math.max(1, entry.tileHeight || this.tileSizeY);
      const spacing = entry.spacing ?? 0;
      const margin = entry.margin ?? 0;

      results.push({
        id: uniqueKey || entry.fileName,
        layerType: entry.layerType,
        fileName: entry.fileName,
        count,
        columns,
        rows,
        tileWidth,
        tileHeight,
        spacing,
        margin,
        sourcePath: entry.sourcePath,
        image: entry.image,
        offset: 0,
        defIds: entry.defIds ?? null
      });

      added.add(uniqueKey);
    };

    if (this.tilesetFileName && this.tileCount > 0 && !this.isInternalTilesetFile(this.tilesetFileName)) {
      const columns = this.tilesetColumns || (this.tilesetImage ? Math.max(1, Math.floor(this.tilesetImage.width / this.tileSizeX)) : 1);
      const rows = this.tilesetRows || (this.tilesetImage ? Math.max(1, Math.floor(this.tilesetImage.height / this.tileSizeY)) : 1);
      const tileWidth = this.tilesetTileWidth ?? (this.tilesetImage ? Math.round(this.tilesetImage.width / Math.max(columns, 1)) : this.tileSizeX);
      const tileHeight = this.tilesetTileHeight ?? (this.tilesetImage ? Math.round(this.tilesetImage.height / Math.max(rows, 1)) : this.tileSizeY);
      const count = Math.max(1, this.tileCount);
      pushTileset({
        layerType: 'main',
        fileName: this.tilesetFileName,
        count,
        columns,
        rows,
        tileWidth,
        tileHeight,
        spacing: this.tilesetSpacing ?? 0,
        margin: this.tilesetMargin ?? 0,
        sourcePath: this.tilesetSourcePath,
        image: this.tilesetImage
      });
    }

    for (const [layerType, tileset] of this.layerTilesets.entries()) {
      if (!tileset.fileName || this.isInternalTilesetFile(tileset.fileName)) {
        continue;
      }
      const columns = tileset.columns ?? (tileset.image ? Math.max(1, Math.floor(tileset.image.width / this.tileSizeX)) : 1);
      const rows = tileset.rows ?? (tileset.image ? Math.max(1, Math.floor(tileset.image.height / this.tileSizeY)) : 1);
      const count = tileset.count ?? Math.max(1, columns * rows);
      const tileWidth = tileset.tileWidth ?? (tileset.image ? Math.round(tileset.image.width / Math.max(columns, 1)) : this.tileSizeX);
      const tileHeight = tileset.tileHeight ?? (tileset.image ? Math.round(tileset.image.height / Math.max(rows, 1)) : this.tileSizeY);
      pushTileset({
        layerType,
        fileName: tileset.fileName,
        count,
        columns,
        rows,
        tileWidth,
        tileHeight,
        spacing: tileset.spacing ?? 0,
        margin: tileset.margin ?? 0,
        sourcePath: tileset.sourcePath ?? null,
        image: tileset.image ?? null,
        defIds: this.defIdsForTileset(layerType, tileset)
      });
    }

    // Every slot's tileset, not just the active one per layer, so painted cells
    // from other slots resolve to their own ids on export.
    for (const [layerType, tabs] of this.layerTabs.entries()) {
      for (const tab of tabs) {
        const ts = tab.tileset;
        if (!ts || !ts.fileName || this.isInternalTilesetFile(ts.fileName)) continue;
        const columns = ts.columns || (ts.image ? Math.max(1, Math.floor(ts.image.width / this.tileSizeX)) : 1);
        const rows = ts.rows || (ts.image ? Math.max(1, Math.floor(ts.image.height / this.tileSizeY)) : 1);
        pushTileset({
          layerType,
          fileName: ts.fileName,
          count: ts.count || Math.max(1, columns * rows),
          columns,
          rows,
          tileWidth: ts.tileWidth ?? this.tileSizeX,
          tileHeight: ts.tileHeight ?? this.tileSizeY,
          spacing: ts.spacing ?? 0,
          margin: ts.margin ?? 0,
          sourcePath: ts.sourcePath ?? null,
          image: ts.image ?? null,
          defIds: ts.tileSource === 'def' && tab.detectedTiles ? [...tab.detectedTiles.keys()].sort((x, y) => x - y) : null
        });
      }
    }

    const layerPriority: Record<string, number> = {
      collision: 0,
      main: 1,
      background: 2,
      object: 3,
      event: 4,
      enemy: 5,
      npc: 6
    };

    results.sort((a, b) => {
      const pa = layerPriority[a.layerType] ?? 99;
      const pb = layerPriority[b.layerType] ?? 99;
      if (pa !== pb) return pa - pb;
      const fa = (a.fileName || '').toLowerCase();
      const fb = (b.fileName || '').toLowerCase();
      if (fa < fb) return -1;
      if (fa > fb) return 1;
      return 0;
    });

    this.assignTilesetOffsets(results);
    return results;
  }

  private resolveTilesetExportPath(info: GlobalTilesetInfo, overrides?: Record<string, string>): string {
    const candidates: string[] = [];
    if (info.id) candidates.push(info.id);
    if (info.sourcePath) candidates.push(info.sourcePath);
    if (info.fileName) candidates.push(info.fileName);

    if (overrides) {
      for (const candidate of candidates) {
        if (candidate && overrides[candidate]) {
          return this.normalizePath(overrides[candidate]);
        }
      }
    }

    if (info.sourcePath) {
      const normalized = this.normalizePath(info.sourcePath);
      if (/[/\\]/.test(normalized)) {
        return normalized;
      }
    }

    if (info.fileName) {
      return `images/tilesets/${info.fileName}`;
    }

    return 'tileset.png';
  }

  private getGidFromAssetRecordId(assetRecordId: string): number {
    const match = /^asset_(\d+)(?:_\d+)?$/.exec(assetRecordId || '');
    if (!match) return 0;
    const gid = parseInt(match[1], 10);
    return Number.isFinite(gid) && gid > 0 ? gid : 0;
  }

  private resolveLocalGidFromAssetRecord(asset: AssetRecord | undefined, layerType: string, tilesetKey: string | null): number {
    if (!asset) return 0;

    // Prefer the detected-tiles mapping of the slot the asset was painted from.
    const tabs = this.layerTabs.get(layerType) || [];
    const activeTabId = this.layerActiveTabId.get(layerType);
    const activeTab = tabs.find(t => t.id === activeTabId);
    const assetTilesetKey = tilesetKey
      ?? asset.tilesetKey
      ?? this.inferTilesetKeyFromAssetProfileId(asset.profileId, layerType);
    const assetTab = this.findTabForCellKey(tabs, assetTilesetKey);
    const detected = assetTab?.detectedTiles ?? activeTab?.detectedTiles;
    if (detected && detected.size > 0) {
      for (const [gid, data] of detected.entries()) {
        if (
          data.sourceX === asset.sourceX &&
          data.sourceY === asset.sourceY &&
          data.width === asset.width &&
          data.height === asset.height
        ) {
          return gid;
        }
      }
    }

    // Fallback to grid-based gid computed from source position for this tileset.
    const targetTileset =
      (assetTilesetKey ? tabs.find(t => t.tileset?.fileName === assetTilesetKey)?.tileset : undefined)
      || activeTab?.tileset
      || this.layerTilesets.get(layerType)
      || this.getLayerTilesetOrFallback(layerType);

    if (targetTileset) {
      const tileW = (typeof targetTileset.tileWidth === 'number' && targetTileset.tileWidth > 0)
        ? targetTileset.tileWidth
        : this.tileSizeX;
      const tileH = (typeof targetTileset.tileHeight === 'number' && targetTileset.tileHeight > 0)
        ? targetTileset.tileHeight
        : this.tileSizeY;
      const cols = (typeof targetTileset.columns === 'number' && targetTileset.columns > 0)
        ? targetTileset.columns
        : Math.max(1, Math.floor((targetTileset.image?.width || this.tileSizeX) / Math.max(1, tileW)));

      const col = Math.floor(asset.sourceX / Math.max(1, tileW));
      const row = Math.floor(asset.sourceY / Math.max(1, tileH));
      if (col >= 0 && row >= 0) {
        const gid = row * cols + col + 1;
        if (gid > 0) return gid;
      }
    }

    // Last resort: legacy id-based mapping.
    return this.getGidFromAssetRecordId(asset.id);
  }

  private inferTilesetKeyFromAssetProfileId(profileId: string | undefined, layerType: string): string | null {
    if (profileId && profileId.startsWith('profile_')) {
      const key = profileId.slice('profile_'.length).trim();
      if (key) return key;
    }
    if (profileId && profileId.startsWith('legacy_')) {
      const key = profileId.slice('legacy_'.length).trim();
      if (key) return key;
    }
    const fallback = this.getLayerTilesetOrFallback(layerType);
    return fallback?.fileName ?? null;
  }

  private findTabForCellKey<T extends { tileset?: { fileName?: string | null } | null }>(tabs: T[], key: string | null): T | undefined {
    return findSlotForCellKey(tabs, key, k => this.normalizeTilesetKey(k));
  }

  /**
   * Tileset file name of the currently active slot for a layer.
   * Painted cells store this so switching slots never repaints them.
   */
  public getActiveSlotTilesetKey(layerType: string): string | null {
    const tabs = this.layerTabs.get(layerType) || [];
    const activeTabId = this.layerActiveTabId.get(layerType);
    const activeTab = tabs.find(t => t.id === activeTabId);
    const tabKey = activeTab?.tileset?.fileName ?? null;
    if (tabKey) return tabKey;
    return this.layerTilesets.get(layerType)?.fileName ?? this.tilesetFileName ?? null;
  }

  /** Remember which slot a painted cell came from. */
  public recordCellSlotKey(layerType: string, index: number): void {
    this.writeCellSlotKey(layerType, index, this.getActiveSlotTilesetKey(layerType));
  }

  /** Forget the slot of a cell that was erased. */
  public clearCellSlotKey(layerType: string, index: number): void {
    this.writeCellSlotKey(layerType, index, null);
  }

  private writeCellSlotKey(layerType: string, index: number, key: string | null): void {
    try {
      const size = this.mapWidth * this.mapHeight;
      if (index < 0 || index >= size) return;
      let arr = this.layerCellTilesetKey.get(layerType);
      if (!arr || arr.length !== size) {
        arr = new Array(size).fill(null);
        this.layerCellTilesetKey.set(layerType, arr);
      }
      arr[index] = key;
    } catch (_e) { void _e; }
  }

  /** Merge legacy per-slot data arrays (pre shared-grid format) into the layer grid. */
  private migrateLegacySlotData(): void {
    const size = this.mapWidth * this.mapHeight;
    for (const [layerType, tabs] of this.layerTabs.entries()) {
      const layer = this.tileLayers.find(l => l.type === layerType);
      if (!layer || !tabs || tabs.length === 0) continue;
      let keys = this.layerCellTilesetKey.get(layerType);
      if (!keys || keys.length !== size) { keys = new Array(size).fill(null); this.layerCellTilesetKey.set(layerType, keys); }
      mergeLegacySlotData(layer.data, keys, tabs as unknown as SlotLike[], this.layerActiveTabId.get(layerType));
    }
  }

  private buildObjectLayerExportState(layer: TileLayer): { data: number[]; cellTilesetKeys: Array<string | null> } {
    const data = [...layer.data];
    const size = this.mapWidth * this.mapHeight;
    const existingKeys = this.layerCellTilesetKey.get(layer.type);
    const cellTilesetKeys: Array<string | null> = existingKeys ? [...existingKeys] : new Array(size).fill(null);

    const objectInstances = this.getObjectInstancesByLayer(layer.id.toString());
    for (const instance of objectInstances) {
      if (instance.gridX < 0 || instance.gridY < 0 || instance.gridX >= this.mapWidth || instance.gridY >= this.mapHeight) {
        continue;
      }

      const asset = this.getAssetRecord(instance.assetRecordId);
      const tilesetKey = asset?.tilesetKey ?? this.inferTilesetKeyFromAssetProfileId(asset?.profileId, layer.type);
      const localGid = this.resolveLocalGidFromAssetRecord(asset, layer.type, tilesetKey);
      if (localGid <= 0) {
        continue;
      }

      const index = instance.gridY * this.mapWidth + instance.gridX;
      data[index] = localGid;

      if (tilesetKey) {
        cellTilesetKeys[index] = tilesetKey;
      }
    }

    // Backward compatibility for projects that still use legacy sprite objects.
    if (objectInstances.length === 0) {
      const legacyObjects = this.placedSpriteObjects.get(layer.type) || [];
      for (const legacy of legacyObjects) {
        if (legacy.anchorX < 0 || legacy.anchorY < 0 || legacy.anchorX >= this.mapWidth || legacy.anchorY >= this.mapHeight) {
          continue;
        }
        if (legacy.gid <= 0) {
          continue;
        }

        const index = legacy.anchorY * this.mapWidth + legacy.anchorX;
        data[index] = legacy.gid;
        if (legacy.tilesetKey) {
          cellTilesetKeys[index] = legacy.tilesetKey;
        }
      }
    }

    return { data, cellTilesetKeys };
  }

  private isFlareTileLayer(type: string): boolean {
    return !isEditorOnlyLayerType(type);
  }

  private layerRowsForExport(layer: TileLayer): number[][] {
    const globalTilesets = this.collectGlobalTilesets();
    const mapTilesets = globalTilesets.filter(t => t.fileName && !this.isInternalTilesetFile(t.fileName));
    this.assignTilesetOffsets(mapTilesets);
    const tilesetOffsets = new Map<string, number>();
    const tilesetLayerByKey = new Map<string, string>();
    for (const tileset of mapTilesets) {
      if (!tileset.fileName) continue;
      this.registerTilesetOffsetAliases(tilesetOffsets, tileset.fileName, tileset.offset);
      tilesetLayerByKey.set(tileset.fileName, tileset.layerType);
      const normalizedKey = this.normalizeTilesetKey(tileset.fileName);
      if (normalizedKey) tilesetLayerByKey.set(normalizedKey, tileset.layerType);
    }

    const layerType = layer.type;
    const layerTileset = this.getLayerTilesetOrFallback(layerType);
    const isCollisionLayer = layerType === COLLISION_LAYER_TYPE;
    let exportLayerData = layer.data;
    let exportCellTilesetKeys = this.layerCellTilesetKey.get(layerType);
    if (layerType === 'object') {
      const objectExportState = this.buildObjectLayerExportState(layer);
      exportLayerData = objectExportState.data;
      exportCellTilesetKeys = objectExportState.cellTilesetKeys;
    }

    const snapshot = this.importedTileSnapshots.get(layerType);
    const rows: number[][] = [];
    for (let y = 0; y < this.mapHeight; y++) {
      const row: number[] = [];
      for (let x = 0; x < this.mapWidth; x++) {
        const index = y * this.mapWidth + x;
        const localTileId = exportLayerData[index] || 0;
        if (snapshot && snapshot.length === exportLayerData.length && snapshot[index] === localTileId) {
          row.push(localTileId);
          continue;
        }
        let globalTileId = 0;
        if (localTileId > 0) {
          const cellTilesetKey = exportCellTilesetKeys ? exportCellTilesetKeys[index] : (layerTileset ? layerTileset.fileName ?? null : null);
          let effectiveTilesetKey = cellTilesetKey;
          if (!isCollisionLayer && effectiveTilesetKey) {
            const normalizedCellKey = this.normalizeTilesetKey(effectiveTilesetKey);
            const resolvedCellLayerType = tilesetLayerByKey.get(effectiveTilesetKey)
              || (normalizedCellKey ? tilesetLayerByKey.get(normalizedCellKey) : undefined)
              || null;
            if (resolvedCellLayerType && slotGroup(resolvedCellLayerType) !== slotGroup(layerType) && layerTileset?.fileName) {
              effectiveTilesetKey = layerTileset.fileName;
            }
          }
          let tilesetOffset: number | undefined;
          if (!isCollisionLayer && effectiveTilesetKey) {
            tilesetOffset = this.resolveTilesetOffset(tilesetOffsets, effectiveTilesetKey);
          }
          if (!isCollisionLayer && tilesetOffset === undefined && layerTileset?.fileName) {
            tilesetOffset = this.resolveTilesetOffset(tilesetOffsets, layerTileset.fileName);
          }
          if (tilesetOffset !== undefined && tilesetOffset >= 1) globalTileId = tilesetOffset + (localTileId - 1);
          else globalTileId = localTileId;
        }
        row.push(globalTileId);
      }
      rows.push(row);
    }
    return rows;
  }

  private eventRecord(event: MapObject): Record<string, unknown> {
    const record: Record<string, unknown> = { ...(event.properties || {}) };
    if (!record.activate) record.activate = event.activate || 'on_trigger';
    if (!record.location && event.x >= 0 && event.y >= 0) {
      record.location = `${event.x},${event.y},${event.width},${event.height}`;
    }
    if (!record.hotspot && event.hotspot) record.hotspot = event.hotspot;
    const tooltip = record.tooltip || event.tooltip;
    if (!record.tooltip && event.name && event.name !== 'Event' && !String(event.name).startsWith('event_')) {
      record.tooltip = event.name;
    }
    if (tooltip && String(tooltip).trim().toLowerCase() === 'event') delete record.tooltip;
    if (record.repeat == null && event.repeat !== undefined) record.repeat = event.repeat ? 'true' : 'false';
    if (!record.intermap && event.intermap) record.intermap = event.intermap;
    if (!record.soundfx && event.soundfx) record.soundfx = event.soundfx;
    if (!record.mapmod && event.mapmod) record.mapmod = event.mapmod;
    if (!record.loot && event.loot) record.loot = event.loot;
    delete record._description;
    delete record.type;
    const script = normalizeEventScriptPath(record.script);
    if (script) {
      record.script = script;
      const keep: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(record)) {
        if ((EVENT_INSTANCE_KEY_SET.has(key) || key === '__studioUnknownKeys') && value != null && value !== '') keep[key] = value;
      }
      return keep;
    }
    return record;
  }

  private enemyRecord(enemy: MapObject): Record<string, unknown> {
    const record: Record<string, unknown> = { ...(enemy.properties || {}) };
    // map_level is the per-placement override; level stays the preset's base level.
    const rawMapLevel = record.map_level;
    const instanceLevel = rawMapLevel != null && String(rawMapLevel).trim() !== '' ? rawMapLevel : record.level;
    delete record.map_level;
    delete record.level;
    applyExportLocation(record, enemy);
    const rawCategory = (record.category != null && String(record.category).trim() !== ''
      ? String(record.category)
      : String(enemy.category || '')).split(/[,\n]/)[0].trim();
    const groupCategory = rawCategory || enemyCategoryForObject(enemy);
    if (groupCategory) record.category = groupCategory;
    else delete record.category;
    const groupLevel =
      instanceLevel != null && String(instanceLevel).trim() !== ''
        ? String(instanceLevel).trim()
        : enemy.level != null
          ? String(enemy.level)
          : '';
    if (groupLevel) record.level = groupLevel;
    const groupNumber =
      (record.number != null && String(record.number).trim() !== '' ? String(record.number).trim() : '') ||
      (enemy.number != null ? String(enemy.number) : '');
    if (groupNumber) record.number = groupNumber;
    else delete record.number;
    if (enemy.wander_radius !== undefined) record.wander_radius = String(enemy.wander_radius);
    delete record.type;
    return record;
  }

  private npcRecord(npc: MapObject): Record<string, unknown> {
    const record: Record<string, unknown> = { ...(npc.properties || {}) };
    // On a map placement, direction is the engine's facing key. Older Studio
    // projects stored the same value in map_direction/spawn_direction.
    const mapDirection =
      record.direction != null && record.direction !== '' ? record.direction :
      record.map_direction != null && record.map_direction !== '' ? record.map_direction :
      record.spawn_direction != null && record.spawn_direction !== '' ? record.spawn_direction : null;
    delete record.map_direction;
    delete record.spawn_direction;
    if (mapDirection != null) record.direction = mapDirection;
    else delete record.direction;
    // Studio keeps one waypoint per line; Flare reads "x1,y1,x2,y2" from a single line.
    if (typeof record.waypoints === 'string' && record.waypoints) {
      record.waypoints = record.waypoints
        .split('\n')
        .map(part => part.trim())
        .filter(Boolean)
        .join(',');
    }
    applyExportLocation(record, npc);
    const named = npc.properties?.npcFilename;
    const imported = npc.properties?.filename;
    const filename = typeof named === 'string' && named.trim()
      ? named
      : typeof imported === 'string' && imported.trim()
        ? imported
        : `npcs/${slugFileName(npc.name || `npc_${npc.id}`)}.txt`;
    record.filename = filename;
    delete record.type;
    delete record.npcFilename;
    return record;
  }

  public loadFlareMapTxt(txt: string): void {
    const instanceMeta = readStudioInstanceMeta(txt);
    this.mapLoadToken++;
    this.bumpContentVersion();
    const map = importMapText(txt) as {
      width?: number;
      height?: number;
      title?: string;
      music?: string;
      tileset?: string;
      heroX?: number;
      heroY?: number;
      backgroundColor?: string;
      parallax?: string;
      fogofwar?: string;
      save_fogofwar?: string;
      procgen_type?: string;
      procgen_unique_status?: string;
      procgen_reset_status?: string;
      tilewidth?: number | string;
      tileheight?: number | string;
      orientation?: string;
      layers?: Array<{ type?: string; rows?: number[][] }>;
      tilesetImages?: Array<{ file?: string; tileWidth?: number; tileHeight?: number; spacing?: number; margin?: number }>;
      events?: Array<Record<string, string | string[]>>;
      enemies?: Array<Record<string, string>>;
      npcs?: Array<Record<string, string>>;
    };
    const width = Math.max(1, Math.floor(Number(map.width) || 1));
    const height = Math.max(1, Math.floor(Number(map.height) || 1));
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width > 4096 ||
      height > 4096 ||
      width * height > 1024 * 1024
    ) {
      throw new Error(`Map dimensions ${width}x${height} exceed the supported limit.`);
    }
    this.resizeMap(width, height);
    if (map.title) this.setMapName(map.title);
    this.mapMusic = typeof map.music === 'string' ? map.music : '';
    this.setHeroPosition(Number(map.heroX) || 0, Number(map.heroY) || 0);
    this.setMapPresentation({
      backgroundColor: typeof map.backgroundColor === 'string' ? map.backgroundColor : '',
      parallax: typeof map.parallax === 'string' ? map.parallax : '',
      fogofwar: map.fogofwar != null ? String(map.fogofwar) : '',
      save_fogofwar: map.save_fogofwar != null ? String(map.save_fogofwar) : '',
      procgen_type: typeof map.procgen_type === 'string' ? map.procgen_type : '',
      procgen_unique_status: typeof map.procgen_unique_status === 'string' ? map.procgen_unique_status : '',
      procgen_reset_status: typeof map.procgen_reset_status === 'string' ? map.procgen_reset_status : '',
    });
    this.setMapHeaderTileMetrics({
      tilewidth: map.tilewidth,
      tileheight: map.tileheight,
      orientation: typeof map.orientation === 'string' ? map.orientation : undefined,
    });
    this.importedTileSnapshots.clear();
    const pseudoLayers = this.tileLayers.filter(entry => !this.isFlareTileLayer(entry.type));
    const importedLayers: TileLayer[] = [];
    const importedByType = new Map<string, TileLayer>();
    const collisionTileset = this.layerTilesets.get(COLLISION_LAYER_TYPE);
    this.pendingImportedMapTileset = typeof map.tileset === 'string' && map.tileset.trim()
      ? map.tileset.trim()
      : null;
    this.pendingImportedTilesets = Array.isArray(map.tilesetImages)
      ? map.tilesetImages
        .filter(entry => !!entry?.file)
        .map(entry => ({
          file: String(entry.file),
          tileWidth: Number(entry.tileWidth) || undefined,
          tileHeight: Number(entry.tileHeight) || undefined,
          spacing: Number(entry.spacing) || 0,
          margin: Number(entry.margin) || 0,
        }))
      : [];

    for (const layer of map.layers || []) {
      const type = layer.type || 'layer';
      if (!this.isFlareTileLayer(type)) continue;
      const flat = new Array(this.mapWidth * this.mapHeight).fill(0);
      (layer.rows || []).forEach((row, y) => {
        if (y >= this.mapHeight) return;
        row.forEach((cell, x) => {
          if (x >= this.mapWidth) return;
          flat[y * this.mapWidth + x] = cell;
        });
      });
      const duplicate = importedByType.get(type);
      if (duplicate) {
        duplicate.data = flat.slice();
        this.importedTileSnapshots.set(type, flat.slice());
        continue;
      }
      const target: TileLayer = {
        id: this.nextLayerId++,
        name: type,
        type,
        data: flat.slice(),
        visible: true,
        transparency: 1,
      };
      importedByType.set(type, target);
      importedLayers.push(target);
      this.importedTileSnapshots.set(type, flat.slice());
    }

    // The engine appends an empty collision layer when a map has none.
    if (!importedByType.has(COLLISION_LAYER_TYPE)) {
      const target: TileLayer = {
        id: this.nextLayerId++,
        name: COLLISION_LAYER_TYPE,
        type: COLLISION_LAYER_TYPE,
        data: new Array(this.mapWidth * this.mapHeight).fill(0),
        visible: true,
        transparency: 1,
      };
      importedByType.set(COLLISION_LAYER_TYPE, target);
      importedLayers.push(target);
      this.importedTileSnapshots.set(COLLISION_LAYER_TYPE, target.data.slice());
    }

    // Keep the authored flare layer order verbatim. Editor-only layers stay around for the UI,
    // but stale map layers from a previously open map must not leak into this one.
    this.tileLayers = [...pseudoLayers, ...importedLayers];
    this.layerTabs.clear();
    this.layerActiveTabId.clear();
    this.layerTilesets.clear();
    this.layerTileData.clear();
    this.layerActiveGid.clear();
    this.layerCellTilesetKey.clear();
    this.detectedTileData.clear();
    if (collisionTileset) this.layerTilesets.set(COLLISION_LAYER_TYPE, collisionTileset);
    else this.loadDefaultCollisionTileset();

    for (const layer of importedLayers) {
      this.layerCellTilesetKey.set(layer.type, new Array(this.mapWidth * this.mapHeight).fill(null));
      if (layer.type === COLLISION_LAYER_TYPE) continue;
      const sharesBackgroundSlot = layer.type === 'background' || layer.type === 'object';
      const hasTabs = sharesBackgroundSlot ? this.layerTabs.has('background') : this.layerTabs.has(layer.type);
      if (!hasTabs) {
        const tabId = this.createLayerTab(layer.type);
        if (tabId >= 0) this.setActiveLayerTab(layer.type, tabId);
      }
    }

    const preferredActive = ['background', 'object', COLLISION_LAYER_TYPE]
      .map(type => importedByType.get(type))
      .find((layer): layer is TileLayer => !!layer)
      || importedLayers[0]
      || pseudoLayers[0];
    this.activeLayerId = preferredActive ? preferredActive.id : null;
    if (this.activeLayerId !== null) {
      try { this.setActiveLayer(this.activeLayerId); } catch (_e) { void _e; }
    }

    this.objects = this.objects.filter(object => object.type !== 'event' && object.type !== 'enemy' && object.type !== 'npc');
    const place = (type: 'event' | 'enemy' | 'npc', fields: Record<string, string | string[]>) => {
      const location = typeof fields.location === 'string' ? fields.location.split(',').map(part => parseInt(part, 10) || 0) : [0, 0, 1, 1];
      const properties: Record<string, string | string[]> = {};
      for (const [key, value] of Object.entries(fields)) {
        if (value == null || value === '') continue;
        // On a map NPC, direction is the engine's initial facing.
        if (type === 'npc' && key === 'direction') { properties.direction = value; continue; }
        // Old Studio map exports used spawn_direction for the same facing.
        if (type === 'npc' && key === 'spawn_direction') {
          if (properties.direction == null || properties.direction === '') properties.direction = value;
          continue;
        }
        // Enemy level is a per-placement value; the preset's base level lives in enemies/*.txt.
        if (type === 'enemy' && key === 'level') { properties.map_level = value; continue; }
        // Flare stores all waypoints on one line ("x1,y1,x2,y2"); Studio edits one per line.
        if (type === 'npc' && key === 'waypoints' && typeof value === 'string') {
          const nums = value.split(',').map(part => part.trim()).filter(Boolean);
          const pairs: string[] = [];
          for (let i = 0; i + 1 < nums.length; i += 2) pairs.push(`${nums[i]},${nums[i + 1]}`);
          if (pairs.length) properties.waypoints = pairs.join('\n');
          continue;
        }
        properties[key] = value;
      }
      const object: MapObject = {
        id: this.nextObjectId++,
        name: type === 'event' && typeof fields.tooltip === 'string' ? fields.tooltip : `${type}_${this.nextObjectId - 1}`,
        type,
        x: location[0] || 0,
        y: location[1] || 0,
        width: location[2] || 1,
        height: location[3] || 1,
        properties,
      };
      const knownKeys = new Set<string>((keysFor('maps', type) as string[] | null) || []);
      const unknownKeys = Object.keys(fields).filter(key => !knownKeys.has(key));
      if (unknownKeys.length > 0) properties.__studioUnknownKeys = unknownKeys.join(',');
      if (typeof fields.category === 'string') object.category = fields.category;
      if (typeof fields.activate === 'string') object.activate = fields.activate;
      if (typeof fields.hotspot === 'string') object.hotspot = fields.hotspot;
      this.objects.push(object);
    };
    for (const event of map.events || []) place('event', event);
    for (const enemy of map.enemies || []) place('enemy', enemy);
    for (const npc of map.npcs || []) place('npc', npc);
    assignStudioInstanceIds(this.objects, instanceMeta, (object) => this.studioPresetKey(object as MapObject));
    this.notifyObjectsChanged();
    this.draw();
  }

  /**
   * Raw map files only name their tilesets in `[tilesets]`; assign those images to the
   * flare layers (including extra ground layers) so they can be painted after opening.
   */
  /** Project first, then its required dependency mods (main-process granted). */
  private async getProjectAssetRoots(projectPath?: string | null): Promise<string[]> {
    const root = projectPath || this.currentProjectPath || '';
    if (!root) return [];
    let flarePath: string | null = null;
    try { flarePath = localStorage.getItem('flarePath'); } catch (_e) { void _e; }
    const api = window.electronAPI;
    if (api?.listProjectAssetRoots) {
      try {
        const roots = await api.listProjectAssetRoots(root, flarePath);
        if (Array.isArray(roots) && roots.length > 0) return roots;
      } catch (_e) { void _e; }
    }
    return [root];
  }

  private async loadImageFromDataURL(dataURL: string): Promise<HTMLImageElement | null> {
    try {
      return await TileMapEditor.loadImageFromDataUrl(dataURL);
    } catch {
      return null;
    }
  }

  /**
   * Load a Flare tilesetdef (project or required mod) and install its images as
   * def-backed palette tabs. Tile ids stay Flare ids; each cell is assigned the
   * tab whose image owns its gid so multi-image tilesets render correctly.
   */
  private async restoreTilesetsFromDef(tilesetRel: string, loadToken: number): Promise<boolean> {
    const roots = await this.getProjectAssetRoots();
    if (roots.length === 0) return false;
    const cleanDef = tilesetRel.replace(/\\/g, '/').replace(/^\/+/, '');
    let defText: string | null = null;
    for (const root of roots) {
      const text = await window.electronAPI?.readFile?.(`${root}/${cleanDef}`).catch(() => null);
      if (text != null && /^\s*img\s*=/m.test(text)) { defText = text; break; }
    }
    if (!defText) return false;
    const imagePaths = [...defText.matchAll(/^\s*img\s*=\s*(.+)$/gmi)].map((m) => m[1].trim());
    if (imagePaths.length === 0) return false;

    const loaded: Array<{
      entry: LayerTilesetEntry;
      dataURL: string;
      detectedTiles: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>;
    }> = [];
    const seenFiles = new Set<string>();
    for (const imgRel of imagePaths) {
      const cleanImg = imgRel.replace(/\\/g, '/').replace(/^\/+/, '');
      const fileName = cleanImg.split('/').pop() || cleanImg;
      if (!fileName || seenFiles.has(fileName.toLowerCase())) continue;
      let dataURL: string | null = null;
      let sourcePath: string | null = null;
      for (const root of roots) {
        const candidate = `${root}/${cleanImg}`;
        const found = await window.electronAPI?.readFileAsDataURL?.(candidate).catch(() => null);
        if (found) { dataURL = found; sourcePath = candidate; break; }
      }
      if (!dataURL) {
        for (const root of roots) {
          const candidate = `${root}/images/tilesets/${fileName}`;
          const found = await window.electronAPI?.readFileAsDataURL?.(candidate).catch(() => null);
          if (found) { dataURL = found; sourcePath = candidate; break; }
        }
      }
      if (!dataURL) continue;
      const image = await this.loadImageFromDataURL(dataURL);
      if (!image) continue;
      const tiles = defTilesForImage(defText, fileName, this.tileSizeY);
      if (tiles.size === 0) continue;
      seenFiles.add(fileName.toLowerCase());
      loaded.push({
        entry: {
          image,
          fileName,
          columns: 1,
          rows: 1,
          count: 1,
          tileWidth: this.tileSizeX,
          tileHeight: this.tileSizeY,
          spacing: 0,
          margin: 0,
          sourcePath,
          tileSource: 'def',
        },
        dataURL,
        detectedTiles: tiles,
      });
    }
    if (loaded.length === 0) return false;
    if (loadToken !== this.mapLoadToken) return false;

    const ownerByGid = new Map<number, string>();
    for (const item of loaded) {
      for (const gid of item.detectedTiles.keys()) {
        if (!ownerByGid.has(gid)) ownerByGid.set(gid, item.entry.fileName as string);
      }
    }
    const flareLayers = this.tileLayers.filter((layer) => this.isFlareTileLayer(layer.type) && layer.type !== COLLISION_LAYER_TYPE);
    if (flareLayers.length === 0) return false;
    const groups = new Map<string, { repType: string; layerTypes: string[] }>();
    for (const layer of flareLayers) {
      const shared = layer.type === 'background' || layer.type === 'object';
      const groupKey = shared ? 'background' : layer.type;
      const group = groups.get(groupKey) || { repType: layer.type, layerTypes: [] };
      group.layerTypes.push(layer.type);
      groups.set(groupKey, group);
    }

    const size = this.mapWidth * this.mapHeight;
    for (const [groupKey, group] of groups) {
      let tabs = this.layerTabs.get(groupKey) || [];
      while (tabs.length < loaded.length) {
        this.createLayerTab(group.repType);
        tabs = this.layerTabs.get(groupKey) || [];
      }
      tabs.forEach((tab, index) => {
        const item = loaded[index];
        if (!item) return;
        tab.tileset = { ...item.entry };
        tab.detectedTiles = new Map(item.detectedTiles);
        this.cacheTilesetImage(groupKey, tab.id, item.entry.image as HTMLImageElement, item.dataURL);
      });
      if (tabs.length > loaded.length) {
        // Older tabs beyond this authored tileset must not linger as empty slots.
        this.layerTabs.set(groupKey, tabs.slice(0, loaded.length));
        tabs = this.layerTabs.get(groupKey) || [];
      }

      let activeIndex = 0;
      let bestCount = -1;
      for (const layerType of group.layerTypes) {
        const layer = flareLayers.find((entry) => entry.type === layerType);
        if (!layer) continue;
        const keys = new Array<string | null>(size).fill(null);
        const counts = new Map<string, number>();
        for (let i = 0; i < size; i++) {
          const gid = layer.data[i];
          const owner = gid > 0 ? ownerByGid.get(gid) : undefined;
          if (owner) {
            keys[i] = owner;
            counts.set(owner, (counts.get(owner) || 0) + 1);
          }
        }
        this.layerCellTilesetKey.set(layerType, keys);
        for (let i = 0; i < loaded.length; i++) {
          const count = counts.get(loaded[i].entry.fileName as string) || 0;
          if (count > bestCount) { bestCount = count; activeIndex = i; }
        }
        const activeEntry = loaded[Math.min(activeIndex, loaded.length - 1)].entry;
        this.layerTilesets.set(layerType, { ...activeEntry });
        this.projectTilesets.set(layerType, { ...activeEntry });
      }
      const activeTab = tabs[Math.min(activeIndex, tabs.length - 1)];
      if (activeTab) this.layerActiveTabId.set(groupKey, activeTab.id);
    }

    const activeLayer = this.tileLayers.find((layer) => layer.id === this.activeLayerId);
    if (activeLayer && activeLayer.type !== COLLISION_LAYER_TYPE) {
      try { this.updateCurrentTileset(activeLayer.type); } catch (_e) { void _e; }
    }
    return true;
  }

  public async restoreImportedLayerTilesets(projectPath?: string | null): Promise<void> {
    const pending = this.pendingImportedTilesets;
    const pendingDef = this.pendingImportedMapTileset;
    if ((!pending || pending.length === 0) && !pendingDef) return;
    const loadToken = this.mapLoadToken;
    if (pendingDef) {
      this.pendingImportedMapTileset = null;
      this.pendingImportedTilesets = [];
      const restored = await this.restoreTilesetsFromDef(pendingDef, loadToken);
      if (restored) {
        this.bumpContentVersion();
        this.draw();
        return;
      }
    }
    if (!pending || pending.length === 0) return;
    const root = projectPath || this.currentProjectPath || '';
    const roots = await this.getProjectAssetRoots(root);
    const flareLayers = this.tileLayers.filter(layer => this.isFlareTileLayer(layer.type) && layer.type !== COLLISION_LAYER_TYPE);
    if (flareLayers.length === 0) return;

    const loaded: Array<{ entry: LayerTilesetEntry; dataURL: string; groupKey: string }> = [];
    for (const tileset of pending) {
      const rawFile = String(tileset.file || '').replace(/\\/g, '/').replace(/^\/+/, '');
      if (!rawFile) continue;
      const fileName = rawFile.split('/').pop() || rawFile;
      if (this.isInternalTilesetFile(fileName)) continue;
      let sourcePath = root ? `${root.replace(/[\\/]+$/, '')}/${rawFile}` : rawFile;
      let dataURL: string | null = null;
      for (const assetRoot of (roots.length > 0 ? roots : [root])) {
        if (!assetRoot) continue;
        const candidate = `${assetRoot.replace(/[\\/]+$/, '')}/${rawFile}`;
        try {
          dataURL = await window.electronAPI?.readFileAsDataURL?.(candidate) ?? null;
        } catch (_e) { dataURL = null; }
        if (dataURL) { sourcePath = candidate; break; }
      }
      if (!dataURL) continue;
      const image = await TileMapEditor.loadImageFromDataUrl(dataURL).catch(() => null);
      if (!image) continue;
      const tileWidth = Number(tileset.tileWidth) || this.tileSizeX;
      const tileHeight = Number(tileset.tileHeight) || this.tileSizeY;
      const spacing = Number(tileset.spacing) || 0;
      const margin = Number(tileset.margin) || 0;
      const columns = Math.max(1, Math.floor((image.width - margin + spacing) / (tileWidth + spacing)));
      const rows = Math.max(1, Math.floor((image.height - margin + spacing) / (tileHeight + spacing)));
      const entry: LayerTilesetEntry = {
        image,
        fileName,
        columns,
        rows,
        count: Math.max(1, columns * rows),
        tileWidth,
        tileHeight,
        spacing,
        margin,
        sourcePath,
        tileSource: 'grid',
      };
      loaded.push({ entry, dataURL, groupKey: '' });
    }
    if (loaded.length === 0) return;

    const groups = new Map<string, { repType: string; layerTypes: string[] }>();
    for (const layer of flareLayers) {
      const shared = layer.type === 'background' || layer.type === 'object';
      const groupKey = shared ? 'background' : layer.type;
      const group = groups.get(groupKey) || { repType: layer.type, layerTypes: [] };
      group.layerTypes.push(layer.type);
      groups.set(groupKey, group);
    }

    for (const [groupKey, group] of groups) {
      let tabs = this.layerTabs.get(groupKey) || [];
      while (tabs.length < loaded.length) {
        this.createLayerTab(group.repType);
        tabs = this.layerTabs.get(groupKey) || [];
      }
      tabs.forEach((tab, index) => {
        const item = loaded[Math.min(index, loaded.length - 1)];
        tab.tileset = { ...item.entry };
        this.cacheTilesetImage(groupKey, tab.id, item.entry.image as HTMLImageElement, item.dataURL);
      });
      if (tabs.length > 0) this.layerActiveTabId.set(groupKey, tabs[0].id);
      for (const layerType of group.layerTypes) {
        this.layerTilesets.set(layerType, { ...loaded[0].entry });
        this.projectTilesets.set(layerType, { ...loaded[0].entry });
      }
    }

    this.pendingImportedTilesets = [];
    const activeLayer = this.tileLayers.find(layer => layer.id === this.activeLayerId);
    if (activeLayer && activeLayer.type !== COLLISION_LAYER_TYPE) {
      try { this.updateCurrentTileset(activeLayer.type); } catch (_e) { void _e; }
    }
    this.draw();
  }

  /** Align this map's preset ids with the project-wide registry. */
  public async applyPresetRegistry(projectPath: string): Promise<void> {
    if (!projectPath) return;
    try {
      if (await syncPresetIds(projectPath, this.objects)) {
        this.notifyObjectsChanged();
        this.draw();
      }
    } catch (error) {
      console.warn('Preset registry sync failed', error);
    }
  }

  public generateFlareMapTxt(options: FlareExportOptions = {}): string {
    const slug = slugFileName(this.mapName || options.mapName || 'map');
    const mapTitle = (options.mapName && options.mapName.trim())
      || this.mapName
      || (this.tilesetFileName ? this.tilesetFileName.replace(/\.[^/.]+$/, '') : 'Untitled Map');
    const globalTilesets = this.collectGlobalTilesets();
    const mapTilesets = globalTilesets.filter(t => t.fileName && !this.isInternalTilesetFile(t.fileName));
    const tilesetImages = mapTilesets
      .filter(tileset => tileset.fileName)
      .map(tileset => ({
        file: `images/tilesets/${tileset.fileName}`,
        tileWidth: tileset.tileWidth,
        tileHeight: tileset.tileHeight,
        spacing: tileset.spacing,
        margin: tileset.margin,
      }));
    const seenTilesetFiles = new Set(tilesetImages.map(tileset => tileset.file));
    for (const pending of this.pendingImportedTilesets) {
      if (!pending.file || seenTilesetFiles.has(pending.file)) continue;
      tilesetImages.push({
        file: pending.file,
        tileWidth: pending.tileWidth ?? 64,
        tileHeight: pending.tileHeight ?? 32,
        spacing: pending.spacing ?? 0,
        margin: pending.margin ?? 0,
      });
      seenTilesetFiles.add(pending.file);
    }
    const layers = this.tileLayers
      .filter(layer => this.isFlareTileLayer(layer.type))
      .map(layer => ({
        type: layer.type,
        visible: layer.visible,
        rows: this.layerRowsForExport(layer),
      }));
    const exported = exportMapText({
      width: this.mapWidth,
      height: this.mapHeight,
      tileset: `tilesetdefs/tileset_${slug}.txt`,
      title: mapTitle,
      heroX: this.heroX,
      heroY: this.heroY,
      music: this.mapMusic || undefined,
      tilewidth: this.mapHeaderTileWidth,
      tileheight: this.mapHeaderTileHeight,
      orientation: this.mapHeaderOrientation,
      ...mapHeaderForExport(this.getMapPresentation()),
      tilesetImages,
      layers,
      events: placedOfType(this.objects, 'event').map(object => this.eventRecord(object)),
      enemies: placedOfType(this.objects, 'enemy').map(object => this.enemyRecord(object)),
      npcs: placedOfType(this.objects, 'npc').map(object => this.npcRecord(object)),
      knownEnemyCategories: this.getEnemyCategories(),
    });
    if (exported.errors.length > 0) {
      console.error('Map export blocked:', exported.errors.join(' | '));
    }
    return writeStudioInstanceMeta(
      exported.text,
      studioInstanceEntries(this.objects, (object) => this.studioPresetKey(object as MapObject)),
    );
  }

  public generateFlareTilesetDef(_options: FlareExportOptions = {}): string {
    const lines: string[] = [];

    const globalTilesets = this.collectGlobalTilesets();
    const exportedTilesets = globalTilesets.filter(t => t.fileName && !this.isInternalTilesetFile(t.fileName));
    
    // Calculate proper offsets for each tileset
    this.assignTilesetOffsets(exportedTilesets);
    
    if (exportedTilesets.length === 0) {
      return '# No tilesets found - please load tilesets before exporting\n';
    }

    // Build strict per-tileset local-id lookup so tiles from one image can never
    // resolve rect/origin data from another image.
    const detectedByTileset = new Map<string, Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>>();
    for (const tileset of exportedTilesets) {
      if (!tileset.fileName) continue;
      const lookup = new Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>();

      // Primary source: layer-specific detected tiles for this exact tileset key.
      const matchingLayerTypes = new Set<string>();
      for (const [layerType, layerTileset] of this.layerTilesets.entries()) {
        const layerFileName = layerTileset?.fileName ?? null;
        if (!layerFileName) continue;
        if (layerFileName === tileset.fileName || this.normalizeTilesetKey(layerFileName) === this.normalizeTilesetKey(tileset.fileName)) {
          matchingLayerTypes.add(layerType);
        }
      }

      for (const layerType of matchingLayerTypes) {
        const layerMap = this.layerTileData.get(layerType);
        if (!layerMap) continue;
        for (const [gid, data] of layerMap.entries()) {
          lookup.set(gid, { sourceX: data.sourceX, sourceY: data.sourceY, width: data.width, height: data.height, originX: data.originX, originY: data.originY });
        }
      }

      // Slot data for this exact tileset (covers non-active slots too).
      if (lookup.size === 0) {
        const tab = this.findTabForTileset(tileset.layerType, tileset.fileName);
        if (tab?.detectedTiles) {
          for (const [gid, data] of tab.detectedTiles.entries()) {
            lookup.set(gid, { sourceX: data.sourceX, sourceY: data.sourceY, width: data.width, height: data.height, originX: data.originX, originY: data.originY });
          }
        }
      }

      // Single-tileset legacy fallback only.
      if (lookup.size === 0 && exportedTilesets.length === 1 && this.detectedTileData && this.detectedTileData.size > 0) {
        for (const [gid, data] of this.detectedTileData.entries()) {
          lookup.set(gid, { sourceX: data.sourceX, sourceY: data.sourceY, width: data.width, height: data.height, originX: data.originX, originY: data.originY });
        }
      }

      detectedByTileset.set(tileset.fileName, lookup);
    }

    // Emit vanilla-style sections: one [tileset] block per image.
    for (const tileset of exportedTilesets) {
      if (!tileset.fileName) continue;
      lines.push('[tileset]');
      lines.push(`img=images/tilesets/${tileset.fileName}`);

      const columns = Math.max(1, tileset.columns);
      const tileWidth = tileset.tileWidth || this.tileSizeX;
      const tileHeight = tileset.tileHeight || this.tileSizeY;
      const localLookup = detectedByTileset.get(tileset.fileName) || new Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>();

      // Def-sliced tilesets only have the ids their def has; don't invent grid tiles in the gaps.
      const localIds = tileset.defIds && tileset.defIds.length > 0
        ? tileset.defIds
        : Array.from({ length: tileset.count }, (_, i) => i + 1);
      for (const localId of localIds) {
        const i = localId - 1;
        const globalId = tileset.offset + i;
        const detected = localLookup.get(localId);
        let left_x: number;
        let top_y: number;
        let width: number;
        let height: number;
        let offset_x: number;
        let offset_y: number;

        if (detected) {
          left_x = detected.sourceX;
          top_y = detected.sourceY;
          width = detected.width;
          height = detected.height;
        } else {
          left_x = (i % columns) * tileWidth;
          top_y = Math.floor(i / columns) * tileHeight;
          width = tileWidth;
          height = tileHeight;
        }
        // GUI anchors the sprite bottom-center on the diamond bottom. The engine
        // subtracts offset from a point tile_h/2 higher, so offset_y = originY - tileSizeY/2.
        // Not verified in-game (T-109 / T-201).
        const pixelOffset = tilePixelOffset(
          detected?.originX != null ? detected.originX : Math.floor(width / 2),
          detected?.originY != null ? detected.originY : height,
          this.tileSizeY
        );
        offset_x = pixelOffset.offsetX;
        offset_y = pixelOffset.offsetY;

        lines.push(`tile=${globalId},${left_x},${top_y},${width},${height},${offset_x},${offset_y}`);
      }

      lines.push('');
    }

    return lines.join('\n');
  }

  public getTilesetExportInfo(): TilesetExportInfo[] {
    return this.collectGlobalTilesets().map(tileset => ({
      id: tileset.id,
      fileName: tileset.fileName,
      sourcePath: tileset.sourcePath,
      tileWidth: tileset.tileWidth,
      tileHeight: tileset.tileHeight,
      spacing: tileset.spacing,
      margin: tileset.margin
    }));
  }

  /**
   * Parse the contents of a Flare-style tilesetdefs TXT and populate
   * the editor's detected tile data so rendering/export are consistent.
   * If layerType is provided, tile entries will be stored in that layer's
   * per-layer tile map; otherwise they will be applied to the active layer.
   */
  public parseTilesetDefContent(content: string, layerType?: string): void {
    if (!content) return;

    const lines = content.split(/\r?\n/).map(l => l.trim()).filter(Boolean);

    const parsed: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }> = new Map();

    for (const line of lines) {
      if (line.startsWith('#')) continue;
      if (line.startsWith('img=')) continue;

      if (line.startsWith('tile=')) {
        const rest = line.substring('tile='.length);
        const parts = rest.split(',').map(p => p.trim());
        // Expected: id,left,top,width,height,origin_x,origin_y (origin optional)
        if (parts.length >= 5) {
          const id = parseInt(parts[0], 10);
          const left = parseInt(parts[1], 10);
          const top = parseInt(parts[2], 10);
          const width = parseInt(parts[3], 10);
          const height = parseInt(parts[4], 10);
          const originX = parts[5] !== undefined ? parseInt(parts[5], 10) : Math.floor(width / 2);
          const originY = parts[6] !== undefined ? parseInt(parts[6], 10) : height;

          if (!Number.isNaN(id) && !Number.isNaN(left) && !Number.isNaN(top) && !Number.isNaN(width) && !Number.isNaN(height)) {
            parsed.set(id, { sourceX: left, sourceY: top, width, height, originX, originY });
          }
        }
      }
    }

    // Merge into global detectedTileData and per-layer map
    if (parsed.size > 0) {
      // Clear current detected data for clarity
      this.detectedTileData.clear();
      for (const [id, data] of parsed.entries()) {
        this.detectedTileData.set(id, data);
      }

      const targetLayer = layerType || this.getCurrentLayerType();
      if (targetLayer) {
        const layerTileMap = new Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>();
        for (const [id, data] of parsed.entries()) {
          layerTileMap.set(id, { sourceX: data.sourceX, sourceY: data.sourceY, width: data.width, height: data.height, originX: data.originX, originY: data.originY });
        }
        this.layerTileData.set(targetLayer, layerTileMap);
      }

      // Rebuild palette and redraw
      this.createTilePalette(true);
      this.draw();
    }
  }

  /**
   * Parse a PNG tileset image using a base grid (default 64x32) and generate
   * Flare `tile=` definitions. Also populates the palette with generated tiles
   * so they can be selected as brushes.
   *
   * This method slices the image by the provided grid and assigns sequential
   * tile IDs starting at 1 (per-image). origin_x and origin_y are by default
   * width/2 and height/2 so that the tile's visual center is used. For larger
   * sprites that occupy multiple grid cells, callers may pass a custom grid or
   * you can later merge/adjust brushes in the editor UI.
   */
  public parseAndExportTileset(img: HTMLImageElement, mapName: string, gridW: number = 64, gridH: number = 32): void {
    if (!img) return;

    const columns = Math.max(1, Math.floor(img.width / gridW));
    const rows = Math.max(1, Math.floor(img.height / gridH));

    const lines: string[] = [];

    // Header with img path — exporter expects images/tilesets folder
    const fileName = this.guessFileNameFromImage(img);
    lines.push(`img=images/tilesets/${fileName}`);
    lines.push('');

    // Reset detected tile data for this tileset
    this.detectedTileData.clear();

    // Prefer automatic detection of actual sprite objects so we export the
    // full non-transparent bounding boxes rather than fixed grid cells.
    const detectedTiles = this.tileDetector.detectVariableSizedTiles(this.tilesetImage);

    if (detectedTiles.length > 0) {
      let gid = 1;
      for (const tile of detectedTiles) {
        const left_x = tile.sourceX;
        const top_y = tile.sourceY;
        const width = tile.width;
        const height = tile.height;
        const origin_x = Math.floor(width / 2);
        const origin_y = height; // bottom anchor

        // Save to detectedTileData so the rest of the editor can use these
        this.detectedTileData.set(gid, { sourceX: left_x, sourceY: top_y, width, height, originX: origin_x, originY: origin_y });

        lines.push(`tile=${gid},${left_x},${top_y},${width},${height},${origin_x},${origin_y}`);
        gid++;
      }
    } else {
      // Fallback to grid slicing if detection returned nothing
      let gid = 1;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < columns; c++) {
          const left_x = c * gridW;
          const top_y = r * gridH;
          const width = gridW;
          const height = gridH;
          const origin_x = Math.floor(width / 2);
          const origin_y = height;

          this.detectedTileData.set(gid, { sourceX: left_x, sourceY: top_y, width, height, originX: origin_x, originY: origin_y });

          lines.push(`tile=${gid},${left_x},${top_y},${width},${height},${origin_x},${origin_y}`);
          gid++;
        }
      }
    }

    // Compose filename for tilesetdefs file adjacent to image
    const sanitized = (mapName || 'tileset').replace(/[<>:"/\\|?*]/g, '_').trim();
    const tilesetDefName = `tileset_${sanitized}.txt`;

    const content = lines.join('\n');
    // Try to save next to the PNG when running inside Electron (fs available)
    try {
      const rq = (window as unknown as { require?: (name: string) => unknown }).require;
      if (typeof rq === 'function') {
        const fs = rq('fs') as { writeFileSync?: (p: string, d: string, enc?: string) => void };
        const path = rq('path') as { dirname?: (p: string) => string; join?: (...parts: string[]) => string };
        // Try to determine image source path
        let imagePath: string | null = null;
        if ((img as HTMLImageElement & { dataset?: DOMStringMap }).dataset && (img as HTMLImageElement & { dataset?: DOMStringMap }).dataset['sourcePath']) {
          imagePath = (img as HTMLImageElement & { dataset?: DOMStringMap }).dataset['sourcePath'] as string;
        } else if (typeof img.src === 'string' && img.src.startsWith('file://')) {
          imagePath = img.src.replace('file://', '');
        } else if (this.tilesetSourcePath) {
          imagePath = this.tilesetSourcePath;
        }

        if (imagePath) {
          if (path && typeof path.dirname === 'function' && typeof path.join === 'function' && fs && typeof fs.writeFileSync === 'function') {
            const dir = path.dirname(imagePath);
            const outPath = path.join(dir, tilesetDefName);
            fs.writeFileSync(outPath, content, 'utf8');
            debugLog('Tileset defs saved to', outPath);
          } else {
            // Missing fs/path functions, fallback to download
            this.downloadFile(content, tilesetDefName, 'text/plain');
          }
        } else {
          // Fallback to download
          this.downloadFile(content, tilesetDefName, 'text/plain');
        }
      } else {
        this.downloadFile(content, tilesetDefName, 'text/plain');
      }
    } catch (_err) {
      void _err;
      this.downloadFile(content, tilesetDefName, 'text/plain');
    }

    // Now update the UI palette with newly detected tiles
    // If there is an active layer, store per-layer tile data as well
    const activeLayer = this.tileLayers.find(l => l.id === this.activeLayerId);
    if (activeLayer) {
      const layerTileMap = new Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>();
      for (const [k, v] of this.detectedTileData.entries()) {
        layerTileMap.set(k, { sourceX: v.sourceX, sourceY: v.sourceY, width: v.width, height: v.height, originX: v.originX, originY: v.originY });
      }
      this.layerTileData.set(activeLayer.type, layerTileMap);
    }

    // Rebuild palette UI using existing method
    this.createTilePalette(true);
  }

  private guessFileNameFromImage(img: HTMLImageElement): string {
    // Try to use dataset or src path to extract filename, fallback to timestamp
    try {
      const src = img.src || '';
      // If consumer attached a filename in dataset, prefer it (loose check)
      // Use index signature to avoid 'any' cast lint errors
  const ds = (img as HTMLImageElement & { dataset?: DOMStringMap }).dataset;
  if (ds && typeof ds['filename'] === 'string' && ds['filename']!.length > 0) return ds['filename'] as string;
      const m = src.match(/[^/\\]+\.(png|jpg|jpeg|webp)$/i);
      if (m) return m[0];
      return `tileset_${Date.now()}.png`;
    } catch {
      return `tileset_${Date.now()}.png`;
    }
  }

  private downloadFile(content: string, filename: string, mimeType: string): void {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  // History management methods
  private saveState(): void {
    if (this.isApplyingHistory) return;

    // Deep copy current state
    const stateCopy = {
      layers: this.tileLayers.map(layer => ({
        ...layer,
        data: [...layer.data]
      })),
      objects: this.objects.map(obj => ({ ...obj })),
      cellKeys: Array.from(this.layerCellTilesetKey.entries()).map(([k, v]) => [k, [...v]] as [string, Array<string | null>])
    };

    const pushed = pushHistoryState(this.history, this.historyIndex, stateCopy, this.maxHistorySize);
    this.history = pushed.history;
    this.historyIndex = pushed.index;

    // Notify about undo state change (for persistence)
    if (this.undoStateChangeCallback) {
      this.undoStateChangeCallback();
    }

    // Mark as changed for auto-save (normal delay for undo/redo states)
    this.markAsChanged(false);
  }

  private deepCopyLayers(layers: TileLayer[]): TileLayer[] {
    return layers.map(layer => ({
      ...layer,
      data: [...layer.data]
    }));
  }

  private deepCopyObjects(objects: MapObject[]): MapObject[] {
    return objects.map(obj => ({ ...obj }));
  }

  public undo(): void {
    const next = undoIndex(this.historyIndex);
    if (next === null) return;
    this.historyIndex = next;
    this.applyHistoryState();
  }

  public redo(): void {
    const next = redoIndex(this.historyIndex, this.history.length);
    if (next === null) return;
    this.historyIndex = next;
    this.applyHistoryState();
  }

  private applyHistoryState(): void {
    if (this.historyIndex >= 0 && this.historyIndex < this.history.length) {
      this.isApplyingHistory = true;
      
      const state = this.history[this.historyIndex];
      
      // Restore layers
      this.tileLayers = this.deepCopyLayers(state.layers);
      if (state.cellKeys) {
        this.layerCellTilesetKey = new Map(state.cellKeys.map(([k, v]) => [k, [...v]]));
      }
      
      // Restore objects
      this.objects = this.deepCopyObjects(state.objects);
      this.notifyObjectsChanged();
      
      // Redraw
      this.draw();
      
      this.isApplyingHistory = false;
    }
  }

  // Auto-save system methods
  public setAutoSaveCallback(callback: (() => void) | null): void {
    this.autoSaveCallback = callback;
  }

  public setSaveStatusCallback(callback: ((status: 'saving' | 'saved' | 'error' | 'unsaved' | 'backed-up') => void) | null): void {
    this.saveStatusCallback = callback;
  }

  public setAutoSaveEnabled(enabled: boolean): void {
    this.autoSaveEnabled = enabled;
    if (!enabled && this.autoSaveTimeout) {
      clearTimeout(this.autoSaveTimeout);
      this.autoSaveTimeout = null;
    }
  }

  /**
   * Set callback for undo state changes (used for persistence)
   */
  public setUndoStateChangeCallback(callback: (() => void) | null): void {
    this.undoStateChangeCallback = callback;
  }

  public triggerAutoSave(immediate: boolean = false): void {
    this.markAsChanged(immediate);
  }

  public cancelPendingAutoSave(): void {
    if (this.autoSaveTimeout) {
      clearTimeout(this.autoSaveTimeout);
      this.autoSaveTimeout = null;
    }
  }

  public setDarkMode(isDark: boolean): void {
    this.isDarkMode = isDark;
    this.draw(); // Redraw to apply new grid colors
  }

  private markAsChanged(immediate: boolean = false): void {
    this.bumpContentVersion();
    this.hasUnsavedChanges = true;
    this.updateSaveStatus('unsaved');

    if (!this.autoSaveEnabled) return;

    // Clear existing timeout
    if (this.autoSaveTimeout) {
      clearTimeout(this.autoSaveTimeout);
    }

    // Schedule auto-save with appropriate delay
    const delay = immediate ? this.IMMEDIATE_SAVE_DELAY : this.AUTO_SAVE_DELAY;
    this.autoSaveTimeout = window.setTimeout(() => {
      this.performAutoSave();
    }, delay);
  }

  public markAsSaved(): void {
    this.hasUnsavedChanges = false;
    this.backedUpAt = null;
    this.lastSaveTimestamp = Date.now();
    this.updateSaveStatus('saved');
  }

  /** Real project files were written (Ctrl+S or a full tab-switch save). Also deletes the crash backup. */
  public markAsFullySaved(): void {
    this.markAsSaved();
    if (this.shouldClearCrashBackup ? this.shouldClearCrashBackup() : true) {
      this.clearCrashBackup();
    }
    if (this.mapName) this.onMapFullySaved?.(this.mapName);
  }

  public getBackedUpAt(): number | null {
    return this.backedUpAt;
  }

  public setCrashBackupPaused(paused: boolean): void {
    this.crashBackupPaused = paused;
  }

  public setCrashBackupEnricher(enricher: ((snapshot: Record<string, unknown>) => Record<string, unknown> | Promise<Record<string, unknown>>) | null): void {
    this.crashBackupEnricher = enricher;
  }

  public setCrashBackupClearPolicy(shouldClear: (() => boolean) | null, onMapFullySaved?: ((mapName: string) => void) | null): void {
    this.shouldClearCrashBackup = shouldClear;
    this.onMapFullySaved = onMapFullySaved ?? this.onMapFullySaved;
  }

  /** Snapshot of the current map for a crash backup. Allowed without a tileset or painted tiles. */
  public buildCrashBackupSnapshot(): Record<string, unknown> {
    const layerTabsObj: Record<string, Array<{ id: number; name?: string }>> = {};
    for (const [key, value] of this.layerTabs.entries()) {
      layerTabsObj[key] = value.map(tab => ({
        id: tab.id,
        name: tab.name
      }));
    }

    const layerActiveTabIdObj: Record<string, number> = {};
    for (const [key, value] of this.layerActiveTabId.entries()) {
      layerActiveTabIdObj[key] = value;
    }

    return {
      timestamp: Date.now(),
      mapWidth: this.mapWidth,
      mapHeight: this.mapHeight,
      layers: this.tileLayers,
      objects: this.objects,
      heroX: this.heroX,
      heroY: this.heroY,
      tilesetFileName: this.tilesetFileName,
      tilesetImage: this.tilesetImage ? this.canvasToDataURL(this.tilesetImage) : null,
      tileSizeX: this.tileSizeX,
      tileSizeY: this.tileSizeY,
      orientation: this.orientation,
      backgroundColor: this.mapBackgroundColor,
      parallax: this.mapParallax,
      fogofwar: this.mapFog,
      save_fogofwar: this.mapSaveFog,
      procgen_type: this.mapProcgenType,
      procgen_unique_status: this.mapProcgenUnique,
      procgen_reset_status: this.mapProcgenReset,
      mapName: this.mapName,
      detectedTileData: Array.from(this.detectedTileData.entries()),
      tileContentThreshold: this.tileContentThreshold,
      objectSeparationSensitivity: this.objectSeparationSensitivity,
      layerTabs: layerTabsObj,
      layerActiveTabId: layerActiveTabIdObj
    };
  }

  private async performAutoSave(): Promise<void> {
    if (!this.hasUnsavedChanges) return;
    if (this.isTabSwitching) return;

    try {
      this.updateSaveStatus('saving');
      
      // Perform silent auto-save
      const success = this.autoSaveExport();
      
      if (success) {
        // Call external save callback if provided (for additional saving)
        if (this.autoSaveCallback) {
          await this.autoSaveCallback();
        }
        // A crash backup is not a real project save — stay dirty and show "backed-up".
        this.backedUpAt = Date.now();
        this.updateSaveStatus('backed-up');
      } else {
        this.updateSaveStatus(this.hasUnsavedChanges ? 'unsaved' : 'saved');
      }
      
      // Clear the timeout
      this.autoSaveTimeout = null;
    } catch (_error) {
      void _error;
      this.updateSaveStatus('error');
      
      // Retry after a longer delay
      this.autoSaveTimeout = window.setTimeout(() => {
        this.performAutoSave();
      }, 15000); // 15 seconds retry delay
    }
  }

  private saveToLocalStorage(): void {
    try {
      const projectPath = this.currentProjectPath;
      if (!projectPath || !window.electronAPI?.saveCrashBackup) return;
      const backupData = this.buildCrashBackupSnapshot();
      const enricher = this.crashBackupEnricher;
      if (enricher) {
        void Promise.resolve(enricher(backupData)).then((full) => {
          void window.electronAPI?.saveCrashBackup?.(projectPath, full);
        }).catch(() => {
          void window.electronAPI?.saveCrashBackup?.(projectPath, backupData);
        });
        return;
      }
      void window.electronAPI.saveCrashBackup(projectPath, backupData);
    } catch (_error) { void _error; }
  }
  
  // Helper method to convert image to data URL
  private canvasToDataURL(img: HTMLImageElement): string {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.drawImage(img, 0, 0);
      return canvas.toDataURL('image/png');
    }
    return '';
  }

  // Generate a small top-down minimap as a PNG data URL for saving with the project
  private generateMinimapDataUrl(): string {
    try {
      // Target max dimensions for the minimap image
      const targetW = 160;
      const targetH = 120;

      // Determine pixel size for each map tile
      const tilePixel = Math.max(1, Math.floor(Math.min(targetW / Math.max(1, this.mapWidth), targetH / Math.max(1, this.mapHeight))));
      const canvasW = this.mapWidth * tilePixel;
      const canvasH = this.mapHeight * tilePixel;

      const c = document.createElement('canvas');
      c.width = canvasW;
      c.height = canvasH;
      const ctx = c.getContext('2d');
      if (!ctx) return '';

      ctx.imageSmoothingEnabled = false;

      // Fill with background
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvasW, canvasH);

      // Draw tiles per layer using a consistent color mapping
      for (let li = 0; li < this.tileLayers.length; li++) {
        const layer = this.tileLayers[li];
        if (!layer.visible) continue;
        for (let y = 0; y < this.mapHeight; y++) {
          for (let x = 0; x < this.mapWidth; x++) {
            const idx = y * this.mapWidth + x;
            const gid = layer.data[idx];
            if (gid > 0) {
              const hue = (gid * 137.5) % 360;
              ctx.fillStyle = `hsl(${hue},55%,${li === 0 ? '45%' : '60%'})`;
              ctx.fillRect(x * tilePixel, y * tilePixel, tilePixel, tilePixel);
            }
          }
        }
      }

      return c.toDataURL('image/png');
    } catch (_e) {
      void _e;
      return '';
    }
  }

  public loadFromBackupData(backup: unknown): boolean {
    try {
      const data = backup as Record<string, unknown>;
      if (!data) return false;
      
      // Check if backup is recent (within last 24 hours)
      const timestamp = typeof data.timestamp === 'number' ? data.timestamp : 0;
      const age = Date.now() - timestamp;
      if (age > 24 * 60 * 60 * 1000) return false;

      this.mapWidth = typeof data.mapWidth === 'number' ? data.mapWidth : this.mapWidth;
      this.mapHeight = typeof data.mapHeight === 'number' ? data.mapHeight : this.mapHeight;
      if (typeof data.tileSizeX === 'number' || typeof data.tileSizeY === 'number' || typeof data.orientation === 'string') {
        this.setGroundTileSize({
          width: typeof data.tileSizeX === 'number' ? data.tileSizeX : undefined,
          height: typeof data.tileSizeY === 'number' ? data.tileSizeY : undefined,
          orientation: typeof data.orientation === 'string' ? data.orientation : undefined,
        }, false);
      }
      this.setMapPresentation({
        backgroundColor: typeof data.backgroundColor === 'string' ? data.backgroundColor : '',
        parallax: typeof data.parallax === 'string' ? data.parallax : '',
        fogofwar: typeof data.fogofwar === 'string' ? data.fogofwar : '',
        save_fogofwar: typeof data.save_fogofwar === 'string' ? data.save_fogofwar : '',
        procgen_type: typeof data.procgen_type === 'string' ? data.procgen_type : '',
        procgen_unique_status: typeof data.procgen_unique_status === 'string' ? data.procgen_unique_status : '',
        procgen_reset_status: typeof data.procgen_reset_status === 'string' ? data.procgen_reset_status : '',
      });
      this.tileLayers = (Array.isArray(data.layers) ? data.layers : this.tileLayers) as TileLayer[];
      const loadedObjects = this.normalizeLoadedObjects((Array.isArray(data.objects) ? data.objects : []) as MapObject[]);
      this.objects = loadedObjects;
      this.nextObjectId = this.calculateNextObjectId(loadedObjects);
      this.notifyObjectsChanged();
      this.tilesetFileName = (typeof data.tilesetFileName === 'string' ? data.tilesetFileName : null);
      if (typeof data.mapName === 'string') {
        this.setMapName(data.mapName as string);
      } else if (this.tilesetFileName) {
        this.setMapName(this.tilesetFileName.replace(/\.[^/.]+$/, ''));
      } else {
        this.setMapName('Untitled Map');
      }

      // Restore hero position if available
      if (typeof data.heroX === 'number' && typeof data.heroY === 'number') {
        this.heroX = Math.max(0, Math.min(data.heroX, this.mapWidth - 1));
        this.heroY = Math.max(0, Math.min(data.heroY, this.mapHeight - 1));
      } else {
        this.heroX = 0;
        this.heroY = 0;
      }

      // Restore brush-related settings if available
      if (typeof data.tileContentThreshold === 'number') {
        this.tileContentThreshold = data.tileContentThreshold;
      }
      if (typeof data.objectSeparationSensitivity === 'number') {
        this.objectSeparationSensitivity = data.objectSeparationSensitivity;
      }

      // Restore detectedTileData if available
      if (Array.isArray(data.detectedTileData)) {
        this.detectedTileData.clear();
        for (const entry of data.detectedTileData) {
          if (Array.isArray(entry) && entry.length === 2 && typeof entry[0] === 'number') {
            this.detectedTileData.set(entry[0], entry[1] as { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number });
          }
        }
      }

      // Restore layer tabs if available (tab state: id and name)
      if (data.layerTabs && typeof data.layerTabs === 'object') {
        this.layerTabs.clear();
        for (const [layerType, tabs] of Object.entries(data.layerTabs as Record<string, unknown>)) {
          // Shared Background/Object list: an old separate object list must not overwrite background's
          if (slotGroup(layerType) !== layerType && (data.layerTabs as Record<string, unknown>)[slotGroup(layerType)]) continue;
          if (Array.isArray(tabs)) {
            this.layerTabs.set(layerType, tabs.map(tab => ({
              id: (tab as { id: number }).id,
              name: typeof (tab as { name?: string }).name === 'string' ? (tab as { name: string }).name : '',
              tileset: undefined,
              detectedTiles: undefined,
              brushes: undefined
            })));
          }
        }
      }

      // Restore active tab id per layer if available
      if (data.layerActiveTabId && typeof data.layerActiveTabId === 'object') {
        this.layerActiveTabId.clear();
        for (const [layerType, tabId] of Object.entries(data.layerActiveTabId as Record<string, unknown>)) {
          if (typeof tabId === 'number') {
            this.layerActiveTabId.set(layerType, tabId);
          }
        }
      }

      // Restore tileset image if available
      if (typeof data.tilesetImage === 'string' && data.tilesetImage.length > 0) {
        const img = new Image();
        img.onload = () => {
          this.tilesetImage = img;
          // Reconstruct tileset metadata
          this.tilesetColumns = Math.floor(img.width / this.tileSizeX);
          this.tilesetRows = Math.floor(img.height / this.tileSizeY);
          this.tileCount = this.tilesetColumns * this.tilesetRows;
          
          // Create tile palette using preserved brush data if available
          if (Array.isArray(data.detectedTileData) && data.detectedTileData.length > 0) {
            // Use preserved brush data - don't regenerate
            this.createTilePalette(true);
          } else {
            // Generate new brush data from tileset
            this.createTilePalette();
          }
          
          // Restore previously selected tile highlight if any
          this.updateActiveTile();
          this.draw();
        };
        img.src = data.tilesetImage;
      }

      this.ensureCollisionTileset();
      this.draw();
      return true;
    } catch (_error) {
      void _error;
      return false;
    }
  }

  public clearCrashBackup(): void {
    try {
      if (this.currentProjectPath && window.electronAPI?.clearCrashBackup) {
        void window.electronAPI.clearCrashBackup(this.currentProjectPath);
      }
    } catch (_error) {
      void _error;
    }
  }

  // Save locking methods to prevent edits during save
  public lockSave(): void {
    this.isSaveLocked = true;
    this.saveLockCallback?.(true);
  }

  public unlockSave(): void {
    this.isSaveLocked = false;
    this.saveLockCallback?.(false);
  }

  public isSaveInProgress(): boolean {
    return this.isSaveLocked;
  }

  /** Mark the start/end of a tab switch so auto-save knows to stand down. */
  public setTabSwitching(switching: boolean): void {
    this.isTabSwitching = switching;
  }

  public getTabSwitching(): boolean {
    return this.isTabSwitching;
  }

  public setSaveLockCallback(callback: (locked: boolean) => void): void {
    this.saveLockCallback = callback;
  }

  public setManualSaveCallback(callback: (() => Promise<void>) | null): void {
    this.manualSaveCallback = callback;
  }

  /** True once the editor holds a map grid; a pre-map project is a 0×0 canvas. */
  public hasMap(): boolean {
    return this.mapWidth > 0 && this.mapHeight > 0;
  }

  /**
   * Save current map's tileset data to its JSON file
   * Called after importing a tileset - ensures each map's unique tilesets are persisted independently
   * Does NOT save painted tile data (that's autosave's job)
   * Does NOT save other map properties - ONLY tilesets
   */
  public async saveTilesetToMapFile(projectPath?: string): Promise<void> {
    // Use provided path, fall back to currentProjectPath, then mapName
    const targetPath = projectPath || this.currentProjectPath;
    
    if (!targetPath) {
      return;
    }

    // Before the first map exists the editor is a blank pre-map canvas. Saving here
    // would write an empty "Untitled Map" file the user never asked for.
    if (!this.hasMap()) {
      debugLog('saveTilesetToMapFile skipped: no map is open yet');
      return;
    }

    // Get current project data (includes all tilesets)
    const projectData = this.getProjectData();
    
    // Ensure name is always a string
    if (!projectData.name) {
      projectData.name = this.mapName || 'Untitled Map';
    }
    
    // Save via Electron API (cast to bypass strict type checking)
    if (window.electronAPI?.saveMapProject) {
      await (window.electronAPI.saveMapProject as (path: string, data: unknown) => Promise<boolean>)(targetPath, projectData);
    }
  }

  // Save complete project data
  public async saveProjectData(projectPath: string, options?: { mapName?: string }): Promise<boolean> {
    if (this.isTabSwitching) {
      console.warn('saveProjectData skipped because a tab switch is in progress');
      return false;
    }
    // No map yet: there is nothing to save, and writing would create an empty
    // "Untitled Map" file (the phantom map bug).
    if (!this.hasMap()) {
      console.warn('saveProjectData skipped because no map is open yet');
      return false;
    }
    try {
      // Log the state of all layer data BEFORE starting the save
      try {
        for (const layer of this.tileLayers) {
          const nonZero = layer.data.filter(v => v > 0).length;
          if (nonZero > 0) {
            const activeTabId = this.layerActiveTabId.get(layer.type);
            debugLog(`[SAVE-PRE] layer="${layer.type}" has ${nonZero} painted tiles, activeTab=${activeTabId}`);
          }
        }
      } catch (_e) { void _e; }

      // Use getProjectData() to ensure all data (including layerTabs) is included
      await this.ensureTilesetsLoaded();
      const projectData = this.getProjectData();
      if (options?.mapName && options.mapName.trim()) {
        projectData.name = options.mapName.trim();
      }
      debugLog('Project data prepared:', {
        name: projectData.name,
        tilesetCount: Object.keys(projectData.tilesetImages || {}).length,
        layerCount: (projectData.layers || []).length,
        layerTabsCount: Object.keys(projectData.layerTabs || {}).length,
        activeTabsCount: Object.keys(projectData.layerActiveTabId || {}).length
      });

      // Save using Electron API if available
      if (window.electronAPI?.saveMapProject) {
        // Ensure name is always a string for ProjectMapData type
        const safeProjectData = {
          ...projectData,
          name: projectData.name || 'Untitled Map',
          width: projectData.width ?? 20,
          height: projectData.height ?? 15,
          tileSize: projectData.tileSize ?? 32,
          layers: projectData.layers || [],
          objects: projectData.objects || [],
          tilesets: projectData.tilesets || [],
          tilesetImages: projectData.tilesetImages || {},
          version: projectData.version || '1.0'
        };
        const success = await window.electronAPI.saveMapProject(projectPath, safeProjectData);
        if (success) this.markAsSaved();
        return success;
      } else {
        debugLog('Falling back to localStorage save...');
        // Fallback for web - just save to localStorage
        this.saveToLocalStorage();
        this.markAsSaved();
        return true;
      }
    } catch (_error) {
      void _error;
      return false;
    }
  }

  // Return the current project data without writing to disk. This mirrors the
  // structure used by saveProjectData but is returned directly so the UI can
  // persist an in-memory snapshot (for tabs) without requiring a file save.
  /** Preset identity used to reattach a stable instance id after reload. */
  private studioPresetKey(object: MapObject): string {
    if (object.type === 'npc') return npcFileForActor(object);
    if (object.type === 'enemy') {
      const props = (object.properties || {}) as Record<string, unknown>;
      const raw = String(props.enemyFilename || props.sourcePath || '').replace(/\\/g, '/');
      return raw || `enemies/${object.category || enemyCategoryForObject(object)}.txt`;
    }
    const props = (object.properties || {}) as Record<string, unknown>;
    return normalizeEventScriptPath(String(props.script || '')) || `event/${object.name || 'event'}`;
  }

  public getProjectData(): EditorProjectData {
    // CRITICAL: Sync current layer's painting data to the active tab before saving
    // This ensures any unpainted tiles are included in the save
    for (const layerType of this.layerTabs.keys()) {
      const activeTabId = this.layerActiveTabId.get(layerType);
      if (activeTabId !== undefined) {
        const tabs = this.layerTabs.get(layerType);
        const activeTab = tabs?.find(t => t.id === activeTabId);
        const layer = this.tileLayers.find(l => l.type === layerType);
        
        if (activeTab && layer) {
          // Save the current layer's painted tiles to the active tab
          activeTab.data = [...layer.data];
          debugLog(`[SAVE-SYNC] Synced painting data for tab ${activeTabId} (${activeTab.data.filter(v => v > 0).length} painted tiles)`);
        }
      }
    }

    const tilesetImages: Record<string, string> = {};
    const tilesets: SavedTilesetEntry[] = [];
    
    // Collect layer types that have tabs with tilesets - we'll skip these in the legacy layerTilesets loop
    // because their tilesets will be saved with unique keys from the layerTabs loop below
    const layersWithTabTilesets = new Set<string>();
    for (const [layerType, tabs] of this.layerTabs.entries()) {
      for (const t of tabs) {
        if (t.tileset && t.tileset.fileName) {
          layersWithTabTilesets.add(layerType);
          break;
        }
      }
    }

    for (const [layerType, tileset] of this.layerTilesets.entries()) {
      // Skip this layer if it has tabs with tilesets - they'll be saved with unique keys below
      if (layersWithTabTilesets.has(layerType)) {
        debugLog('getProjectData: skipping layerTilesets entry (has tab tilesets)', { layerType });
        continue;
      }
      const fileName = tileset.fileName || null;
      const hasImage = !!tileset.image;
      const preloaded = fileName ? this._preloadedTilesetImages.get(fileName) : undefined;

      // Extract just the filename (not full path) for the key in tilesetImages
      const justFileName = fileName ? fileName.split('/').pop()?.split('\\').pop() || fileName : null;

      debugLog('getProjectData: examining tileset entry', { layerType, fileName, justFileName, hasImage, hasPreloaded: !!preloaded, sourcePath: tileset.sourcePath });

      // If no fileName available skip
      if (!justFileName) {
        debugLog('getProjectData: skipping tileset (no fileName)', { layerType });
        continue;
      }
      // Skip internal files (collision etc)
      if (this.isInternalTilesetFile(justFileName)) {
        debugLog('getProjectData: skipping internal tileset file', { layerType, justFileName });
        continue;
      }

      // Prefer live image, fallback to preloaded image cache
      let imageToUse: HTMLImageElement | undefined;
      if (tileset.image) imageToUse = tileset.image as HTMLImageElement;
      else if (preloaded) imageToUse = preloaded as HTMLImageElement;

      if (!imageToUse) {
        debugLog('getProjectData: no image available for tileset, skipping', { layerType, justFileName });
        continue;
      }

      try {
        tilesetImages[justFileName] = this.canvasToDataURL(imageToUse);
      } catch (_err) {
        void _err;
        continue;
      }

      tilesets.push({
        layerType,
        fileName: justFileName,
        name: justFileName.replace(/\.[^/.]+$/, ''),
        columns: tileset.columns,
        rows: tileset.rows,
        count: tileset.count,
        tileWidth: tileset.tileWidth ?? this.tileSizeX,
        tileHeight: tileset.tileHeight ?? this.tileSizeY,
        spacing: tileset.spacing ?? 0,
        margin: tileset.margin ?? 0,
        sourcePath: tileset.sourcePath ?? null,
        detectedTiles: this.getDetectedTilesForLayer(layerType)
      });
    }

    if (this.layerTilesets.size === 0 && this.tilesetFileName) {
      // Legacy/global tileset fallback: prefer live image, else check preloaded cache
      const legacyPreloaded = this._preloadedTilesetImages.get(this.tilesetFileName);
      const legacyImage = this.tilesetImage || legacyPreloaded;
      if (legacyImage) {
        try {
          tilesetImages[this.tilesetFileName] = this.canvasToDataURL(legacyImage);
        } catch (_err) { void _err; }
        tilesets.push({
          fileName: this.tilesetFileName,
          name: this.tilesetFileName.replace(/\.[^/.]+$/, ''),
          columns: this.tilesetColumns || Math.max(1, Math.floor((legacyImage as HTMLImageElement).width / this.tileSizeX)),
          rows: this.tilesetRows || Math.max(1, Math.floor((legacyImage as HTMLImageElement).height / this.tileSizeY)),
          count: this.tileCount || Math.max(1, (this.tilesetColumns || 1) * (this.tilesetRows || 1)),
          tileWidth: this.tilesetTileWidth ?? this.tileSizeX,
          tileHeight: this.tilesetTileHeight ?? this.tileSizeY,
          spacing: this.tilesetSpacing ?? 0,
          margin: this.tilesetMargin ?? 0,
          sourcePath: this.tilesetSourcePath ?? null,
          detectedTiles: Array.from(this.detectedTileData.entries())
        });
      } else {
        debugLog('getProjectData: legacy tileset file present but no image available', { file: this.tilesetFileName });
      }
    }

    const projectData: EditorProjectData = {
      name: this.mapName,
      width: this.mapWidth,
      height: this.mapHeight,
      tileSize: this.tileSizeX,
      tileHeight: this.tileSizeY,
      orientation: this.orientation,
      backgroundColor: this.mapBackgroundColor,
      parallax: this.mapParallax,
      fogofwar: this.mapFog,
      save_fogofwar: this.mapSaveFog,
      procgen_type: this.mapProcgenType,
      procgen_unique_status: this.mapProcgenUnique,
      procgen_reset_status: this.mapProcgenReset,
      layers: this.getLayers(),
      objects: this.getMapObjects(),
      tilesets: tilesets.length > 0 ? tilesets : undefined,
      tilesetImages: Object.keys(tilesetImages).length > 0 ? tilesetImages : undefined,
      minimap: this.generateMinimapDataUrl?.() ?? undefined,
      minimapMode: this.minimapMode,
      version: '1.0',
      detectedTileData: this.detectedTileData.size > 0 ? Array.from(this.detectedTileData.entries()) : undefined,
      isStartingMap: this.isStartingMap,
      lastSaved: new Date().toISOString(),
      activeLayerId: this.activeLayerId,
      heroX: this.heroX,
      heroY: this.heroY
    };

    // Serialize per-layer tabs (tab names, per-tab painting data, tab-specific tileset metadata, detected tiles)
    // NOTE: Collision layer is NOT saved - it uses only the built-in collision tileset
    try {
      const tabsObj: Record<string, Array<{ id: number; name?: string; data?: number[]; tileset?: SavedTilesetEntry; detectedTiles?: SerializedDetectedTile[] }>> = {};
      for (const [layerType, tabs] of this.layerTabs.entries()) {
        // Skip collision layer - it should never have tabs
        if (layerType === COLLISION_LAYER_TYPE) continue;
        tabsObj[layerType] = tabs.map(t => {
          const ser: { id: number; name?: string; data?: number[]; tileset?: SavedTilesetEntry; detectedTiles?: SerializedDetectedTile[] } = { id: t.id, name: t.name };
          
          // Save per-tab painting data
          if (t.data && t.data.length > 0) {
            ser.data = [...t.data];
            debugLog(`[SAVE] Tab ${t.id} (${t.name}): saving ${t.data.filter(v => v > 0).length} painted tiles`);
          }
          
          if (t.tileset) {
            // Embed the tab's tileset image into tilesetImages if available
            const fileName = t.tileset.fileName;
            // Extract just the filename (not full path) for the key in tilesetImages
            let justFileName = fileName ? fileName.split('/').pop()?.split('\\').pop() || fileName : '';
            
            // Strip any existing unique key prefix (e.g., "background_tab8_tileset.png" -> "tileset.png")
            // This prevents the key from being duplicated on re-save
            const uniqueKeyPattern = /^[a-zA-Z]+_tab\d+_/;
            while (uniqueKeyPattern.test(justFileName)) {
              justFileName = justFileName.replace(uniqueKeyPattern, '');
            }
            
            // Use unique key with layer type and tab ID to prevent collisions
            const uniqueKey = justFileName ? `${layerType}_tab${t.id}_${justFileName}` : '';
            if (uniqueKey && t.tileset.image && !this.isInternalTilesetFile(justFileName)) {
              try {
                // Always save with unique key (overwrite if exists)
                tilesetImages[uniqueKey] = this.canvasToDataURL(t.tileset.image as HTMLImageElement);
                debugLog(`[SAVE] Saving tileset image with key: ${uniqueKey}`);
              } catch { void 0; }
            }

            ser.tileset = {
              fileName: uniqueKey || justFileName || '', // Store the unique key as fileName for lookup during load
              name: (justFileName || '').replace(/\.[^/.]+$/, ''),
              columns: t.tileset.columns,
              rows: t.tileset.rows,
              count: t.tileset.count,
              tileWidth: t.tileset.tileWidth,
              tileHeight: t.tileset.tileHeight,
              spacing: t.tileset.spacing,
              margin: t.tileset.margin,
              sourcePath: t.tileset.sourcePath ?? null,
              tileSource: t.tileset.tileSource,
              detectedTiles: t.detectedTiles ? Array.from(t.detectedTiles.entries()) : undefined,
              originX: (t.tileset as unknown as { originX?: number }).originX,
              originY: (t.tileset as unknown as { originY?: number }).originY
            };
          } else if (t.detectedTiles && t.detectedTiles.size > 0) {
            ser.detectedTiles = Array.from(t.detectedTiles.entries());
          }
          return ser;
        });
      }
      if (Object.keys(tabsObj).length > 0) {
        projectData.layerTabs = tabsObj;
      } else { void 0; }
      // Per-cell slot reference (tileset fileName) so paintings from different slots survive reload
      const cellKeysObj: Record<string, Array<string | null>> = {};
      for (const [k, v] of this.layerCellTilesetKey.entries()) {
        if (v.some(x => x)) cellKeysObj[k] = [...v];
      }
      (projectData as unknown as { layerCellTilesetKeys?: Record<string, Array<string | null>> }).layerCellTilesetKeys = cellKeysObj;

      // Save active tab ids (skip collision layer - it should never have tabs)
      const activeObj: Record<string, number> = {};
      for (const [k, v] of this.layerActiveTabId.entries()) {
        // Skip collision layer - it should never have tabs
        if (k === COLLISION_LAYER_TYPE) continue;
        activeObj[k] = v;
      }
      if (Object.keys(activeObj).length > 0) {
        projectData.layerActiveTabId = activeObj;
      }

      // After the tabs loop has populated tilesetImages, assign it back to projectData.
      // (projectData.tilesetImages was set to undefined at construction time because tilesetImages
      // was empty then; the tabs loop fills it afterward, so we must re-assign here.)
      if (Object.keys(tilesetImages).length > 0) {
        projectData.tilesetImages = tilesetImages;
      }
    } catch { void 0; }

    // Debug summary: don't print full data URLs (they're large). Log counts and filename sizes.
    try {
      const imageKeys = Object.keys(projectData.tilesetImages || {});
      const imgSummary = imageKeys.map(k => ({ file: k, size: (projectData.tilesetImages?.[k]?.length ?? 0) }));
      debugLog('getProjectData: summary', { tilesetCount: tilesets.length, tilesetImageCount: imageKeys.length, imgSummary });
    } catch (_err) {
      void _err;
    }

    // Serialize placed sprite objects only during transition when no objectInstances exist.
    // Once instances are present, avoid writing legacy sprite objects back out.
    if (this.placedSpriteObjects.size > 0 && this.objectInstances.size === 0) {
      const spriteObj: NonNullable<EditorProjectData['placedSpriteObjects']> = {};
      for (const [layerType, objs] of this.placedSpriteObjects.entries()) {
        if (objs.length > 0) {
          spriteObj[layerType] = objs.map(o => ({ ...o }));
        }
      }
      if (Object.keys(spriteObj).length > 0) {
        projectData.placedSpriteObjects = spriteObj;
      }
    }

    // Phase 1: Serialize asset records and object instances
    if (this.assetRecords.size > 0) {
      projectData.assetRecords = Array.from(this.assetRecords.values());
      debugLog(`[SAVE] Serialized ${projectData.assetRecords.length} asset records`);
    }
    if (this.objectInstances.size > 0) {
      projectData.objectInstances = Array.from(this.objectInstances.values());
      debugLog(`[SAVE] Serialized ${projectData.objectInstances.length} object instances`);
    }
    if (this.paintMode) {
      projectData.paintMode = this.paintMode;
    }

    // Phase 7: Bump schema to indicate object-instance migration support.
    projectData.dataSchemaVersion = '1.2';
    projectData.dataSchemaRevision = 2;

    return projectData;
  }

  // ============================================================================
  // Phase 2: Asset Record & Object Instance Accessors
  // ============================================================================

  private getSpatialCellKey(x: number, y: number): string {
    return `${x},${y}`;
  }

  private getAssetFootprint(asset: AssetRecord): { width: number; height: number } {
    return {
      width: Math.max(1, asset.footprintWidth ?? 1),
      height: Math.max(1, asset.footprintHeight ?? 1)
    };
  }

  private getCollisionFootprintSize(instance: ObjectInstance, asset: AssetRecord): { width: number; height: number } {
    return {
      width: Math.max(1, instance.collisionFootprintWidth ?? asset.collisionFootprintWidth ?? asset.footprintWidth ?? 1),
      height: Math.max(1, instance.collisionFootprintHeight ?? asset.collisionFootprintHeight ?? asset.footprintHeight ?? 1)
    };
  }

  private deindexObjectInstance(instanceId: string): void {
    const occupied = this.objectInstanceIndexCells.get(instanceId);
    if (!occupied) return;
    for (const cellKey of occupied) {
      const ids = this.objectInstanceCellIndex.get(cellKey);
      if (!ids) continue;
      ids.delete(instanceId);
      if (ids.size === 0) {
        this.objectInstanceCellIndex.delete(cellKey);
      }
    }
    this.objectInstanceIndexCells.delete(instanceId);
  }

  private indexObjectInstance(instance: ObjectInstance): void {
    const asset = this.assetRecords.get(instance.assetRecordId);
    if (!asset) return;

    const footprint = this.getAssetFootprint(asset);
    const occupied: string[] = [];
    for (let dx = 0; dx < footprint.width; dx++) {
      for (let dy = 0; dy < footprint.height; dy++) {
        const cellKey = this.getSpatialCellKey(instance.gridX + dx, instance.gridY + dy);
        let ids = this.objectInstanceCellIndex.get(cellKey);
        if (!ids) {
          ids = new Set<string>();
          this.objectInstanceCellIndex.set(cellKey, ids);
        }
        ids.add(instance.id);
        occupied.push(cellKey);
      }
    }
    this.objectInstanceIndexCells.set(instance.id, occupied);
  }

  private rebuildObjectInstanceSpatialIndex(): void {
    this.objectInstanceCellIndex.clear();
    this.objectInstanceIndexCells.clear();
    for (const instance of this.objectInstances.values()) {
      this.indexObjectInstance(instance);
    }
  }

  private migrateLegacyPlacedSpriteObjectsToInstances(): { migratedAssets: number; migratedInstances: number } {
    const legacyAssetIdBySignature = new Map<string, string>();
    let migratedAssets = 0;
    let migratedInstances = 0;

    for (const [layerType, legacyObjects] of this.placedSpriteObjects.entries()) {
      if (!Array.isArray(legacyObjects) || legacyObjects.length === 0) continue;
      const layer = this.tileLayers.find(l => l.type === layerType);
      if (!layer) continue;

      for (const legacyObj of legacyObjects) {
        const signature = [
          layerType,
          legacyObj.tilesetKey ?? 'legacy',
          legacyObj.sourceX,
          legacyObj.sourceY,
          legacyObj.width,
          legacyObj.height
        ].join('|');

        let assetId = legacyAssetIdBySignature.get(signature);
        if (!assetId) {
          assetId = `asset_${this.nextAssetRecordId++}`;
          const nowIso = new Date().toISOString();
          const asset: AssetRecord = {
            id: assetId,
            profileId: `legacy_${legacyObj.tilesetKey ?? layerType}`,
            name: `Migrated ${layerType} asset`,
            sourceX: legacyObj.sourceX,
            sourceY: legacyObj.sourceY,
            width: legacyObj.width,
            height: legacyObj.height,
            originX: Math.floor(legacyObj.width / 2),
            originY: legacyObj.height,
            anchorX: 1,
            anchorY: 1,
            footprintWidth: Math.max(1, Math.ceil(legacyObj.width / this.tileSizeX)),
            footprintHeight: Math.max(1, Math.ceil(legacyObj.height / this.tileSizeY)),
            category: layerType === 'collision' ? 'collision' : (layerType === 'background' ? 'ground' : 'object'),
            detectionConfidence: 1,
            userVerified: true,
            createdAt: nowIso,
            lastModified: nowIso
          };
          this.assetRecords.set(assetId, asset);
          legacyAssetIdBySignature.set(signature, assetId);
          migratedAssets++;
        }

        const instance: ObjectInstance = {
          id: `obj_${this.nextObjectInstanceId++}`,
          assetRecordId: assetId,
          gridX: legacyObj.anchorX,
          gridY: legacyObj.anchorY,
          layerId: layer.id.toString(),
          properties: {
            migratedFromLegacy: true,
            legacySpriteObjectId: legacyObj.id
          },
          createdAt: new Date().toISOString()
        };
        this.objectInstances.set(instance.id, instance);
        migratedInstances++;
      }
    }

    if (migratedInstances > 0) {
      this.rebuildObjectInstanceSpatialIndex();
    }

    return { migratedAssets, migratedInstances };
  }

  /**
   * Add or update an asset record
   */
  public addAssetRecord(asset: AssetRecord): void {
    if (!asset.id) {
      asset.id = `asset_${this.nextAssetRecordId++}`;
    } else {
      const m = String(asset.id).match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n) && n >= this.nextAssetRecordId) {
          this.nextAssetRecordId = n + 1;
        }
      }
    }
    this.assetRecords.set(asset.id, asset);
    // Asset footprint/category edits can affect indexed bounds; rebuild to avoid stale occupancy.
    this.rebuildObjectInstanceSpatialIndex();
    debugLog(`[ASSET] Added asset record: ${asset.id} (${asset.name || 'unnamed'})`);
  }

  /**
   * Get a single asset record by ID
   */
  public getAssetRecord(id: string): AssetRecord | undefined {
    return this.assetRecords.get(id);
  }

  /**
   * Get all asset records
   */
  public getAllAssetRecords(): AssetRecord[] {
    return Array.from(this.assetRecords.values());
  }

  /**
   * Add or update an object instance
   */
  public addObjectInstance(instance: ObjectInstance): void {
    if (instance.id) {
      this.deindexObjectInstance(instance.id);
    }
    if (!instance.id) {
      instance.id = `obj_${this.nextObjectInstanceId++}`;
    } else {
      const m = String(instance.id).match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n) && n >= this.nextObjectInstanceId) {
          this.nextObjectInstanceId = n + 1;
        }
      }
    }
    this.objectInstances.set(instance.id, instance);
    this.indexObjectInstance(instance);
  }

  /**
   * Get a single object instance by ID
   */
  public getObjectInstance(id: string): ObjectInstance | undefined {
    return this.objectInstances.get(id);
  }

  /**
   * Get all object instances
   */
  public getAllObjectInstances(): ObjectInstance[] {
    return Array.from(this.objectInstances.values());
  }

  /**
   * Get all object instances on a specific layer
   */
  public getObjectInstancesByLayer(layerId: string): ObjectInstance[] {
    const matches: ObjectInstance[] = [];
    for (const inst of this.objectInstances.values()) {
      if (inst.layerId === layerId) matches.push(inst);
    }
    return matches;
  }

  /**
   * Remove an object instance by ID
   */
  public removeObjectInstance(id: string): boolean {
    this.deindexObjectInstance(id);
    const success = this.objectInstances.delete(id);
    return success;
  }

  /**
   * Set the current paint mode
   */
  public setPaintMode(mode: PaintMode): void {
    if (this.paintMode !== mode) {
      this.paintMode = mode;
      debugLog(`[PAINT] Paint mode changed to: ${mode}`);
    }
  }

  /**
   * Get the current paint mode
   */
  public getPaintMode(): PaintMode {
    return this.paintMode;
  }

  private resolveOrCreateAssetRecordForGid(gid: number, layerType: string): AssetRecord | undefined {
    const tabs = this.layerTabs.get(layerType) || [];
    const activeTabId = this.layerActiveTabId.get(layerType);
    const activeTab = tabs.find(t => t.id === activeTabId);
    const tileData = activeTab?.detectedTiles?.get(gid) || this.detectedTileData.get(gid);
    if (!tileData) return undefined;

    const tilesetKey = activeTab?.tileset?.fileName ?? this.getActiveSlotTilesetKey(layerType);
    const profileId = tilesetKey ? `profile_${tilesetKey}` : `profile_${layerType}`;

    // The same local gid exists in every slot with its own source rect, so a
    // slot keeps its own asset record; only records from the same slot are reused.
    // Ids are `asset_<gid>` or `asset_<gid>_<n>`, so walk them instead of the map.
    let id = `asset_${gid}`;
    for (let suffix = 1; ; suffix += 1) {
      const existing = this.getAssetRecord(id);
      if (!existing) break;
      const sameSlot = existing.tilesetKey
        ? existing.tilesetKey === tilesetKey
        : existing.profileId === profileId;
      if (sameSlot) return existing;
      id = `asset_${gid}_${suffix + 1}`;
    }

    const asset: AssetRecord = {
      id,
      profileId,
      tilesetKey: tilesetKey ?? undefined,
      name: `Asset ${gid}`,
      sourceX: tileData.sourceX,
      sourceY: tileData.sourceY,
      width: tileData.width,
      height: tileData.height,
      originX: tileData.originX ?? Math.floor(tileData.width / 2),
      originY: tileData.originY ?? tileData.height,
      anchorX: 1,
      anchorY: 1,
      footprintWidth: 1,
      footprintHeight: 1,
      category: layerType === 'object' ? 'object' : 'ground',
      detectionConfidence: 0.95,
      userVerified: false,
      createdAt: new Date().toISOString(),
      lastModified: new Date().toISOString()
    };

    this.addAssetRecord(asset);
    return asset;
  }

  private getEffectivePaintModeForLayer(layerType: string): PaintMode {
    return layerType === 'object' ? 'object' : 'ground';
  }

  /**
   * Get all object instances at or overlapping a specific grid coordinate
   * Phase 6: Used for collision/selection/eraser targeting with footprint-based bounds
   */
  public getObjectInstancesAtGridCoord(gridX: number, gridY: number): ObjectInstance[] {
    const ids = this.objectInstanceCellIndex.get(this.getSpatialCellKey(gridX, gridY));
    if (!ids || ids.size === 0) return [];
    const instances: ObjectInstance[] = [];
    for (const id of ids) {
      const inst = this.objectInstances.get(id);
      if (inst) instances.push(inst);
    }
    return instances;
  }

  /**
   * Get collision footprint for a grid cell
   * Phase 6: Returns the footprint cells occupied by collision assets at this location
   */
  public getCollisionFootprint(gridX: number, gridY: number): Array<{ x: number; y: number }> {
    const footprint: Array<{ x: number; y: number }> = [];
    
    // Check for ObjectInstances with collision footprints
    const instances = this.getObjectInstancesAtGridCoord(gridX, gridY);
    for (const instance of instances) {
      const asset = this.assetRecords.get(instance.assetRecordId);
      if (!asset) continue;

      const collisionSize = this.getCollisionFootprintSize(instance, asset);
      const footprintWidth = collisionSize.width;
      const footprintHeight = collisionSize.height;

      for (let fx = 0; fx < footprintWidth; fx++) {
        for (let fy = 0; fy < footprintHeight; fy++) {
          footprint.push({ x: instance.gridX + fx, y: instance.gridY + fy });
        }
      }
    }

    return footprint;
  }

  // Ensure any tileset images currently loading are finished before
  // producing a snapshot. This helps avoid race conditions where
  // `getProjectData()` is called while images are still in-flight.
  public async ensureTilesetsLoaded(timeoutMs = 2000): Promise<void> {
    const waiters: Promise<void>[] = [];

    const pushIfLoading = (img?: HTMLImageElement) => {
      if (!img) return;
      if (img.complete) return;
      waiters.push(new Promise<void>((resolve) => {
        const onFinish = () => {
          img.removeEventListener('load', onFinish);
          img.removeEventListener('error', onFinish);
          resolve();
        };
        img.addEventListener('load', onFinish);
        img.addEventListener('error', onFinish);
      }));
    };

    // Check per-layer tilesets
    try {
      for (const [, ts] of this.layerTilesets.entries()) {
        pushIfLoading(ts.image as HTMLImageElement | undefined);
      }
    } catch {
      // ignore
    }

    // Check single/global tileset image as fallback
    try {
      pushIfLoading(this.tilesetImage as HTMLImageElement | undefined);
    } catch {
      // ignore
    }

    if (waiters.length === 0) return;

    // Promise that resolves when all images finish or when timeout elapses
    await Promise.race([
      Promise.all(waiters).then(() => undefined),
      new Promise<void>((resolve) => setTimeout(resolve, timeoutMs))
    ]);
  }

  // Allow external code to provide a mapping of filename -> dataURL so the
  // editor can pre-load images that might not be present on disk yet (e.g.
  // in-memory tab snapshots). This will create Image objects and keep them
  // in a small cache so subsequent operations can use them.
  private _preloadedTilesetImages: Map<string, HTMLImageElement> = new Map();

  public setTilesetImages(images: Record<string, string>): void {
    try {
      for (const [file, dataUrl] of Object.entries(images)) {
        try {
          if (!dataUrl) continue;
          const existing = this._preloadedTilesetImages.get(file);
          if (existing && existing.src === dataUrl && existing.complete) continue;
          const img = new Image();
          img.onload = () => {
            debugLog('Preloaded tileset image:', file, img.width + 'x' + img.height);
            this._preloadedTilesetImages.set(file, img);
          };
          img.onerror = () => {
            
          };
          img.src = dataUrl;
        } catch (_e) { void _e; }
      }
    } catch (_e) { void _e; }
  }

  // Helper to return the active layer's type (null if none)
  public getActiveLayerType(): string | null {
    try {
      const active = this.tileLayers.find(l => l.id === this.activeLayerId);
      return active ? active.type : null;
    } catch {
      return null;
    }
  }

  private updateSaveStatus(status: 'saving' | 'saved' | 'error' | 'unsaved' | 'backed-up'): void {
    if (this.saveStatusCallback) {
      this.saveStatusCallback(status);
    }
  }

  public getUnsavedChanges(): boolean {
    return this.hasUnsavedChanges;
  }

  public getLastSaveTime(): number {
    return this.lastSaveTimestamp;
  }

  // Force immediate save
  public forceSave(): void {
    if (this.autoSaveTimeout) {
      clearTimeout(this.autoSaveTimeout);
    }
    this.performAutoSave();
  }

  // Object management methods
  private notifyObjectsChanged(): void {
    this.bumpContentVersion();
    if (this.objectsChangedCallback) {
      this.objectsChangedCallback(this.getMapObjects());
    }
  }

  private calculateNextObjectId(objects: MapObject[]): number {
    if (!objects.length) {
      return 1;
    }
    return objects.reduce((maxId, obj) => Math.max(maxId, typeof obj.id === 'number' ? obj.id : 0), 0) + 1;
  }

  private normalizeLoadedObjects(objects: MapObject[] | null | undefined): MapObject[] {
    if (!Array.isArray(objects)) {
      return [];
    }

    return objects.map((object, index) => {
      const normalized: MapObject = {
        ...object,
        id: typeof object.id === 'number' && !Number.isNaN(object.id) ? object.id : index + 1,
        studioId: typeof object.studioId === 'string' && object.studioId ? object.studioId : newStudioInstanceId(),
        width: typeof object.width === 'number' && object.width > 0 ? object.width : 1,
        height: typeof object.height === 'number' && object.height > 0 ? object.height : 1,
        properties: object.properties || {}
      };

      if (normalized.category === 'npc' || normalized.type === 'npc') {
        normalized.category = 'npc';
        normalized.type = 'npc';
        normalized.wander_radius = 0;
        // On a placement, `direction` is the engine's map-facing key. Older
        // Studio projects also kept it in map_direction or spawn_direction; promote
        // one of those only when direction is absent, then drop the alias.
        const properties = { ...normalized.properties };
        const preferredDirection =
          properties.map_direction != null && properties.map_direction !== '' ? properties.map_direction :
          properties.spawn_direction != null && properties.spawn_direction !== '' ? properties.spawn_direction :
          properties.direction != null && properties.direction !== '' ? properties.direction : null;
        if (preferredDirection != null) {
          properties.direction = preferredDirection;
        }
        delete properties.map_direction;
        delete properties.spawn_direction;
        normalized.properties = properties;
      } else if (normalized.category === 'creature' || normalized.type === 'enemy') {
        normalized.type = 'enemy';
        if (normalized.category === 'creature') delete normalized.category;
      }

      return normalized;
    });
  }

  public addMapObject(type: 'event' | 'enemy' | 'npc', x: number, y: number, width: number = 1, height: number = 1): MapObject {
    const object: MapObject = {
      id: this.nextObjectId++,
      studioId: newStudioInstanceId(),
      presetId: newStudioInstanceId(),
      name: defaultActorName(type, this.objects),
      type: type,
      x: x,
      y: y,
      width: width,
      height: height,
      properties: {}
    };

    // Set default properties based on type
    if (type === 'event') {
      object.activate = 'on_trigger';
      object.hotspot = 'location';
    } else if (type === 'enemy') {
      object.level = 1;
      object.number = 1;
      object.wander_radius = 4;
    } else if (type === 'npc') {
      object.category = 'npc';
      object.wander_radius = 0;
    }

    if (type === 'npc' || type === 'enemy') this.objects.unshift(object);
    else this.objects.push(object);
    this.saveState();
    this.notifyObjectsChanged();
    return object;
  }

  public removeMapObject(objectId: number): boolean {
    const index = this.objects.findIndex(obj => obj.id === objectId);
    if (index >= 0) {
      this.objects.splice(index, 1);
      if (this.selectedObject?.id === objectId) {
        this.selectedObject = null;
      }
      this.saveState();
      this.notifyObjectsChanged();
      return true;
    }
    return false;
  }

  public updateMapObject(objectId: number, updates: Partial<MapObject>, options?: { recordHistory?: boolean }): boolean {
    const object = this.objects.find(obj => obj.id === objectId);
    if (object) {
      Object.assign(object, updatesWithSyncedLocation(object, updates));
      if (options?.recordHistory !== false) {
        this.saveState();
        this.notifyObjectsChanged();
      }
      return true;
    }
    return false;
  }

  public getMapObjects(): MapObject[] {
    return [...this.objects];
  }

  public reorderMapObjects(fromIndex: number, toIndex: number): void {
    if (fromIndex < 0 || fromIndex >= this.objects.length || toIndex < 0 || toIndex >= this.objects.length || fromIndex === toIndex) return;
    const [item] = this.objects.splice(fromIndex, 1);
    this.objects.splice(toIndex, 0, item);
    this.saveState();
    this.notifyObjectsChanged();
  }

  public getObjectsAtPosition(x: number, y: number): MapObject[] {
    return this.objects.filter(obj => obj.x === x && obj.y === y);
  }

  public isHeroAtPosition(x: number, y: number): boolean {
    return this.heroX === x && this.heroY === y;
  }

  public setHeroPosition(x: number, y: number): void {
    this.heroX = Math.max(0, Math.min(x, this.mapWidth - 1));
    this.heroY = Math.max(0, Math.min(y, this.mapHeight - 1));
    this.saveState();
    this.draw();
  }

  public getHeroPosition(): { x: number, y: number } {
    return { x: this.heroX, y: this.heroY };
  }

  private updateCursorForHover(): void {
    if (this.isDraggingActor) {
      const outOfBounds = this.hoverX < 0 || this.hoverY < 0 || this.hoverX >= this.mapWidth || this.hoverY >= this.mapHeight;
      const actor = this.objects.find(obj => obj.id === this.draggingActorId);
      const npcConflict = actor?.type === 'npc' && this.objects.some(
        obj => obj.type === 'npc' && obj.id !== actor.id && obj.x === this.hoverX && obj.y === this.hoverY
      );
      this.mapCanvas.style.cursor = outOfBounds || npcConflict ? 'not-allowed' : 'move';
      return;
    }

    // Check if we're hovering over the hero position
    if (this.isHeroAtPosition(this.hoverX, this.hoverY)) {
      this.mapCanvas.style.cursor = 'move';
      this.showHeroTooltip();
      return;
    }

    const actorPlaceholder = this.getDraggableActorAt(this.hoverX, this.hoverY);
    if (actorPlaceholder) {
      const actorLayerType = this.getActorLayerType(actorPlaceholder);
      if (actorLayerType) {
        this.mapCanvas.style.cursor = 'move';
        this.showActorTooltip(actorPlaceholder, actorLayerType);
        return;
      }
    }

    // Check if we're hovering over an event object
      const eventsAtHover = this.objects.filter(
        obj => obj.type === 'event' && obj.x >= 0 && obj.y >= 0 &&
          this.hoverX >= obj.x && this.hoverX < obj.x + obj.width &&
          this.hoverY >= obj.y && this.hoverY < obj.y + obj.height
      );
      if (eventsAtHover.length > 0) {
        // Clamp hoveredEventIndex
        if (this.hoveredEventIndex >= eventsAtHover.length) this.hoveredEventIndex = 0;
        const eventAtHover = eventsAtHover[this.hoveredEventIndex];
        this.mapCanvas.style.cursor = 'move';
        this.showObjectTooltip(eventAtHover, eventsAtHover.length);
        return;
      }
      this.hoveredEventIndex = 0;
    // Check if we're hovering over an object on an interactive layer
    const activeLayer = this.getActiveLayer();
    const interactiveLayers = ['enemy', 'npc', 'object', 'event', 'background'];
    
    if (activeLayer && interactiveLayers.includes(activeLayer.type)) {
      const objectsAtPosition = this.getObjectsAtPosition(this.hoverX, this.hoverY);
      if (objectsAtPosition.length > 0) {
        this.mapCanvas.style.cursor = 'pointer';
        this.showObjectTooltip(objectsAtPosition[0]);
        return;
      }
    }
    
    // Default cursor behavior
    if (this.spacePressed) {
      this.mapCanvas.style.cursor = this.isPanning ? 'grabbing' : 'grab';
    } else {
      this.mapCanvas.style.cursor = 'crosshair';
    }
    this.hideObjectTooltip();
  }

  private showObjectTooltip(object: MapObject, eventCount: number = 1): void {
    // Create or update tooltip
    let tooltip = document.getElementById('object-tooltip') as HTMLElement;
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.id = 'object-tooltip';
      tooltip.style.position = 'absolute';
      tooltip.style.background = '#000000'; // Black background
      tooltip.style.padding = '6px 8px'; // Slightly adjusted padding
      tooltip.style.borderRadius = '6px'; // Shadcn style border radius
      tooltip.style.fontSize = '12px'; // Standard smaller text
      tooltip.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'; 
      tooltip.style.lineHeight = '1.4'; // Normal line height
      tooltip.style.pointerEvents = 'none';
      tooltip.style.zIndex = '1000';
      tooltip.style.border = '1px solid rgba(156, 163, 175, 0.5)'; // Light gray stroke
      tooltip.style.boxShadow = '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)'; // Tailwind shadow-md
      document.body.appendChild(tooltip);
    }

// Lucide MousePointerClick SVG
      const mouseIcon = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display: inline-block; vertical-align: middle; margin-right: 4px;">
          <path d="M14 4.1 12 6" />
          <path d="m5.1 8-2.9-.8" />
          <path d="m6 12-1.9 2" />
          <path d="M7.2 2.2 8 5.1" />
          <path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z" />
        </svg>
      `;

      // Update tooltip content - larger bold name at top, smaller action text below
      const typeDisplay = object.type === 'enemy' ? object.category || 'enemy' : object.type;
      const title = typeDisplay === 'event' ? `${object.name || 'Unnamed'} (Event)` : (object.name || (typeDisplay.charAt(0).toUpperCase() + typeDisplay.slice(1)));
      
      // Lucide Mouse SVG (for scroll hint)
      const scrollIcon = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display: inline-block; vertical-align: middle; margin-right: 4px;">
          <rect x="6" y="3" width="12" height="18" rx="6" />
          <path d="M12 7v4" />
        </svg>
      `;

      const scrollLine = eventCount > 1 ? `
        <div style="font-size: 11px; display: flex; align-items: center; color: rgba(209, 213, 219, 0.8); margin-top: 2px;">
          ${scrollIcon}Scroll to switch
        </div>
      ` : '';

      tooltip.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 4px; color: #ffffff; font-size: 13px;">${title}</div>
        <div style="font-size: 11px; display: flex; align-items: center; color: rgba(209, 213, 219, 0.8);">
          ${mouseIcon}Click to edit
        </div>
        ${scrollLine}
    `;

    // Position tooltip near mouse cursor
    const screenPos = this.mapToScreen(this.hoverX, this.hoverY);
    const tipPos = canvasToClient(screenPos.x, screenPos.y, this.mapCanvas);
    tooltip.style.left = `${tipPos.x + 20}px`;
    tooltip.style.top = `${tipPos.y - 10}px`;
    tooltip.style.display = 'block';
  }

  private showActorTooltip(object: MapObject, actorType: 'npc' | 'enemy'): void {
    let tooltip = document.getElementById('object-tooltip') as HTMLElement;
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.id = 'object-tooltip';
      tooltip.style.position = 'absolute';
      tooltip.style.background = '#000000'; // Black background
      tooltip.style.padding = '6px 8px'; // Slightly adjusted padding
      tooltip.style.borderRadius = '6px'; // Shadcn style border radius
      tooltip.style.fontSize = '12px'; // Standard smaller text
      tooltip.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'; 
      tooltip.style.lineHeight = '1.4'; // Normal line height
      tooltip.style.pointerEvents = 'none';
      tooltip.style.zIndex = '1000';
      tooltip.style.border = '1px solid rgba(156, 163, 175, 0.5)'; // Light gray stroke
      tooltip.style.boxShadow = '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)'; // Tailwind shadow-md
      document.body.appendChild(tooltip);
    }

// Lucide MousePointerClick SVG
      const mouseIcon = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display: inline-block; vertical-align: middle; margin-right: 4px;">
          <path d="M14 4.1 12 6" />
          <path d="m5.1 8-2.9-.8" />
          <path d="m6 12-1.9 2" />
          <path d="M7.2 2.2 8 5.1" />
          <path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z" />
        </svg>
      `;
  
      const label = actorType === 'npc' ? 'NPC' : 'Enemy';
      const name = object.name || label;
      const title = actorType === 'npc' ? `${name} (NPC)` : `${name} - Instance ${object.id}`;
      const actionText = actorType === 'enemy' ? 'Click to edit enemy instance' : 'Click to edit';
  
      tooltip.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 4px; color: #ffffff; font-size: 13px;">${title}</div>
        <div style="font-size: 11px; display: flex; align-items: center; color: rgba(209, 213, 219, 0.8);">
          ${mouseIcon}${actionText}
        </div>
    `;

    const screenPos = this.mapToScreen(this.hoverX, this.hoverY);
    const tipPos = canvasToClient(screenPos.x, screenPos.y, this.mapCanvas);
    tooltip.style.left = `${tipPos.x + 20}px`;
    tooltip.style.top = `${tipPos.y - 10}px`;
    tooltip.style.display = 'block';
  }

  private hideObjectTooltip(): void {
    const tooltip = document.getElementById('object-tooltip');
    if (tooltip) {
      tooltip.style.display = 'none';
    }
  }

  private showHeroTooltip(): void {
    // Create or update hero tooltip
    let tooltip = document.getElementById('object-tooltip') as HTMLElement;
    if (!tooltip) {
      tooltip = document.createElement('div');
      tooltip.id = 'object-tooltip';
      tooltip.style.position = 'absolute';
      tooltip.style.background = '#000000'; // Black background
      tooltip.style.padding = '6px 8px'; // Slightly adjusted padding
      tooltip.style.borderRadius = '6px'; // Shadcn style border radius
      tooltip.style.fontSize = '12px'; // Standard smaller text
      tooltip.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif'; 
      tooltip.style.lineHeight = '1.4'; // Normal line height
      tooltip.style.pointerEvents = 'none';
      tooltip.style.zIndex = '1000';
      tooltip.style.border = '1px solid rgba(156, 163, 175, 0.5)'; // Light gray stroke
      tooltip.style.boxShadow = '0 4px 6px -1px rgba(0, 0, 0, 0.1), 0 2px 4px -2px rgba(0, 0, 0, 0.1)'; // Tailwind shadow-md
      document.body.appendChild(tooltip);
    }

// Lucide MousePointerClick SVG
      const mouseIcon = `
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#d1d5db" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="display: inline-block; vertical-align: middle; margin-right: 4px;">
          <path d="M14 4.1 12 6" />
          <path d="m5.1 8-2.9-.8" />
          <path d="m6 12-1.9 2" />
          <path d="M7.2 2.2 8 5.1" />
          <path d="M9.037 9.69a.498.498 0 0 1 .653-.653l11 4.5a.5.5 0 0 1-.074.949l-4.349 1.041a1 1 0 0 0-.74.739l-1.04 4.35a.5.5 0 0 1-.95.074z" />
        </svg>
      `;
  
      // Update tooltip content with hero-specific information
      tooltip.innerHTML = `
        <div style="font-weight: bold; margin-bottom: 4px; color: #ffffff; font-size: 13px;">Hero Position</div>
        <div style="font-size: 11px; color: rgba(209, 213, 219, 0.8); margin-bottom: 4px;">Position: (${this.heroX}, ${this.heroY})</div>
        <div style="font-size: 11px; display: flex; align-items: center; color: rgba(209, 213, 219, 0.8);">
          ${mouseIcon}Click to edit or drag to move
        </div>
    `;

    // Position tooltip near mouse cursor
    const screenPos = this.mapToScreen(this.hoverX, this.hoverY);
    const tipPos = canvasToClient(screenPos.x, screenPos.y, this.mapCanvas);
    tooltip.style.left = `${tipPos.x + 20}px`;
    tooltip.style.top = `${tipPos.y - 10}px`;
    tooltip.style.display = 'block';
  }

  private createObjectFromTile(x: number, y: number, layerType: string, _gid: number): void {
    debugLog(`Creating object from tile at (${x}, ${y}) for layer type: ${layerType}`);
    
    // Check if there's already an object at this position
    const existingObject = this.objects.find(obj => obj.x === x && obj.y === y);
    if (existingObject) {
      debugLog(`Found existing object at (${x}, ${y}), updating instead of creating new one`);
      // Update the existing object without renaming a preset the user already named.
      const updates: Partial<MapObject> = {
        type: layerType === 'npc' ? 'npc' : layerType,
      };
      this.updateMapObject(existingObject.id, updates);
      return;
    }

    // Create new object based on layer type
    let objectType: 'event' | 'enemy' | 'npc';
    if (layerType === 'event') {
      objectType = 'event';
    } else if (layerType === 'npc') {
      objectType = 'npc';
    } else if (layerType === 'enemy' || layerType === 'object') {
      objectType = 'enemy';
    } else {
      debugLog(`Unsupported layer type: ${layerType}`);
      return; // Unsupported layer type
    }

    debugLog(`Creating new ${objectType} object at (${x}, ${y})`);

    // Create the object using the existing addMapObject method
    const newObject = this.addMapObject(objectType, x, y, 1, 1);
    
    debugLog(`Created object with ID: ${newObject.id}`);
    
    // Set appropriate defaults based on type. The name comes from addMapObject
    // ("New NPC", "New NPC 2") so the preset rail never shows raw tile tokens.
    const updates: Partial<MapObject> = {
      category: objectType === 'event' ? 'block' : (layerType === 'npc' ? 'npc' : (layerType === 'object' ? 'object' : 'creature')),
    };
    
    if (layerType === 'npc') {
      updates.type = 'npc';
    } else if (layerType === 'enemy') {
      updates.type = 'enemy';
    }

    if (objectType === 'enemy') {
      updates.level = 1;
      updates.number = 1;
      updates.wander_radius = (layerType === 'npc' || layerType === 'object') ? 0 : 4; // NPCs and objects don't wander
    } else {
      updates.activate = 'on_trigger';
      updates.hotspot = '0,0,1,1';
    }
    
    this.updateMapObject(newObject.id, updates);
  }

  private removeObjectAtPosition(x: number, y: number): void {
    const objectAtPosition = this.objects.find(obj => obj.x === x && obj.y === y);
    if (objectAtPosition) {
      this.removeMapObject(objectAtPosition.id);
    }
  }

  public selectObject(objectId: number): MapObject | null {
    const object = this.objects.find(obj => obj.id === objectId);
    this.selectedObject = object || null;
    return this.selectedObject;
  }

  public getSelectedObject(): MapObject | null {
    return this.selectedObject;
  }

  /**
   * Save current layer tilesets to project-level storage.
   * This preserves imported tilesets across different maps in the same project.
   * Excludes collision layer tilesets (which are internal and regenerated per-map).
   */
  private saveCurrentTilesetsToProjectLevel(): void {
    for (const [layerType, tilesetEntry] of this.layerTilesets.entries()) {
      // Skip collision layer - it's regenerated per-map as needed
      if (layerType === COLLISION_LAYER_TYPE) continue;
      
      // Store the tileset entry in project-level storage
      // The image reference is preserved (not cloned) for performance
      this.projectTilesets.set(layerType, tilesetEntry);
      debugLog(`[PROJECT] Saved tileset for layer "${layerType}" to project storage`);
    }
  }

  /**
   * Restore project-level tilesets back to layer tilesets.
   * Called after creating default layers to make imported tilesets available.
   */
  private restoreProjectTilesetsToLayers(): void {
    for (const [layerType, tilesetEntry] of this.projectTilesets.entries()) {
      // Check if this layer type exists in the current map
      const layer = this.tileLayers.find(l => l.type === layerType);
      if (layer) {
        this.layerTilesets.set(layerType, tilesetEntry);
        debugLog(`[PROJECT] Restored tileset for layer "${layerType}" from project storage`);
      }
    }
  }

  /**
   * Older saves list the slots without a tileset on each tab: the only trace of the
   * slot's image is a legacy `tilesets[]` entry whose file name embeds the slot id
   * (`background_tab2_tileset_grassland.png`). Putting that entry back on the layer is
   * not enough: the first layer switch selects the slot, finds no tileset and takes the
   * "empty slot" path, which drops the image and leaves the palette and the painted
   * cells blank. Give the tileset back to the slot that owns it.
   */
  private adoptLegacyTilesetIntoSlotTabs(layerType: string, tilesetInfo: LayerTilesetEntry): void {
    const group = slotGroup(layerType);
    if (group !== layerType) {
      // Background and Object share one slot list, so an entry restored for one of them
      // must also fill in the other when that one has no image of its own.
      for (const member of SHARED_SLOT_LAYERS) {
        if (member === layerType) continue;
        if (!this.tileLayers.some((l) => l.type === member)) continue;
        if (!this.layerTilesets.get(member)?.image) this.layerTilesets.set(member, tilesetInfo);
      }
    }

    const tabs = this.layerTabs.get(group);
    if (!tabs || tabs.length === 0) return;

    const withoutImage = (tab: LayerTabState) => !tab.tileset || !tab.tileset.image;
    const slotIdFromFile = /(?:^|_)tab(\d+)_/i.exec(tilesetInfo.fileName || '');
    let tab: LayerTabState | undefined;
    if (slotIdFromFile) {
      const wantedId = Number(slotIdFromFile[1]);
      tab = tabs.find((t) => t.id === wantedId && withoutImage(t));
    }
    if (!tab && tabs.every(withoutImage)) {
      // Nothing identifies the slot: only one pairing is possible.
      const activeTabId = this.layerActiveTabId.get(group);
      tab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];
    }
    if (!tab) return;

    const previous = tab.tileset;
    tab.tileset = previous
      ? { ...tilesetInfo, ...previous, image: previous.image ?? tilesetInfo.image }
      : { ...tilesetInfo };
    if (!tab.detectedTiles) {
      const detected = this.layerTileData.get(layerType) ?? this.layerTileData.get(group);
      if (detected && detected.size > 0) tab.detectedTiles = new Map(detected);
    }

    // Show the restored slot right away when its layer group is the one on screen.
    const activeLayer = this.tileLayers.find((layer) => layer.id === this.activeLayerId);
    if (activeLayer && slotGroup(activeLayer.type) === group && tab.tileset.image) {
      this.updateCurrentTileset(activeLayer.type);
    }
  }

  /**
   * A tileset restored without a layer type belongs to the layer that paints tiles: maps
   * whose tileset list was empty get one synthesized from the first image found, and that
   * entry names no layer. Use the shared Background/Object slot group when it has slots,
   * else the active tile layer.
   */
  private legacyTilesetTargetLayer(declaredLayerType?: string): string | null {
    if (declaredLayerType) return declaredLayerType;
    const tabbed = SHARED_SLOT_LAYERS.find((type) => (this.layerTabs.get(type)?.length ?? 0) > 0);
    if (tabbed) return slotGroup(tabbed);
    const activeLayer = this.tileLayers.find((layer) => layer.id === this.activeLayerId);
    if (!activeLayer || activeLayer.type === COLLISION_LAYER_TYPE) return null;
    return activeLayer.type;
  }

  /**
   * Drop everything that places sprites on the object layer so none of it can
   * bleed from a previous map into a fresh one (rendering, export and saving).
   */
  private clearObjectInstancesAndAssets(): void {
    this.objectInstances.clear();
    this.assetRecords.clear();
    this.objectInstanceCellIndex.clear();
    this.objectInstanceIndexCells.clear();
    this.nextAssetRecordId = 1;
    this.nextObjectInstanceId = 1;
  }

  // Reset editor for a new project - clears all data and crash backup file
  /**
   * The project's last map was deleted: drop all map content (cells, objects, hero, history, crash backup)
   * but keep the layers and tileset slots so a new map can be painted with the same tilesets.
   */
  public clearMapKeepSlots(): void {
    if (this.autoSaveTimeout) { clearTimeout(this.autoSaveTimeout); this.autoSaveTimeout = null; }
    this.clearCrashBackup();
    this.clearMapHeaderTileMetrics();
    this.mapName = 'Untitled Map';
    this.objects = [];
    this.nextObjectId = 1;
    this.selectedObjectId = null;
    this.notifyObjectsChanged();
    this.placedSpriteObjects.clear();
    this.clearObjectInstancesAndAssets();
    this.heroX = 0;
    this.heroY = 0;
    this.isDraggingHero = false;
    this.selection = { active: false, startX: -1, startY: -1, endX: -1, endY: -1, tiles: [] };
    this.isSelecting = false;
    this.setMapSize(0, 0);
    this.history = [];
    this.historyIndex = -1;
    this.hasUnsavedChanges = false;
    this.updateSaveStatus('saved');
    this.draw();
  }

  public resetForNewProject(width?: number, height?: number): void {
    // The palette slots (Background/Object tabs and their tilesets) belong to the
    // project, not to one map: keep them so a new map starts with the tilesets the
    // user already loaded. Their painted data is discarded with the old map.
    const carriedSlots = this.capturePaletteSlotsForNewMap();
    const carriedActiveTabId = this.layerActiveTabId.get('background') ?? null;

    if (typeof width === 'number' && typeof height === 'number') {
      this.mapWidth = width;
      this.mapHeight = height;
    }

    // Clear project crash backup to prevent loading old data
    this.clearCrashBackup();
    
    // NOTE: Do NOT save tilesets to project-level here
    // Each map's tilesets should be stored in its own layerTabs
    // When switching between maps, setActiveLayerTab() will restore from layerTabs
    
    // Reset all tile data
    this.tilesetImage = null;
    this.tilesetFileName = null;
    this.mapName = 'Untitled Map';
    this.clearMapHeaderTileMetrics();
    this.tilesetColumns = 0;
    this.tilesetRows = 0;
    this.tileCount = 0;
    this.detectedTileData.clear();
    
    // Clear tile palette
    this.clearTilePalette();
    
    // Reset layer data
    this.tileLayers = [];
    this.activeLayerId = null;
    this.nextLayerId = 1;
    
    // Reset objects
    this.objects = [];
    this.nextObjectId = 1;
    this.selectedObjectId = null;
    this.notifyObjectsChanged();
    
    // Reset hero position
    this.heroX = 0;
    this.heroY = 0;
    this.isDraggingHero = false;
    this.setMapPresentation({
      backgroundColor: '',
      parallax: '',
      fogofwar: '',
      save_fogofwar: '',
      procgen_type: '',
      procgen_unique_status: '',
      procgen_reset_status: '',
    });
    
    // Reset layer-specific tilesets (per-map data)
    this.layerTilesets.clear();

    // Clear placed sprite objects so they don't bleed into the new map visually
    this.placedSpriteObjects.clear();
    // Object-layer instances and their asset records belong to the old map too.
    this.clearObjectInstancesAndAssets();

    // Clear per-layer tile data (gid→sprite-rect mapping) to prevent stale
    // tile lookups from the previous map rendering on the new map
    this.layerTileData.clear();

    // Clear per-cell tileset key overrides from the previous map
    this.layerCellTilesetKey.clear();
    
    // Reset per-layer active GID so the new map starts with no tile pre-selected.
    // Without this, GIDs from the previous map bleed into the new map and may paint
    // with a GID that belongs to a different tileset.
    this.layerActiveGid.clear();
    
    // Reset legacy tileset data
    this.tilesets = [];
    
    // Reset collision data
    this.collisionData = [];
    
    // Reset selection and drawing state
    this.selection = {
      active: false,
      startX: -1,
      startY: -1,
      endX: -1,
      endY: -1,
      tiles: []
    };
    this.isSelecting = false;
    
    this.shapeDrawing = {
      active: false,
      startX: -1,
      startY: -1,
      endX: -1,
      endY: -1,
      preview: []
    };
    this.isDrawingShape = false;
    
    // Reset stamp data
    this.stamps.clear();
    this.activeStamp = null;
    this.stampPreview = { x: 0, y: 0, width: 0, height: 0, visible: false };
    
    // Reset auto-save state
    this.hasUnsavedChanges = false;
    this.lastSaveTimestamp = 0;
    if (this.autoSaveTimeout) {
      clearTimeout(this.autoSaveTimeout);
      this.autoSaveTimeout = null;
    }
    
    // Create default layers for new project
    this.createDefaultLayers();

    // Put the project's palette slots back on the fresh map (empty painting data).
    this.restorePaletteSlotsForNewMap(carriedSlots, carriedActiveTabId);
    
    // Clear undo/redo history and save initial state
    this.history = [];
    this.historyIndex = -1;
    this.saveState();
    
    // Clear canvas explicitly and redraw
    this.ctx.clearRect(0, 0, this.mapCanvas.width, this.mapCanvas.height);
    this.draw();
  }

  /** Snapshot the shared Background/Object palette slots before a new map replaces the old one. */
  private capturePaletteSlotsForNewMap(): LayerTabState[] {
    const tabs = this.layerTabs.get('background') ?? this.layerTabs.get('object') ?? [];
    return tabs.map((tab) => ({
      ...tab,
      detectedTiles: tab.detectedTiles ? new Map(tab.detectedTiles) : undefined,
      brushes: tab.brushes ? [...tab.brushes] : undefined,
    }));
  }

  /** Re-create the project's palette slots on a fresh map, with empty painted data. */
  private restorePaletteSlotsForNewMap(slots: LayerTabState[], activeTabId: number | null): void {
    if (slots.length === 0) return;
    const cells = Math.max(0, this.mapWidth * this.mapHeight);
    const restored = slots.map((tab) => ({
      ...tab,
      data: new Array(cells).fill(0),
    }));
    this.layerTabs.clear();
    this.layerTabs.set('background', restored);
    const active = activeTabId !== null && restored.some((tab) => tab.id === activeTabId)
      ? activeTabId
      : restored[0].id;
    this.layerActiveTabId.set('background', active);
    this.nextLayerTabId = Math.max(this.nextLayerTabId, ...restored.map((tab) => tab.id + 1));
    this.setActiveLayerTab('background', active);
  }

  // Load project data from saved configuration
  public loadProjectData(projectData: EditorProjectData): void {
    this.bumpContentVersion();
    this.mapLoadToken++;
    const loadToken = this.mapLoadToken;
    this.pendingImportedTilesets = [];
    this.pendingImportedMapTileset = null;
    try {
      this.setMapName(typeof projectData.name === 'string' ? projectData.name : 'Untitled Map');

      // Apply the saved dimensions up front: per-cell slot keys, tab data arrays and
      // default layers are all sized from the map dimensions during loading.
      if (typeof projectData.width === 'number' && projectData.width > 0) {
        this.mapWidth = projectData.width;
      }
      if (typeof projectData.height === 'number' && projectData.height > 0) {
        this.mapHeight = projectData.height;
      }
      
      // Clear existing state before loading new data (essential for tab switching)
      // This ensures old data doesn't persist when switching between tabs
      this.tileLayers = [];
      this.activeLayerId = null;
      this.layerTilesets.clear();
      this.objects = [];
      // Clear placed sprite objects so they don't bleed across map tabs
      this.placedSpriteObjects.clear();
      this.selectedObjectId = null;
      // Phase 1: Clear asset records and object instances from previous loading
      this.assetRecords.clear();
      this.objectInstances.clear();
      this.objectInstanceCellIndex.clear();
      this.objectInstanceIndexCells.clear();
      this.paintMode = 'ground'; // Reset to default paint mode

      if (projectData.minimapMode) {
        this.minimapMode = projectData.minimapMode;
      }
      
      this.selection = {
        active: false,
        startX: -1,
        startY: -1,
        endX: -1,
        endY: -1,
        tiles: []
      };
      this.stamps.clear();
      this.activeStamp = null;
      // Clear per-layer tile data (gid→sprite-rect mapping) so stale lookups
      // from the previous map don't affect rendering of the newly loaded map
      this.layerTileData.clear();
      // Clear per-cell tileset key overrides left over from the previous map
      this.layerCellTilesetKey.clear();
      // Clear per-layer active GID so loading a new map starts fresh (the auto-select
      // in updateCurrentTileset will pick GID=1 again when the tileset loads).
      this.layerActiveGid.clear();
      
      // Clear preloaded tileset cache to prevent contamination from previous maps
      this._preloadedTilesetImages.clear();
      
      // Log incoming tileset summary for debugging (keys and approximate sizes)
      try {
        const imgKeys = projectData.tilesetImages ? Object.keys(projectData.tilesetImages) : [];
        const imgInfo = imgKeys.map(k => ({ file: k, size: projectData.tilesetImages?.[k]?.length ?? 0 }));
        debugLog('loadProjectData: incoming tileset summary', { tilesetsProvided: Array.isArray(projectData.tilesets) ? projectData.tilesets.length : 0, tilesetImageCount: imgKeys.length, imgInfo });
      } catch (_e) { void _e; }

      // Phase 0: Check schema version for backward-compatibility
      const schemaVersion = projectData.dataSchemaVersion || '1.0'; // Default to legacy if missing
      debugLog(`[MIGRATION] Loading project with schema version: ${schemaVersion} (revision: ${projectData.dataSchemaRevision ?? 'undefined'})`);
      if (!projectData.dataSchemaVersion) {
        console.warn('[MIGRATION] Legacy map detected (no schema version). Will load using legacy tileset/detectedTiles data.');
      }
      
      // Restore brush-related settings and mapping if available
      if (projectData.tileContentThreshold !== undefined) {
        this.tileContentThreshold = projectData.tileContentThreshold;
      }
      if (projectData.objectSeparationSensitivity !== undefined) {
        this.objectSeparationSensitivity = projectData.objectSeparationSensitivity;
      }

      // Clear existing layer tilesets
      this.layerTilesets.clear();

      // Clear legacy/global tileset state to prevent stale tileset from previous map
      this.tilesetImage = null;
      this.tilesetFileName = null;
      this.tilesetColumns = 0;
      this.tilesetRows = 0;
      this.tileCount = 0;
      this.tilesetTileWidth = this.tileSizeX;
      this.tilesetTileHeight = this.tileSizeY;
      this.tilesetSpacing = 0;
      this.tilesetMargin = 0;
      this.tilesetSourcePath = null;

      // Restore per-layer tabs (if project saved them). This makes layer tab state
      // (tab names, per-tab tileset metadata and detected tiles) scoped to the
      // project being loaded instead of remaining in the shared editor instance.
      // CRITICAL: Always clear existing tabs to prevent data from previous map leaking
      this.layerTabs.clear();
      this.layerActiveTabId.clear();
      this._preloadedTilesetImages.clear();
      try {
        // Migrate per-layer slot lists (old format) into the shared Background/Object list
        try {
          type RawTabs = Parameters<typeof mergeSharedSlotLists>[0];
          const merged = mergeSharedSlotLists(
            projectData.layerTabs as unknown as RawTabs,
            projectData.layerActiveTabId as Record<string, number> | undefined,
            k => this.normalizeTilesetKey(k),
          );
          (projectData as unknown as { layerTabs?: unknown }).layerTabs = merged.layerTabs;
          (projectData as unknown as { layerActiveTabId?: unknown }).layerActiveTabId = merged.active;
        } catch (_e) { void _e; }
        if (projectData.layerTabs && typeof projectData.layerTabs === 'object') {
          let maxTabId = this.nextLayerTabId || 1;
          for (const [layerType, tabs] of Object.entries(projectData.layerTabs)) {
            type RestoredTab = {
              id: number;
              name: string;
              data?: number[]; // Restored per-tab painting data
              tileset?: LayerTilesetEntry;
              detectedTiles?: Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>;
              brushes?: Array<{ image: HTMLImageElement; fileName: string; width: number; height: number }>;
            };

            const arr: Array<RestoredTab> = [];
            for (const t of tabs || []) {
              const tabId = typeof t.id === 'number' ? t.id : (maxTabId++);
              const tabName = t.name || `Tab ${tabId}`;
              const tabObj: RestoredTab = { id: tabId, name: tabName };
              
              // Restore per-tab painting data if available
              if (t.data && Array.isArray(t.data)) {
                tabObj.data = [...t.data];
              } else {
                // Initialize with empty data if not present
                const mapWidth = projectData.width || 20;
                const mapHeight = projectData.height || 15;
                tabObj.data = new Array(mapWidth * mapHeight).fill(0);
              }
              
              // Rehydrate tileset metadata (do not embed large data URLs here)
              if (t.tileset && t.tileset.fileName) {
                const ts: LayerTilesetEntry = {
                  image: null,
                  fileName: t.tileset.fileName ?? null,
                  columns: t.tileset.columns ?? 0,
                  rows: t.tileset.rows ?? 0,
                  count: t.tileset.count ?? 0,
                  tileWidth: t.tileset.tileWidth,
                  tileHeight: t.tileset.tileHeight,
                  spacing: t.tileset.spacing ?? 0,
                  margin: t.tileset.margin ?? 0,
                  sourcePath: t.tileset.sourcePath ?? null,
                  tileSource: t.tileset.tileSource === 'def' ? 'def' : undefined
                };
                // restore optional origin if present
                try { (ts as unknown as { originX?: number }).originX = (t.tileset as unknown as { originX?: number }).originX ?? 0; } catch (_err) { void _err; }
                try { (ts as unknown as { originY?: number }).originY = (t.tileset as unknown as { originY?: number }).originY ?? 0; } catch (_err) { void _err; }
                // If we have a tileset image embedded in projectData.tilesetImages,
                // create an Image and attach to the tab so switching to the tab
                // restores the palette without relying on global editor state.
                try {
                  let fn = ts.fileName ?? '';
                  
                  // Strip any duplicated unique key prefixes that may have accumulated from previous buggy saves
                  // e.g., "background_tab8_background_tab8_tileset.png" -> "tileset.png"
                  const uniqueKeyPattern = /^[a-zA-Z]+_tab\d+_/;
                  while (uniqueKeyPattern.test(fn)) {
                    fn = fn.replace(uniqueKeyPattern, '');
                  }
                  
                  // Now construct the correct unique key
                  const lookupKey = `${layerType}_tab${t.id}_${fn}`;
                  
                  // Extract plain filename for backward compatibility lookups
                  let plainFileName = fn;
                  if (plainFileName.includes('/') || plainFileName.includes('\\')) {
                    plainFileName = plainFileName.split('/').pop()?.split('\\').pop() || plainFileName;
                  }
                  
                  // FIRST: Check if we have this tileset cached in memory (fastest)
                  const cachedTileset = this.getCachedTilesetImage(layerType, tabId);
                  if (cachedTileset) {
                    ts.image = cachedTileset.image;
                    tabObj.tileset = ts;
                    
                    // If this is the active tab, apply immediately
                    const activeTabIdCheck = this.layerActiveTabId.get(layerType);
                    if (activeTabIdCheck === tabId) {
                      this.layerTilesets.set(layerType, ts);
                      // We'll update the tileset display after all tabs are processed
                    }
                    
                    // Skip the async image loading since we have it cached
                    const serializedDetectedTiles =
                      (Array.isArray(t.detectedTiles)
                        ? t.detectedTiles
                        : (Array.isArray(t.tileset?.detectedTiles) ? t.tileset.detectedTiles : undefined)) as SerializedDetectedTile[] | undefined;

                    if (serializedDetectedTiles) {
                      const m = new Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>();
                      for (const pair of serializedDetectedTiles) {
                        const [gid, data] = pair as SerializedDetectedTile;
                        m.set(gid, {
                          sourceX: data.sourceX,
                          sourceY: data.sourceY,
                          width: data.width,
                          height: data.height,
                          originX: data.originX,
                          originY: data.originY
                        });
                      }
                      tabObj.detectedTiles = m;
                    }
                    arr.push(tabObj);
                    if (tabObj.id && tabObj.id > maxTabId) maxTabId = tabObj.id;
                    continue; // Skip to next tab
                  }
                  
                  // Try to find the tileset image - check unique key first, then fall back to plain filename
                  let imageDataUrl: string | null = null;
                  if (projectData.tilesetImages && projectData.tilesetImages[lookupKey]) {
                    imageDataUrl = projectData.tilesetImages[lookupKey];
                  } else if (projectData.tilesetImages && projectData.tilesetImages[plainFileName]) {
                    imageDataUrl = projectData.tilesetImages[plainFileName];
                  } else {
                    // Also try the original stored fileName in case it has a different unique key
                    const originalFn = ts.fileName ?? '';
                    if (projectData.tilesetImages && projectData.tilesetImages[originalFn]) {
                      imageDataUrl = projectData.tilesetImages[originalFn];
                    }
                  }
                  
                  if (imageDataUrl) {
                    const capturedLayerType = layerType;
                    const capturedTabId = tabId;
                    const capturedDataUrl = imageDataUrl;
                    const applyLoadedImage = (img: HTMLImageElement) => {
                      ts.image = img;
                      // Cache the loaded image for future tab switches
                      this.cacheTilesetImage(capturedLayerType, capturedTabId, img, capturedDataUrl);
                      // If this tab is active for the layer, apply its tileset immediately
                      try {
                        const activeTabId = this.layerActiveTabId.get(capturedLayerType);
                        if (activeTabId === capturedTabId) {
                          this.layerTilesets.set(capturedLayerType, ts);
                          this.updateCurrentTileset(capturedLayerType);
                        }
                      } catch (_e) { void _e; }
                    };
                    const cachedImg = TileMapEditor.getCachedDecodedTilesetImage(imageDataUrl);
                    if (cachedImg) {
                      applyLoadedImage(cachedImg);
                    } else {
                      const img = new Image();
                      // Set image immediately (it will load asynchronously from data URL)
                      ts.image = img;
                      img.onload = () => {
                        TileMapEditor.rememberDecodedTilesetImage(capturedDataUrl, img);
                        applyLoadedImage(img);
                      };
                      img.onerror = () => {
                      };
                      img.src = imageDataUrl;
                    }
                  } else {
                    // Fallback: load from sourcePath if available
                    const sourcePath = t.tileset.sourcePath;
                    if (sourcePath && window.electronAPI?.readFileAsDataURL) {
                      window.electronAPI.readFileAsDataURL(sourcePath)
                        .then((dataUrl) => {
                          if (!dataUrl) return;
                          const capturedLayerType = layerType;
                          const capturedTabId = tabId;
                          const applyLoadedImage = (img: HTMLImageElement) => {
                            ts.image = img;
                            // Cache the loaded image for future tab switches
                            this.cacheTilesetImage(capturedLayerType, capturedTabId, img, dataUrl);
                            try {
                              const activeTabId = this.layerActiveTabId.get(capturedLayerType);
                              if (activeTabId === capturedTabId) {
                                this.layerTilesets.set(capturedLayerType, ts);
                                this.updateCurrentTileset(capturedLayerType);
                              }
                            } catch (_e) { void _e; }
                          };
                          const cachedImg = TileMapEditor.getCachedDecodedTilesetImage(dataUrl);
                          if (cachedImg) {
                            applyLoadedImage(cachedImg);
                          } else {
                            const img = new Image();
                            ts.image = img;
                            img.onload = () => {
                              TileMapEditor.rememberDecodedTilesetImage(dataUrl, img);
                              applyLoadedImage(img);
                            };
                            img.onerror = () => {
                            };
                            img.src = dataUrl;
                          }
                        })
                        .catch((_err: unknown) => {
                        });
                    }
                  }
                } catch { void 0; }
                tabObj.tileset = ts;
              }

              // Detected tiles serialized as arrays -> convert to Map for runtime use
              const serializedDetectedTiles =
                (Array.isArray(t.detectedTiles)
                  ? t.detectedTiles
                  : (Array.isArray(t.tileset?.detectedTiles) ? t.tileset.detectedTiles : undefined)) as SerializedDetectedTile[] | undefined;

              if (serializedDetectedTiles) {
                const m = new Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>();
                for (const pair of serializedDetectedTiles) {
                  const [gid, data] = pair as SerializedDetectedTile;
                  m.set(gid, {
                    sourceX: data.sourceX,
                    sourceY: data.sourceY,
                    width: data.width,
                    height: data.height,
                    originX: data.originX,
                    originY: data.originY
                  });
                }
                tabObj.detectedTiles = m;
              }
              arr.push(tabObj);
              if (tabObj.id && tabObj.id > maxTabId) maxTabId = tabObj.id;
            }
            this.layerTabs.set(layerType, arr);
          }
          // restore active tab mapping (skip collision layer - it should never have tabs)
          if (projectData.layerActiveTabId && typeof projectData.layerActiveTabId === 'object') {
            for (const [lt, id] of Object.entries(projectData.layerActiveTabId)) {
              // Skip collision layer - it should never have tabs
              if (lt === COLLISION_LAYER_TYPE) continue;
              if (typeof id === 'number') this.layerActiveTabId.set(lt, id);
            }
          }
          // Ensure each layer has an active tab id (fallback to first tab)
          for (const [lt, tabs] of this.layerTabs.entries()) {
            if (!this.layerActiveTabId.has(lt) && tabs.length > 0) {
              this.layerActiveTabId.set(lt, tabs[0].id);
            }
          }
          this.nextLayerTabId = (maxTabId || 1) + 1;
        }
      } catch (_e) { void _e; }

      // Load tilesets first (both legacy and per-layer)
      if (projectData.tilesets && Array.isArray(projectData.tilesets)) {
        let loadedCount = 0;
        const totalTilesets = projectData.tilesets.length;
        
        for (const tilesetData of projectData.tilesets) {
          if (tilesetData.fileName && projectData.tilesetImages && projectData.tilesetImages[tilesetData.fileName]) {
            const dataURL = projectData.tilesetImages[tilesetData.fileName];
            
            // Load the tileset image
            const img = new Image();
            img.onload = () => {
              const columns = tilesetData.columns || Math.max(1, Math.floor(img.width / this.tileSizeX));
              const rows = tilesetData.rows || Math.max(1, Math.floor(img.height / this.tileSizeY));
              const count = tilesetData.count || Math.max(1, columns * rows);
              const tileWidth = tilesetData.tileWidth || Math.round(img.width / Math.max(columns, 1));
              const tileHeight = tilesetData.tileHeight || Math.round(img.height / Math.max(rows, 1));

              const tilesetInfo = {
                image: img,
                fileName: tilesetData.fileName,
                columns,
                rows,
                count,
                tileWidth,
                tileHeight,
                spacing: tilesetData.spacing ?? 0,
                margin: tilesetData.margin ?? 0,
                sourcePath: tilesetData.sourcePath ?? null
              };

              // Store the tileset on the layer that paints tiles. Older maps list no layer
              // type at all (the open path synthesizes one tileset from the first image),
              // and skipping it used to leave the palette empty on those maps.
              const targetLayer = this.legacyTilesetTargetLayer(tilesetData.layerType);
              if (targetLayer) {
                this.layerTilesets.set(targetLayer, tilesetInfo);
              }

              // Restore per-layer detected tile data if available
              if (tilesetData.detectedTiles && Array.isArray(tilesetData.detectedTiles) && targetLayer) {
                const layerTileMap = new Map<number, { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number }>();
                for (const [gid, data] of tilesetData.detectedTiles) {
                  const d = data as { sourceX: number; sourceY: number; width: number; height: number; originX?: number; originY?: number };
                  layerTileMap.set(gid, { sourceX: d.sourceX, sourceY: d.sourceY, width: d.width, height: d.height, originX: d.originX, originY: d.originY });
                }
                this.layerTileData.set(targetLayer, layerTileMap);
              }

              // Maps saved by older builds kept the slot list but not the slot's tileset;
              // give the tileset back to its slot so a layer switch cannot empty it.
              if (targetLayer) {
                this.adoptLegacyTilesetIntoSlotTabs(targetLayer, tilesetInfo);
              }

              // Check if all tilesets are loaded
              loadedCount++;
              if (loadedCount === totalTilesets) {
                // Update the current tileset UI to show the active layer's tileset
                const activeLayer = this.tileLayers.find(l => l.id === this.activeLayerId);
                if (activeLayer) {
                  this.updateCurrentTileset(activeLayer.type);
                }
              }
            };
            img.src = dataURL;
          } else {
            // No image data for this tileset, still count it as "loaded"
            loadedCount++;
            if (loadedCount === totalTilesets) {
              const activeLayer = this.tileLayers.find(l => l.id === this.activeLayerId);
              if (activeLayer) {
                this.updateCurrentTileset(activeLayer.type);
              }
            }
          }
        }
      }

      // Fallback: restore legacy detectedTileData if no tilesets but detectedTileData exists
      if (projectData.detectedTileData && Array.isArray(projectData.detectedTileData)) {
        this.detectedTileData.clear();
        for (const [gid, data] of projectData.detectedTileData) {
          this.detectedTileData.set(gid, data);
        }
      }
      
      // CRITICAL: Restore active tab's tilesets into layerTilesets for immediate display
      // This ensures each map/tab's unique tileset is properly loaded after deserialization
      for (const [layerType, tabs] of this.layerTabs.entries()) {
        const activeTabId = this.layerActiveTabId.get(layerType);
        if (activeTabId !== undefined) {
          const activeTab = tabs.find(t => t.id === activeTabId);
          if (activeTab?.tileset?.image) {
            const tileset = activeTab.tileset;
            const img = tileset.image!;
            // Only restore if image has loaded (width > 0)
            if (img.width > 0 || img.height > 0) {
              this.layerTilesets.set(layerType, tileset);
            }
          }
        }
      }
      
      // Load layer data if available
      if (projectData.layers && projectData.layers.length > 0) {
        this.tileLayers = [...projectData.layers]; // Create new array

        // Restore activeLayerId from saved project data if available
        if (projectData.activeLayerId !== undefined && projectData.activeLayerId !== null) {
          // Verify the saved activeLayerId exists in the loaded layers
          const savedActiveLayer = this.tileLayers.find(l => l.id === projectData.activeLayerId);
          if (savedActiveLayer) {
            this.activeLayerId = projectData.activeLayerId;
          } else {
            // Fallback to first layer if saved ID doesn't exist
            this.activeLayerId = this.tileLayers[0].id;
          }
        } else if (this.tileLayers.length > 0) {
          // No saved activeLayerId, use first layer
          this.activeLayerId = this.tileLayers[0].id;
        }

        // NOTE: Do NOT call updateCurrentTileset here.
        // Tileset images are loading asynchronously, and the img.onload callbacks
        // (set up during layerTabs restoration) will call updateCurrentTileset
        // when the images are ready. Calling it here with unloaded images would
        // result in an empty palette that doesn't get refreshed properly.

        // Backward compatibility: always keep a fixed "Rules" layer available in the UI.
        // This layer is currently UI-focused and does not participate in Flare layer export.
        if (!this.tileLayers.some(l => l.type === 'rules')) {
          const maxId = this.tileLayers.reduce((max, l) => Math.max(max, l.id), 0);
          const rulesLayer: TileLayer = {
            id: maxId + 1,
            name: 'Rules',
            type: 'rules',
            data: new Array(this.mapWidth * this.mapHeight).fill(0),
            visible: true,
            transparency: 1.0
          };

          const itemsIndex = this.tileLayers.findIndex(l => l.type === 'items');
          if (itemsIndex >= 0) {
            this.tileLayers.splice(itemsIndex, 0, rulesLayer);
          } else {
            this.tileLayers.unshift(rulesLayer);
          }

          this.nextLayerId = Math.max(this.nextLayerId, rulesLayer.id + 1);
        }

        if (!this.tileLayers.some(l => l.type === 'status')) {
          const maxId = this.tileLayers.reduce((max, l) => Math.max(max, l.id), 0);
          const statusLayer: TileLayer = {
            id: maxId + 1,
            name: 'Statuses',
            type: 'status',
            data: new Array(this.mapWidth * this.mapHeight).fill(0),
            visible: true,
            transparency: 1.0
          };

          const insertIndex = this.tileLayers.findIndex(l => l.type === 'items');
          if (insertIndex >= 0) {
            this.tileLayers.splice(insertIndex, 0, statusLayer);
          } else {
            this.tileLayers.unshift(statusLayer);
          }

          this.nextLayerId = Math.max(this.nextLayerId, statusLayer.id + 1);
        }

        if (!this.tileLayers.some(l => l.type === 'books')) {
          const maxId = this.tileLayers.reduce((max, l) => Math.max(max, l.id), 0);
          const booksLayer: TileLayer = {
            id: maxId + 1,
            name: 'Books',
            type: 'books',
            data: new Array(this.mapWidth * this.mapHeight).fill(0),
            visible: true,
            transparency: 1.0
          };
          const itemsIndex = this.tileLayers.findIndex(l => l.type === 'items');
          if (itemsIndex >= 0) this.tileLayers.splice(itemsIndex + 1, 0, booksLayer);
          else this.tileLayers.unshift(booksLayer);
          this.nextLayerId = Math.max(this.nextLayerId, booksLayer.id + 1);
        }

        if (!this.tileLayers.some(l => l.type === 'skills')) {
          const maxId = this.tileLayers.reduce((max, l) => Math.max(max, l.id), 0);
          const skillsLayer: TileLayer = {
            id: maxId + 1,
            name: 'Skills',
            type: 'skills',
            data: new Array(this.mapWidth * this.mapHeight).fill(0),
            visible: true,
            transparency: 1.0
          };
          const itemsIndex = this.tileLayers.findIndex(l => l.type === 'items');
          if (itemsIndex >= 0) this.tileLayers.splice(itemsIndex + 1, 0, skillsLayer);
          else this.tileLayers.unshift(skillsLayer);
          this.nextLayerId = Math.max(this.nextLayerId, skillsLayer.id + 1);
        }
      } else {
        this.createDefaultLayers();
      }

      this.ensureSettingsLayers();

      // Restore per-cell slot references
      try {
        const savedKeys = (projectData as unknown as { layerCellTilesetKeys?: Record<string, Array<string | null>> }).layerCellTilesetKeys;
        if (savedKeys) {
          const size = this.mapWidth * this.mapHeight;
          for (const [k, v] of Object.entries(savedKeys)) {
            if (Array.isArray(v) && v.length === size) this.layerCellTilesetKey.set(k, [...v]);
          }
        }
      } catch (_e) { void _e; }
      // Ensure per-layer cell tileset key arrays exist after loading layers
      for (const l of this.tileLayers) {
        if (!this.layerCellTilesetKey.has(l.type)) {
          this.layerCellTilesetKey.set(l.type, new Array(this.mapWidth * this.mapHeight).fill(null));
        }
      }

      try { this.migrateLegacySlotData(); } catch (_e) { void _e; }

      // Ensure layer tabs exist for background and object layers (for backward compatibility
      // with projects saved before tabs were added to the project data format)
      try {
        const hasObject = this.tileLayers.some(l => l.type === 'object');
        const hasBackground = this.tileLayers.some(l => l.type === 'background');
        
        if (hasObject && (!this.layerTabs.has('object') || this.layerTabs.get('object')!.length === 0)) {
          const id = this.createLayerTab('object');
          this.setActiveLayerTab('object', id);
        }
        
        if (hasBackground && (!this.layerTabs.has('background') || this.layerTabs.get('background')!.length === 0)) {
          const id = this.createLayerTab('background');
          this.setActiveLayerTab('background', id);
        }
      } catch (_e) { void _e; }
      
      // Load object data if available
      const normalizedObjects = this.normalizeLoadedObjects(projectData.objects);
      debugLog('Loading objects:', normalizedObjects.length);
      this.objects = normalizedObjects;
      this.nextObjectId = this.calculateNextObjectId(normalizedObjects);
      this.notifyObjectsChanged();
      
      // Set dimensions if provided
      if (projectData.width && projectData.height) {
        debugLog('Setting map dimensions:', projectData.width, 'x', projectData.height);
        this.mapWidth = projectData.width;
        this.mapHeight = projectData.height;
      }
      
      // Load hero position if provided, otherwise default to (0,0)
      if (projectData.heroX !== undefined && projectData.heroY !== undefined) {
        debugLog('Loading hero position:', projectData.heroX, ',', projectData.heroY);
        this.heroX = Math.max(0, Math.min(projectData.heroX, this.mapWidth - 1));
        this.heroY = Math.max(0, Math.min(projectData.heroY, this.mapHeight - 1));
      } else {
        debugLog('No hero position found, defaulting to (0,0)');
        this.heroX = 0;
        this.heroY = 0;
      }

      if (typeof projectData.tileSize === 'number' || typeof projectData.tileHeight === 'number' || projectData.orientation) {
        this.setGroundTileSize({
          width: projectData.tileSize,
          height: projectData.tileHeight,
          orientation: projectData.orientation,
        }, false);
      }
      this.setMapPresentation({
        backgroundColor: typeof projectData.backgroundColor === 'string' ? projectData.backgroundColor : '',
        parallax: typeof projectData.parallax === 'string' ? projectData.parallax : '',
        fogofwar: typeof projectData.fogofwar === 'string' ? projectData.fogofwar : '',
        save_fogofwar: typeof projectData.save_fogofwar === 'string' ? projectData.save_fogofwar : '',
        procgen_type: typeof projectData.procgen_type === 'string' ? projectData.procgen_type : '',
        procgen_unique_status: typeof projectData.procgen_unique_status === 'string' ? projectData.procgen_unique_status : '',
        procgen_reset_status: typeof projectData.procgen_reset_status === 'string' ? projectData.procgen_reset_status : '',
      });
      
      this.ensureCollisionTileset();
      
      // CRITICAL: Load active tab's data into layer data for display AFTER all setup/clearing
      // This must happen after clearMapGrid() and all UI initialization
      for (const layerType of this.layerTabs.keys()) {
        const activeTabId = this.layerActiveTabId.get(layerType);
        if (activeTabId !== undefined) {
          const tabs = this.layerTabs.get(layerType);
          const activeTab = tabs?.find(t => t.id === activeTabId);
          const layer = this.tileLayers.find(l => l.type === layerType);
          
          if (activeTab && layer && activeTab.data) {
            layer.data = [...activeTab.data];
          }

          // If tab-level detected metadata is missing but layer-level metadata exists,
          // hydrate the active tab so React palette consistently uses asset mode.
          if (activeTab && (!activeTab.detectedTiles || activeTab.detectedTiles.size === 0)) {
            const layerDetected = this.layerTileData.get(layerType);
            if (layerDetected && layerDetected.size > 0) {
              activeTab.detectedTiles = new Map(layerDetected);
            }
          }
          
          // Always restore active tab's tileset - this ensures each map's unique tileset is loaded
          if (activeTab?.tileset?.image) {
            const tileset = activeTab.tileset;
            const img = tileset.image!;
            // Ensure the image is loaded before applying (width should be > 0)
            if (img.width > 0 || img.height > 0) {
              this.layerTilesets.set(layerType, tileset);
              // Refresh palette display
              this.updateCurrentTileset(layerType);
            } else {
              // Image still loading, schedule restoration for when image loads
              const onImageLoad = () => {
                this.layerTilesets.set(layerType, tileset);
                img.removeEventListener('load', onImageLoad);
                // Refresh palette display after image loads
                this.updateCurrentTileset(layerType);
              };
              img.addEventListener('load', onImageLoad);
            }
          }
        }
      }
      
      // NOTE: Do NOT automatically restore project-level tilesets
      // Each map should be self-contained with its own tileset data in layerTabs
      // If a map has explicit tileset data, it will be restored above
      
      // Restore placed sprite objects (multi-cell palette paintings on object/background layers)
      if (projectData.placedSpriteObjects && typeof projectData.placedSpriteObjects === 'object') {
        for (const [layerType, objs] of Object.entries(projectData.placedSpriteObjects)) {
          if (Array.isArray(objs) && objs.length > 0) {
            this.placedSpriteObjects.set(layerType, objs.map(o => ({ ...o })));
            // Keep nextSpriteObjectId above any restored ids
            for (const o of objs) {
              if (o.id >= this.nextSpriteObjectId) this.nextSpriteObjectId = o.id + 1;
            }
          }
        }
      }

      // Phase 1: Restore asset records and object instances
      if (projectData.assetRecords && Array.isArray(projectData.assetRecords)) {
        for (const asset of projectData.assetRecords) {
          this.assetRecords.set(asset.id, asset);
          const m = String(asset.id).match(/(\d+)$/);
          if (m) {
            const numId = parseInt(m[1], 10);
            if (!isNaN(numId) && numId >= this.nextAssetRecordId) {
              this.nextAssetRecordId = numId + 1;
            }
          }
        }
      }
      if (projectData.objectInstances && Array.isArray(projectData.objectInstances)) {
        for (const instance of projectData.objectInstances) {
          this.objectInstances.set(instance.id, instance);
          // Keep nextObjectInstanceId above any restored ids
          const numId = parseInt(instance.id, 10);
          if (!isNaN(numId) && numId >= this.nextObjectInstanceId) {
            this.nextObjectInstanceId = numId + 1;
          }
        }
      }
      if (projectData.paintMode) {
        this.paintMode = projectData.paintMode;
      }

      debugLog('Project data loaded successfully');
      this.draw();
      // A Studio root JSON can predate or omit its tileset metadata while the
      // authored Flare map header still names the tilesetdef. Restore it read-only.
      const authoredTileset = typeof projectData.tileset === 'string' ? projectData.tileset.trim() : '';
      if (authoredTileset) {
        const hasLoadedTileset = [...this.layerTabs.values()].some((tabs) =>
          tabs.some((tab) => !!tab.tileset?.image)
        );
        if (!hasLoadedTileset) {
          void this.restoreTilesetsFromDef(authoredTileset, loadToken).then((restored) => {
            if (restored) {
              this.bumpContentVersion();
              const active = this.tileLayers.find((layer) => layer.id === this.activeLayerId);
              if (active && active.type !== COLLISION_LAYER_TYPE) {
                try { this.updateCurrentTileset(active.type); } catch (_e) { void _e; }
              }
              this.draw();
            }
          }).catch(() => undefined);
        }
      }
    } catch (_error) { void _error; }
  }

  // Load tileset from data URL
  public async loadTilesetFromDataURL(dataURL: string, fileName: string, sourcePath?: string): Promise<void> {
    return new Promise((resolve, reject) => {
      debugLog('Loading tileset from dataURL:', fileName, 'SourcePath:', sourcePath);
      const cachedImg = TileMapEditor.getCachedDecodedTilesetImage(dataURL);
      const img = cachedImg ?? new Image();
      const handleLoad = () => {
        TileMapEditor.rememberDecodedTilesetImage(dataURL, img);
        debugLog('Tileset image loaded successfully:', img.width, 'x', img.height);
        
        // Store the tileset image and properties
        this.tilesetImage = img;
        this.tilesetFileName = fileName;
        this.tilesetSourcePath = sourcePath || null;
        
        // Calculate tileset properties
        this.tilesetColumns = Math.floor(img.width / this.tileSizeX);
        this.tilesetRows = Math.floor(img.height / this.tileSizeY);
        this.tileCount = this.tilesetColumns * this.tilesetRows;
        
        debugLog('Tileset properties:', {
          columns: this.tilesetColumns,
          rows: this.tilesetRows,
          tileCount: this.tileCount
        });
        
        // Get the current active layer type
        const activeLayer = this.tileLayers.find(l => l.id === this.activeLayerId);
        if (activeLayer) {
          debugLog('Setting tileset for active layer type:', activeLayer.type);
          
          const newTilesetInfo = {
            image: img,
            fileName: fileName,
            columns: this.tilesetColumns,
            rows: this.tilesetRows,
            count: this.tileCount,
            sourcePath: sourcePath || null
          };
          
          // Store the tileset for the current layer type
          this.layerTilesets.set(activeLayer.type, newTilesetInfo);
          
          // IMPORTANT: Also save to project-level storage to persist across maps
          this.projectTilesets.set(activeLayer.type, newTilesetInfo);
          debugLog(`[PROJECT] Imported and saved tileset "${fileName}" for layer "${activeLayer.type}" to project storage`);
          
          // Also update the active tab's tileset
          const tabs = this.layerTabs.get(activeLayer.type) || [];
          const activeTabId = this.layerActiveTabId.get(activeLayer.type);
          const activeTab = tabs.find(t => t.id === activeTabId);
          if (activeTab) {
            activeTab.tileset = newTilesetInfo;
            // IMPORTANT: Cache the tileset image for persistence across tab switches
            this.cacheTilesetImage(activeLayer.type, activeTab.id, img, dataURL);
          }
          
          // Check if this layer already has saved tile data
          const hasLayerTileData = this.layerTileData.has(activeLayer.type);
          debugLog(`Layer ${activeLayer.type} has existing tile data:`, hasLayerTileData);
          
          if (!hasLayerTileData) {
            // Clear the global detected tile data for fresh detection
            this.detectedTileData.clear();
          } else {
            // Load the existing tile data for this layer into global scope
            const layerTiles = this.layerTileData.get(activeLayer.type);
            this.detectedTileData.clear();
            if (layerTiles) {
              for (const [gid, data] of layerTiles.entries()) {
                this.detectedTileData.set(gid, data);
              }
            }
          }
        } else {
          debugLog('No active layer found, storing as global tileset');
        }
        
        // Preserve existing detected tile mapping if it was loaded from project data  
        const hasLayerTileData = activeLayer ? this.layerTileData.has(activeLayer.type) : false;
        
        // Create the tile palette (preserve order if mapping exists)
        this.createTilePalette(hasLayerTileData);
        
        debugLog('Tile detection completed, detected tiles:', this.detectedTileData.size);
        
        this.draw();
        debugLog('Tileset loaded and palette created');
        try {
          // Also store the loaded image into the preloaded cache so snapshots
          // and saves that rely on `_preloadedTilesetImages` will include this
          // tileset even if the live `layerTilesets` reference is mutated later.
          if (fileName) {
            this._preloadedTilesetImages.set(fileName, img);
            debugLog('Cached loaded tileset into preloaded cache:', fileName);
          }
        } catch (_e) { void _e; }
        resolve();
      };
      img.onload = handleLoad;
      img.onerror = (_e) => {
        
        reject(new Error('Failed to load tileset from data URL'));
      };
      if (cachedImg) handleLoad();
      else img.src = dataURL;
    });
  }

  // Debug method to log layer data
  public debugLayerData(): void {
    debugLog('=== LAYER DATA DEBUG ===');
    for (const layer of this.tileLayers) {
      const nonZeroTiles = layer.data.filter(gid => gid > 0).length;
      const layerTileset = this.layerTilesets.get(layer.type);
      debugLog(`Layer ${layer.name} (${layer.type}): ${nonZeroTiles} painted tiles, has tileset: ${!!layerTileset?.image}`);
    }
  }

  // Public method to redraw canvas
  public redraw(): void {
    this.draw();
  }

  public isPointerDown(): boolean {
    return this.isMouseDown;
  }

  // Getter methods for map dimensions
  public getMapWidth(): number {
    return this.mapWidth;
  }

  public getMapHeight(): number {
    return this.mapHeight;
  }

  // Method to update canvas reference when DOM element changes
  public updateCanvas(newCanvas: HTMLCanvasElement): void {
    // Clean up observers and events from the old canvas
    this.cleanupCanvasObservers();
    this.cleanupCanvasEvents();
    
    // Update canvas reference
    this.mapCanvas = newCanvas;
    
    // Reinitialize with new canvas (this will set up observers)
    this.initializeCanvas();
    
    // Rebind canvas events (this will set up mouse/wheel events)
    this.bindEvents();
    
    // Refresh the tile palette to restore tileset brushes
    this.refreshTilePalette(true);
    
    // Redraw to restore the content
    this.draw();
  }

  /** Drop canvas listeners. Used when a project save exports a map from a snapshot in a detached editor. */
  public dispose(): void {
    this.drawScheduler.cancel();
    if (this.settleTimer !== null) {
      clearTimeout(this.settleTimer);
      this.settleTimer = null;
    }
    this.cleanupCanvasObservers();
    this.cleanupCanvasEvents();
  }
}
