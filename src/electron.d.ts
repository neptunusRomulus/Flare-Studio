import type { EditorProjectData, SavedTilesetEntry } from './editor/TileMapEditor';
import type { TileLayer, MapObject } from './types';

// Session data stored per-project in .flare-session.json
interface SessionTab {
  id: string;
  name: string;
  projectPath?: string;
}

interface SessionData {
  tabs: SessionTab[];
  activeTabId: string | null;
  lastOpened?: string; // ISO timestamp
}

interface MapConfig {
  name: string;
  width: number;
  height: number;
  tileSize: number;
  tileHeight?: number;
  orientation?: 'isometric' | 'orthogonal';
  location: string;
  isStartingMap?: boolean;
  /** Saved Flare path; picks the starting tile size (Classic 1.14 = 64x32). */
  flarePath?: string;
  /** How the project was created; stored on project.json as meta.studioStart. */
  projectStart?: 'scratch' | 'template';
}

interface ProjectMapData extends EditorProjectData {
  name: string;
  width: number;
  height: number;
  tileSize: number;
  layers: TileLayer[];
  objects: MapObject[];
  tilesets: SavedTilesetEntry[];
  tilesetImages: Record<string, string>;
  version: string;
}
declare global {
  interface Window {
    electronAPI: {
      minimize: () => void;
      maximize: () => void;
      close: () => void;
      /** false/'close' = nothing unsaved; 'save' | 'discard' | 'cancel' = the user's answer. */
      confirmClose: (decision: boolean | 'close' | 'save' | 'discard' | 'cancel') => Promise<boolean>;
      onBeforeClose: (callback: (() => void) | null) => void;
      onSaveAndClose: (callback: (() => void) | null) => void;
      closeAfterSave: () => void;
      selectDirectory: () => Promise<string | null>;
      selectTilesetFile: () => Promise<string | null>;
      importIntoProject: (options: { projectPath: string; destDir: string; title?: string; filters?: Array<{ name: string; extensions: string[] }> }) => Promise<{ success: boolean; rel?: string; name?: string; error?: string; cancelled?: boolean }>;
      importIconFiles: (options: { projectPath: string; destDir?: string; title?: string; filters?: Array<{ name: string; extensions: string[] }> }) => Promise<{ success: boolean; files?: Array<{ rel: string; name: string }>; error?: string; cancelled?: boolean }>;
      selectProjectFile: (options?: { projectPath?: string | null; title?: string; filters?: Array<{ name: string; extensions: string[] }> }) => Promise<string | null>;
      getDisplaySettings: () => Promise<{ interfaceScale: number; textScale: number }>;
      setDisplaySettings: (settings: { interfaceScale: number; textScale: number }) => Promise<{ interfaceScale: number; textScale: number }>;
      setZoomFactor: (factor: number) => Promise<boolean>;
      onInterfaceScaleMenu: (callback: (kind: 'in' | 'out' | 'reset') => void) => () => void;
      createMapProject: (config: MapConfig) => Promise<{ success: boolean; projectPath?: string; error?: string }>;
      createDefaultMenus: (projectPath: string) => Promise<{ success: boolean; written?: string[]; skipped?: string[]; error?: string }>;
      openMapProject: (projectPath: string, mapName?: string) => Promise<EditorProjectData | null>;
      saveMapProject: (projectPath: string, mapData: ProjectMapData) => Promise<boolean>;
      // Phase 2: Tileset profile persistence
      saveTilesetProfiles: (projectPath: string, profiles: Record<string, any>) => Promise<{ success: boolean; path?: string; error?: string }>;
      loadTilesetProfiles: (projectPath: string) => Promise<Record<string, any> | null>;
      deleteMap: (projectPath: string, mapName: string) => Promise<{ success: boolean; message?: string }>;
      saveExportFiles: (projectPath: string, mapName: string, mapTxt: string, tilesetDef: string, options?: { spawn?: { enabled: boolean; content: string; filename?: string }; tilesetImages?: Record<string, string>; npcFiles?: Array<{ filename: string; content: string }>; portraitFiles?: Array<{ sourcePath: string; destFilename: string }>; npcTilesetImages?: Array<{ sourcePath: string; destFilename: string }>; npcAnimationFiles?: Array<{ filename: string; content: string }> }) => Promise<{ success: boolean; message?: string; validation?: { success: boolean; fileResults: Array<{ filePath: string; category: string | null; errors: string[]; warnings: string[] }> } }>;
      discoverTilesetImages: (projectPath: string) => Promise<{ tilesetImages: { [key: string]: string }; tilesets: { name: string; fileName: string }[] }>;
      fileExists: (filePath: string) => Promise<boolean>;
      listMaps: (projectPath: string) => Promise<string[]>;
      readMapFile: (projectPath: string, filename: string) => Promise<string | null>;
      updateSpawnFile: (projectPath: string, content: string) => Promise<boolean>;
      readSpawnFile: (projectPath: string) => Promise<string | null>;
      resolvePathRelative: (fromPath: string, toPath: string) => Promise<string>;
      getProjectThumbnail: (projectPath: string) => Promise<string | null>;
      checkProjectExists: (projectPath: string) => Promise<boolean>;
      // Session management (per-project)
      readSession: (projectPath: string) => Promise<SessionData | null>;
      writeSession: (projectPath: string, sessionData: SessionData) => Promise<boolean>;
      saveCrashBackup: (projectPath: string, backupData: unknown) => Promise<boolean>;
      readCrashBackup: (projectPath: string) => Promise<unknown | null>;
      clearCrashBackup: (projectPath: string) => Promise<boolean>;
      readFileAsDataURL: (filePath: string) => Promise<string | null>;
      listProjectAssetRoots: (projectPath: string, flarePath?: string | null) => Promise<string[]>;
      // NPC file management
      createNpcFile: (projectPath: string, npcData: {
        name: string;
        role: 'talker' | 'vendor' | 'quest' | 'static';
        tilesetPath?: string;
        portraitPath?: string;
      }) => Promise<{ success: boolean; filePath?: string; filename?: string; error?: string }>;
      writeNpcFile: (projectPath: string, filename: string, content: string) => Promise<boolean>;
      // Item file management
      createItemFile: (projectPath: string, itemData: {
        name: string;
        id: number;
        category?: string;
        role?: string;
        resourceSubtype?: string;
      }) => Promise<{ success: boolean; filePath?: string; filename?: string; error?: string }>;
      getItemCategories: (projectPath: string) => Promise<{ success: boolean; categories: string[]; error?: string }>;
      createItemCategory: (projectPath: string, categoryName: string) => Promise<{ success: boolean; categoryName?: string; categoryPath?: string; error?: string }>;
      ensureItemsFolders: (projectPath: string) => Promise<{ success: boolean; error?: string }>;
      getNextItemId: (projectPath: string) => Promise<{ success: boolean; nextId: number; error?: string }>;
      listItems: (projectPath: string) => Promise<{ success: boolean; items: Array<{ id: number; name: string; category: string; filePath: string; fileName: string }>; error?: string }>;
      readItemFile: (filePath: string) => Promise<{ success: boolean; data?: Record<string, unknown>; local?: Record<string, string[]>; inherited?: Record<string, string[]>; error?: string }>;
      writeItemFile: (filePath: string, itemData: Record<string, unknown>) => Promise<{ success: boolean; error?: string }>;
      deleteItemFile: (filePath: string) => Promise<{ success: boolean; error?: string }>;
      // Generic filesystem helpers for renderer
      createFolderIfNotExists: (folderPath: string) => Promise<boolean>;
      readFile: (filePath: string) => Promise<string | null>;
      getFileStats?: (filePath: string) => Promise<{ modifiedTime: number; size: number; isDirectory: boolean; isFile: boolean } | null>;
      writeFile: (filePath: string, content: string) => Promise<boolean>;
      writeFileFromDataURL: (filePath: string, dataUrl: string) => Promise<boolean>;
      deleteProjectFile: (filePath: string) => Promise<{ success: boolean; error?: string; missing?: boolean }>;
      renameProjectFile: (fromPath: string, toPath: string) => Promise<{ success: boolean; error?: string; missing?: boolean }>;
      readDir: (dirPath: string) => Promise<Array<{ name: string; isDirectory: boolean }>>;
      getProjectFolder: () => Promise<string | null>;
      // Menu event listeners
      onMenuNewMap: (callback: () => void) => void;
      onMenuOpenMap: (callback: () => void) => void;
      onMenuSaveMap: (callback: () => void) => void;
      onMenuUndo: (callback: () => void) => void;
      onMenuRedo: (callback: () => void) => void;
      // Graceful shutdown handlers
      onAppBeforeQuit: (callback: (() => void) | null) => void;
      appShutdownComplete: () => void;
      // Flare engine launcher
      selectFlareExe: () => Promise<{ path: string | null; error?: string }>;
      ensureFlareModLink: (options: {
        flarePath: string;
        projectPath: string;
      }) => Promise<{ success: boolean; modName?: string; junctionCreated?: boolean; mods?: string[]; missingMods?: string[]; error?: string }>;
      prepareFlareQuickLaunch: (options: {
        flarePath: string;
        projectPath: string;
        mapName: string;
        mode: 'current-map' | 'new-game';
      }) => Promise<{ success: boolean; slotNum?: number; loadSlot?: number; mods?: string[]; error?: string }>;
      writeFlareTestSave: (options: {
        projectPath: string;
        mapPath?: string;
        x?: number | string;
        y?: number | string;
        xp?: number | string;
        campaign?: string | string[];
        carried?: string | string[];
        equipped?: string | string[];
        currency?: number | string;
        className?: string;
        name?: string;
      }) => Promise<{ success: boolean; avatarPath?: string; testSaveDir?: string; testPrefix?: string; loadSlot?: string; error?: string }>;
      restoreSpawnBackup: (options: {
        projectPath: string;
      }) => Promise<boolean>;
      launchFlareEngine: (options: {
        flarePath: string;
        dataPath?: string;
        projectPath?: string;
        mods?: string[];
        loadSlot?: string;
        loadScript?: string;
      }) => Promise<{ success: boolean; pid?: number; error?: string }>;
      isFlareRunning: () => Promise<boolean>;
      onFlareEngineExited: (callback: (payload?: { error?: string }) => void) => void;
      // One-click Flare install (Linux for now)
      installFlare: (variant: 'modern' | 'classic') => Promise<
        | { ok: true; variant: 'modern' | 'classic'; version: string; exePath: string; dataPath: string; installDir: string; alreadyInstalled: boolean }
        | { ok: false; error: string; cancelled?: boolean }
      >;
      cancelInstallFlare?: (variant: 'modern' | 'classic') => Promise<boolean>;
      onInstallFlareProgress: (
        callback: (payload: { variant: 'modern' | 'classic'; received: number; total: number }) => void
      ) => () => void;
      openExternal: (url: string) => Promise<boolean>;
      /** Flare tilesetdef for a PNG: its own mod first, then the engine's mods by file name. */
      findTilesetDef?: (imagePath: string, flarePath?: string | null) => Promise<{ path: string; text: string } | null>;
      listTemplateActors?: (flarePath: string) => Promise<import('@/flare/templateActors').TemplateActorListing>;
      listTemplateTilesets: (flarePath: string) => Promise<{
        ok: boolean;
        error?: string;
        dataPath?: string;
        dir?: string;
        files: Array<{ name: string; path: string }>;
      }>;
    };
    __FLARE_STUDIO_PROJECT_MAPS__?: string[];
    /** @deprecated Use __FLARE_STUDIO_PROJECT_MAPS__ */
    __ISM_TILE_PROJECT_MAPS__?: string[];
  }
}

export {};





