import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import type { MapObject } from '@/types';
import type { EditorProjectData, TileMapEditor } from '@/editor/TileMapEditor';
import type { MapConfig } from '@/editor/mapConfig';
import { resolveSaveMapName } from '@/editor/mapSaveName';
import { isTypingOrDialogTarget, matchEditorTabCycleShortcut, nextEditorTabId } from '@/editor/tabCycle';
import { exportFlareTextFiles } from '@/flare/manualSaveExport';
import { slugFileName } from '@/adapters/flare/flareAdapter.cjs';
import {
  getMapSwitchCacheEnabled,
  getMapTabHistoryEnabled,
} from '@/editor/switchPerformanceSettings';

export type EditorTab = {
  id: string;
  name: string;
  projectPath?: string | null;
  config?: EditorProjectData | MapConfig | { enemy: MapObject } | null;
  tabType?: 'map' | 'enemy';
};

type SwitchToTabHelpers = {
  handleOpenMap: (projectDir: string, createTab?: boolean, mapName?: string) => Promise<void>;
  loadProjectData: (editor: TileMapEditor, mapConfig: EditorProjectData) => Promise<boolean>;
  setupAutoSave: (editor: TileMapEditor) => void;
  syncMapObjects: () => void;
  updateLayersList: () => void;
  setTabTick?: (fn?: (() => void)) => void;
};

type TabSessionState = {
  view?: { zoom: number; panX: number; panY: number };
  undo?: ReturnType<TileMapEditor['getUndoHistoryState']>;
};

type PrefetchedMapEntry = {
  promise: Promise<EditorProjectData | null>;
  bytes: number;
  fetchedAt: number;
};

const PREFETCH_TTL_MS = 15_000;
const PREFETCH_MAX_BYTES = 96 * 1024 * 1024;

const normalizeProjectPath = (path: string | null | undefined): string =>
  path ? path.replace(/\\/g, '/').toLowerCase() : '';

const prefetchKey = (projectPath: string | null | undefined, name: string): string =>
  `${normalizeProjectPath(projectPath)}|${name.toLowerCase()}`;

const estimateMapBytes = (data: unknown): number => {
  if (!data || typeof data !== 'object') return 0;
  const record = data as Record<string, unknown>;
  let bytes = 0;
  if (record.tilesetImages && typeof record.tilesetImages === 'object') {
    for (const value of Object.values(record.tilesetImages as Record<string, unknown>)) {
      if (typeof value === 'string') bytes += value.length;
    }
  }
  if (typeof record.flareMapText === 'string') bytes += record.flareMapText.length;
  const width = typeof record.width === 'number' ? record.width : 0;
  const height = typeof record.height === 'number' ? record.height : 0;
  bytes += width * height * 8;
  return bytes;
};

type CachedTabMap = {
  projectPath: string;
  name: string;
  filePath: string;
  modifiedTime: number;
  size: number;
  bytes: number;
  storedAt: number;
  data: EditorProjectData;
};

const TAB_SNAPSHOT_MAX_BYTES = 96 * 1024 * 1024;

type UseEditorTabsArgs = {
  editor: TileMapEditor | null;
  currentProjectPath: string | null;
  setCurrentProjectPath: (path: string | null) => void;
  /** Called after a same-project tab switch to keep mapConfig state in sync. */
  syncMapConfigForTab?: (name: string, width: number, height: number) => void;
  switchToTabHelpersRef: MutableRefObject<SwitchToTabHelpers>;
};

const useEditorTabs = ({
  editor,
  currentProjectPath: _currentProjectPath, // Unused - always stale by switchToTab callback time. Use prevTab?.projectPath instead.
  setCurrentProjectPath,
  syncMapConfigForTab,
  switchToTabHelpersRef
}: UseEditorTabsArgs) => {
  const [tabs, setTabs] = useState<EditorTab[]>([]);
  const [activeTabId, setActiveTabId] = useState<string | null>(null);
  const editorRef = useRef(editor);
  editorRef.current = editor;
  const tabsRef = useRef(tabs);
  tabsRef.current = tabs;
  const activeTabIdRef = useRef(activeTabId);
  activeTabIdRef.current = activeTabId;
  const [switchingTabId, setSwitchingTabId] = useState<string | null>(null);
  const switchInFlightRef = useRef(false);
  const tabSessionStatesRef = useRef(new Map<string, TabSessionState>());
  const prefetchedMapsRef = useRef(new Map<string, PrefetchedMapEntry>());
  // Snapshot of the loaded map for each visited tab. Switching back restores it
  // in memory instead of re-reading/reloading the file from disk.
  const tabMapSnapshotsRef = useRef(new Map<string, CachedTabMap>());

  const createTabFor = useCallback((name: string, projectPath?: string | null, config?: EditorProjectData | MapConfig | { enemy: MapObject } | null) => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const safeConfig = config ? JSON.parse(JSON.stringify(config)) : null;
    const isEnemyTab = safeConfig && typeof safeConfig === 'object' && !Array.isArray(safeConfig) && 'enemy' in safeConfig;
    const tab: EditorTab = {
      id,
      name,
      projectPath: projectPath ?? null,
      config: safeConfig,
      tabType: isEnemyTab ? 'enemy' : undefined
    };
    setTabs((prev) => [...prev, tab]);
    setActiveTabId(id);
    setCurrentProjectPath(projectPath ?? null);
    return tab;
  }, [setActiveTabId, setCurrentProjectPath, setTabs]);

  const closeEditorTab = useCallback((tabId: string) => {
    setTabs((prev) => {
      const index = prev.findIndex((tab) => tab.id === tabId);
      if (index === -1) return prev;
      const closingTab = prev[index];
      tabSessionStatesRef.current.delete(tabId);
      tabMapSnapshotsRef.current.delete(tabId);
      if (closingTab?.projectPath && closingTab.name) {
        prefetchedMapsRef.current.delete(prefetchKey(closingTab.projectPath, closingTab.name));
      }
      const nextTabs = prev.filter((tab) => tab.id !== tabId);
      if (activeTabId === tabId) {
        const fallback = nextTabs[index] ?? nextTabs[index - 1] ?? nextTabs[0] ?? null;
        const nextActiveId = fallback?.id ?? null;
        setActiveTabId(nextActiveId);
        setCurrentProjectPath(fallback?.projectPath ?? null);
      }
      return nextTabs;
    });
  }, [activeTabId, setActiveTabId, setCurrentProjectPath, setTabs]);

  /** Remove any cached prefetched data for a tab (called when that tab's saved data changes). */
  const invalidatePrefetchedMap = useCallback((projectPath: string | null | undefined, name: string | undefined) => {
    if (!projectPath || !name) return;
    prefetchedMapsRef.current.delete(prefetchKey(projectPath, name));
  }, []);

  /** Read map data, consuming a fresh hover-prefetched entry when available. */
  const readMapData = useCallback((projectPath: string, name: string, bypassPrefetch = false): Promise<EditorProjectData | null> => {
    const key = prefetchKey(projectPath, name);
    if (!bypassPrefetch && getMapSwitchCacheEnabled()) {
      const entry = prefetchedMapsRef.current.get(key);
      if (entry) {
        prefetchedMapsRef.current.delete(key);
        if (Date.now() - entry.fetchedAt <= PREFETCH_TTL_MS) {
          return entry.promise;
        }
      }
    }
    const api = window.electronAPI;
    if (!api?.openMapProject) return Promise.resolve(null);
    return Promise.resolve(api.openMapProject(projectPath, name)).catch(() => null);
  }, []);

  /** Hover/idle prefetch for a tab in the same project; bounded by entry count and byte budget. */
  const prefetchTab = useCallback((tabId: string) => {
    if (!getMapSwitchCacheEnabled() || switchInFlightRef.current) return;
    const tab = tabsRef.current.find(t => t.id === tabId);
    const active = tabsRef.current.find(t => t.id === activeTabIdRef.current);
    if (!tab || !active || tab.id === active.id) return;
    if (tab.tabType === 'enemy' || !tab.projectPath || !tab.name) return;
    const sameProject = normalizeProjectPath(tab.projectPath) === normalizeProjectPath(active.projectPath);
    if (!sameProject) return;
    const api = window.electronAPI;
    if (!api?.openMapProject) return;
    const key = prefetchKey(tab.projectPath, tab.name);
    const existing = prefetchedMapsRef.current.get(key);
    if (existing && Date.now() - existing.fetchedAt <= PREFETCH_TTL_MS) return;
    const entry: PrefetchedMapEntry = {
      promise: Promise.resolve(api.openMapProject(tab.projectPath, tab.name)).catch(() => null),
      bytes: 0,
      fetchedAt: Date.now(),
    };
    prefetchedMapsRef.current.set(key, entry);
    void entry.promise.then((data) => {
      if (prefetchedMapsRef.current.get(key) !== entry) return;
      if (!data) {
        // Never keep a transient read failure as a fake "map missing" result.
        prefetchedMapsRef.current.delete(key);
        return;
      }
      entry.bytes = estimateMapBytes(data);
      // Evict oldest entries until the cache is back under its byte budget.
      let total = 0;
      for (const cached of prefetchedMapsRef.current.values()) total += cached.bytes;
      while (total > PREFETCH_MAX_BYTES && prefetchedMapsRef.current.size > 0) {
        let oldestKey: string | null = null;
        let oldestTime = Infinity;
        for (const [k, v] of prefetchedMapsRef.current) {
          if (v.fetchedAt < oldestTime) {
            oldestTime = v.fetchedAt;
            oldestKey = k;
          }
        }
        if (!oldestKey) break;
        const evicted = prefetchedMapsRef.current.get(oldestKey);
        prefetchedMapsRef.current.delete(oldestKey);
        total -= evicted?.bytes ?? 0;
      }
    });
  }, []);

  const captureSessionState = useCallback((editorInstance: TileMapEditor | null, tab: EditorTab | undefined) => {
    if (!editorInstance || !tab) return;
    const state: TabSessionState = {};
    if (typeof editorInstance.getViewState === 'function') {
      state.view = editorInstance.getViewState();
    }
    if (getMapTabHistoryEnabled() && typeof editorInstance.getUndoHistoryState === 'function') {
      state.undo = editorInstance.getUndoHistoryState();
    }
    tabSessionStatesRef.current.set(tab.id, state);
  }, []);

  const restoreSessionState = useCallback((editorInstance: TileMapEditor, tab: EditorTab) => {
    const state = tabSessionStatesRef.current.get(tab.id);
    if (state?.view && typeof editorInstance.setViewState === 'function') {
      editorInstance.setViewState(state.view);
    }
    if (getMapTabHistoryEnabled() && state?.undo && typeof editorInstance.setUndoHistoryState === 'function') {
      editorInstance.setUndoHistoryState(state.undo);
    } else if (typeof editorInstance.resetUndoHistory === 'function') {
      // Never leak the previously-open map's undo stack into this tab.
      editorInstance.resetUndoHistory();
    }
  }, []);

  const switchToTab = useCallback(async (tabId: string) => {
    const editor = editorRef.current;
    const tabs = tabsRef.current;
    const activeTabId = activeTabIdRef.current;
    if (tabId === activeTabId) return;
    if (switchInFlightRef.current) return;
    const prevTab = tabs.find(t => t.id === activeTabId);
    const nextTab = tabs.find(t => t.id === tabId);
    console.log(`[TAB SWITCH] FROM: ${prevTab?.name} (${prevTab?.id}) TO: ${nextTab?.name} (${nextTab?.id})`);
    const switchStart = performance.now();
    let saveMs = 0;
    let readMs = 0;
    let loadMs = 0;
    switchInFlightRef.current = true;

    // Capture this tab's light UI state (and optional undo history) before leaving it.
    captureSessionState(editor, prevTab);

    const sameProject = !!prevTab && !!nextTab &&
      normalizeProjectPath(prevTab.projectPath) === normalizeProjectPath(nextTab.projectPath);
    const canLoadFromDisk = !!nextTab && nextTab.tabType !== 'enemy' && !!nextTab.projectPath && !!nextTab.name;
    const editorWithSwitch = editor as unknown as { setTabSwitching?: (v: boolean) => void };

    // Start reading the next map while the leaving map saves: disk read overlaps disk write.
    // Tabs whose names slug to the same file (e.g. "Map 1" / "Map_1") must read AFTER the
    // save, otherwise they load the pre-save copy and later write it back over the edits.
    const fileKeyOf = (name: string | undefined) => (name ? slugFileName(name) || name : '').toLowerCase();
    const sameFile = !!prevTab && !!nextTab && fileKeyOf(prevTab.name) === fileKeyOf(nextTab.name);
    // A snapshot is only valid while the file on disk is still the one Studio saved:
    // preset deletion / external edits bump mtime or size and force a fresh disk read.
    const cacheEnabled = getMapSwitchCacheEnabled();
    if (!cacheEnabled) tabMapSnapshotsRef.current.clear();
    let cachedNextSnapshot: CachedTabMap | null = null;
    const rawCached = cacheEnabled && canLoadFromDisk && nextTab
      ? tabMapSnapshotsRef.current.get(nextTab.id) ?? null
      : null;
    if (sameFile && nextTab) tabMapSnapshotsRef.current.delete(nextTab.id);
    if (rawCached && nextTab && !sameFile && nextTab.projectPath && nextTab.name
        && normalizeProjectPath(rawCached.projectPath) === normalizeProjectPath(nextTab.projectPath)
        && fileKeyOf(rawCached.name) === fileKeyOf(nextTab.name)) {
      try {
        const stats = await window.electronAPI?.getFileStats?.(rawCached.filePath);
        if (stats && !stats.isDirectory && stats.size === rawCached.size
            && stats.modifiedTime === rawCached.modifiedTime) {
          cachedNextSnapshot = rawCached;
        } else {
          tabMapSnapshotsRef.current.delete(nextTab.id);
        }
      } catch {
        tabMapSnapshotsRef.current.delete(nextTab.id);
      }
    } else if (rawCached && nextTab) {
      tabMapSnapshotsRef.current.delete(nextTab.id);
    }
    const useCachedNextMap = !!cachedNextSnapshot && !sameFile;
    // A tab restored from its in-memory snapshot is not reloaded; skip the spinner.
    if (!useCachedNextMap) setSwitchingTabId(tabId);

    let nextMapPromise: Promise<EditorProjectData | null> | null = null;
    if (sameProject && canLoadFromDisk && editor && !sameFile && !useCachedNextMap) {
      nextMapPromise = readMapData(nextTab.projectPath as string, nextTab.name);
    }

    let persistOk = !editor || !prevTab;
    const saveStart = performance.now();
    try {
      if (editor && prevTab) {
        try {
          await editor.ensureTilesetsLoaded();
        } catch (err) {
          console.warn('Failed to ensure tilesets loaded before switching:', err);
        }

        const editorName = typeof editor.getMapName === 'function' ? editor.getMapName() : undefined;
        const persistName = resolveSaveMapName(editorName, prevTab.name);
        const editorIsDirty =
          typeof (editor as unknown as { getUnsavedChanges?: () => boolean }).getUnsavedChanges === 'function'
            ? (editor as unknown as { getUnsavedChanges: () => boolean }).getUnsavedChanges()
            : true;
        if (!editorIsDirty) {
          persistOk = true;
        } else if (prevTab.projectPath) {
          const saved = await editor.saveProjectData(prevTab.projectPath, persistName ? { mapName: persistName } : undefined);
          if (saved !== false) {
            const exported = await exportFlareTextFiles(editor, prevTab.projectPath);
            if (exported) {
              editor.markAsFullySaved?.();
              persistOk = true;
            } else {
              // JSON was written but the Flare map text was not — keep the crash backup.
              persistOk = true;
            }
          }
        } else if (typeof editor.getProjectData === 'function') {
          const snapshot = await editor.getProjectData();
          const safeSnapshot = JSON.parse(JSON.stringify(snapshot));
          setTabs((prev) => prev.map((t) => t.id === prevTab.id ? { ...t, config: safeSnapshot } : t));
          persistOk = true;
        }
        if (persistOk && typeof editor.cancelPendingAutoSave === 'function') {
          editor.cancelPendingAutoSave();
        }
        if (persistOk) {
          invalidatePrefetchedMap(prevTab.projectPath, prevTab.name);
          // Keep the just-saved map in memory so revisiting this tab does not reload it.
          if (cacheEnabled && prevTab.projectPath && prevTab.name && prevTab.tabType !== 'enemy'
              && typeof editor.getProjectData === 'function') {
            try {
              const savedJsonPath = `${prevTab.projectPath.replace(/\\/g, '/').replace(/\/+$/, '')}/${slugFileName(persistName || prevTab.name)}.json`;
              const hasJsonMap = await window.electronAPI?.fileExists?.(savedJsonPath);
              // Legacy maps/*.txt tabs (no Studio JSON) need the legacy loader on revisit.
              if (hasJsonMap) {
                const stats = await window.electronAPI?.getFileStats?.(savedJsonPath);
                if (stats && !stats.isDirectory) {
                  const snapshot = await editor.getProjectData();
                  if (snapshot && !(snapshot as { enemy?: unknown }).enemy) {
                    const data = JSON.parse(JSON.stringify(snapshot)) as EditorProjectData;
                    const bytes = estimateMapBytes(data);
                    const entry: CachedTabMap = {
                      projectPath: prevTab.projectPath,
                      name: prevTab.name,
                      filePath: savedJsonPath,
                      modifiedTime: stats.modifiedTime,
                      size: stats.size,
                      bytes,
                      storedAt: Date.now(),
                      data,
                    };
                    const map = tabMapSnapshotsRef.current;
                    let total = 0;
                    for (const cached of map.values()) total += cached.bytes;
                    for (const [id, cached] of [...map.entries()].sort((a, b) => a[1].storedAt - b[1].storedAt)) {
                      if (total + bytes <= TAB_SNAPSHOT_MAX_BYTES) break;
                      if (id === prevTab.id) continue;
                      map.delete(id);
                      total -= cached.bytes;
                    }
                    if (total + bytes <= TAB_SNAPSHOT_MAX_BYTES) map.set(prevTab.id, entry);
                  }
                }
              }
            } catch (snapshotErr) {
              console.warn('Could not keep map snapshot for tab switch:', snapshotErr);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Error during tab switch save:', e);
      persistOk = false;
    }
    saveMs = performance.now() - saveStart;
    if (editor && prevTab && !persistOk) {
      console.error('Aborting tab switch: the current map could not be saved. The new NPC/objects stay in memory on this tab.');
      setSwitchingTabId(null);
      switchInFlightRef.current = false;
      return;
    }

    if (!nextTab) {
      setActiveTabId(null);
      setSwitchingTabId(null);
      switchInFlightRef.current = false;
      return;
    }

    /** Put everything back on the leaving tab after a failed load. */
    const revertToPreviousTab = async (reason: unknown) => {
      console.warn(`[TAB SWITCH] Could not load "${nextTab.name}"; staying on "${prevTab?.name}".`, reason);
      setActiveTabId(prevTab?.id ?? null);
      setCurrentProjectPath(prevTab?.projectPath ?? null);
      if (!editor) return;
      if (prevTab && prevTab.tabType !== 'enemy' && prevTab.name && typeof editor.setMapName === 'function') {
        editor.setMapName(prevTab.name);
      }
      if (typeof editor.setCurrentProjectPath === 'function') {
        editor.setCurrentProjectPath(prevTab?.projectPath ?? null);
      }
      if (!prevTab || prevTab.tabType === 'enemy' || !prevTab.projectPath || !prevTab.name) return;
      try {
        const prevData = await window.electronAPI?.openMapProject?.(prevTab.projectPath, prevTab.name);
        if (!prevData) return;
        if (prevData.flareMapText) {
          editor.setMapName(prevTab.name);
          editor.loadFlareMapTxt(prevData.flareMapText);
          await editor.restoreImportedLayerTilesets?.(prevTab.projectPath);
          await editor.applyPresetRegistry?.(prevTab.projectPath);
          if (typeof editor.setMapName === 'function') editor.setMapName(prevTab.name);
          const width = typeof editor.getMapWidth === 'function' ? editor.getMapWidth() : 20;
          const height = typeof editor.getMapHeight === 'function' ? editor.getMapHeight() : 15;
          syncMapConfigForTab?.(prevTab.name, width, height);
        } else {
          const ok = await switchToTabHelpersRef.current.loadProjectData(editor, prevData);
          if (!ok) return;
          if (typeof editor.setMapName === 'function') editor.setMapName(prevTab.name);
          const width = typeof (prevData as { width?: number }).width === 'number' ? (prevData as { width: number }).width : 20;
          const height = typeof (prevData as { height?: number }).height === 'number' ? (prevData as { height: number }).height : 15;
          syncMapConfigForTab?.(prevTab.name, width, height);
        }
        restoreSessionState(editor, prevTab);
        switchToTabHelpersRef.current.setupAutoSave(editor);
        switchToTabHelpersRef.current.updateLayersList();
        switchToTabHelpersRef.current.syncMapObjects();
        try { switchToTabHelpersRef.current.setTabTick?.(); } catch (e) { void e; }
      } catch (reloadError) {
        console.error('Tab switch rollback could not reload the previous map:', reloadError);
      }
    };

    // Switch the active tab first so UI feedback is immediate; the previous map stays
    // visible on the canvas until the next map is fully loaded (no blank-grid flash).
    setActiveTabId(tabId);
    setCurrentProjectPath(nextTab.projectPath ?? null);
    if (editor && typeof editor.setCurrentProjectPath === 'function') {
      editor.setCurrentProjectPath(nextTab.projectPath ?? null);
    }

    // Block auto-save for the entire load window so a periodic timer cannot overwrite
    // the newly saved map file with a half-loaded grid.
    editorWithSwitch.setTabSwitching?.(true);
    let switchSucceeded = true;

    try {
      if (nextTab.tabType === 'enemy') {
        return;
      }

      if (nextTab.config && !editor) {
        try {
          const cfgCheck = nextTab.config as EditorProjectData;
          if (nextTab.projectPath && (!cfgCheck.tilesetImages || Object.keys(cfgCheck.tilesetImages || {}).length === 0) && nextTab.name) {
            await switchToTabHelpersRef.current.handleOpenMap(nextTab.projectPath, false, nextTab.name);
            if (editor) switchToTabHelpersRef.current.setupAutoSave(editor);
            return;
          }
        } catch {
          // ignore and fall back to normal restore
        }
      }

      if (nextTab.projectPath && nextTab.name) {
        const isDifferentProject = !sameProject;

        if (isDifferentProject) {
          // Different project - need full project load which resets editor
          await switchToTabHelpersRef.current.handleOpenMap(nextTab.projectPath, false, nextTab.name);
        } else if (editor && typeof switchToTabHelpersRef.current.loadProjectData === 'function') {
          const readStart = performance.now();
          const mapData = useCachedNextMap && cachedNextSnapshot
            ? JSON.parse(JSON.stringify(cachedNextSnapshot.data)) as EditorProjectData
            : await (nextMapPromise ?? readMapData(nextTab.projectPath, nextTab.name, sameFile));
          readMs = performance.now() - readStart;
          const loadStart = performance.now();
          let loadedOk = false;

          if (mapData) {
            if (mapData.flareMapText) {
              // Authored maps/*.txt files load from text rather than Studio JSON.
              if (typeof editor.setMapName === 'function') editor.setMapName(nextTab.name);
              editor.loadFlareMapTxt(mapData.flareMapText);
              loadedOk = true;
              try {
                await editor.restoreImportedLayerTilesets?.(nextTab.projectPath);
              } catch (tilesetErr) {
                console.warn('Failed to restore tilesets for legacy map:', tilesetErr);
              }
              try {
                await editor.applyPresetRegistry?.(nextTab.projectPath);
              } catch (presetErr) {
                console.warn('Failed to apply preset registry for legacy map:', presetErr);
              }
              if (typeof editor.setMapName === 'function') editor.setMapName(nextTab.name);
              const width = typeof editor.getMapWidth === 'function' ? editor.getMapWidth() : 20;
              const height = typeof editor.getMapHeight === 'function' ? editor.getMapHeight() : 15;
              syncMapConfigForTab?.(nextTab.name, width, height);
            } else {
              loadedOk = await switchToTabHelpersRef.current.loadProjectData(editor, mapData);
              if (loadedOk) {
                // Keep mapConfig state in sync with the newly-loaded tab so that
                // handleMapResize / MapSettingsDialog always operate on the correct map.
                const loadedName = (mapData as { name?: string }).name?.trim() || nextTab.name;
                const loadedWidth = typeof (mapData as { width?: number }).width === 'number' ? (mapData as { width: number }).width : 20;
                const loadedHeight = typeof (mapData as { height?: number }).height === 'number' ? (mapData as { height: number }).height : 15;
                syncMapConfigForTab?.(loadedName, loadedWidth, loadedHeight);
              }
            }
          }

          if (loadedOk) {
            restoreSessionState(editor, nextTab);
            switchToTabHelpersRef.current.setupAutoSave(editor);
            switchToTabHelpersRef.current.updateLayersList();
            switchToTabHelpersRef.current.syncMapObjects();
            try { switchToTabHelpersRef.current.setTabTick?.(); } catch (e) { void e; }
          } else if (!mapData) {
            // File not found for this tab. Update the editor's map name so that any
            // subsequent save (manual or auto) targets THIS tab's file rather than the
            // previously-loaded map's file.
            console.warn(`[TAB SWITCH] Map file not found for tab "${nextTab.name}" — trying maps/*.txt`);
            const filename = nextTab.name.toLowerCase().endsWith('.txt') ? nextTab.name : `${nextTab.name}.txt`;
            const text = await window.electronAPI?.readMapFile?.(nextTab.projectPath, filename);
            if (text && typeof (editor as { loadFlareMapTxt?: (s: string) => void }).loadFlareMapTxt === 'function') {
              if (typeof editor.setMapName === 'function') editor.setMapName(nextTab.name);
              (editor as { loadFlareMapTxt: (s: string) => void }).loadFlareMapTxt(text);
              await (editor as { restoreImportedLayerTilesets?: (projectPath?: string | null) => Promise<void> })
                .restoreImportedLayerTilesets?.(nextTab.projectPath);
              await editor.applyPresetRegistry?.(nextTab.projectPath);
              if (typeof editor.setMapName === 'function') editor.setMapName(nextTab.name);
              const width = typeof (editor as { getMapWidth?: () => number }).getMapWidth === 'function'
                ? (editor as { getMapWidth: () => number }).getMapWidth()
                : 20;
              const height = typeof (editor as { getMapHeight?: () => number }).getMapHeight === 'function'
                ? (editor as { getMapHeight: () => number }).getMapHeight()
                : 15;
              syncMapConfigForTab?.(nextTab.name, width, height);
              restoreSessionState(editor, nextTab);
              switchToTabHelpersRef.current.setupAutoSave(editor);
              switchToTabHelpersRef.current.updateLayersList();
              switchToTabHelpersRef.current.syncMapObjects();
              loadedOk = true;
            } else {
              // No disk file and no authored maps/*.txt: this is a brand-new (or
              // emptied) tab. Clear the previous map's grid so its tiles/objects
              // don't bleed into this tab, then stay here rather than reverting —
              // a new tab legitimately has nothing on disk yet.
              if (editor && typeof (editor as unknown as { clearMapGrid?: () => void }).clearMapGrid === 'function') {
                try { (editor as unknown as { clearMapGrid: () => void }).clearMapGrid(); } catch (_err) { void _err; }
              }
              if (typeof editor.setMapName === 'function') editor.setMapName(nextTab.name);
              restoreSessionState(editor, nextTab);
              switchToTabHelpersRef.current.setupAutoSave(editor);
              switchToTabHelpersRef.current.updateLayersList();
              switchToTabHelpersRef.current.syncMapObjects();
              try { switchToTabHelpersRef.current.setTabTick?.(); } catch (e) { void e; }
              loadedOk = true;
            }
          }

          if (!loadedOk) throw new Error(`Map file missing or invalid for tab "${nextTab.name}"`);
          loadMs = performance.now() - loadStart;
        } else {
          // Fallback to full load if no loadProjectData available
          await switchToTabHelpersRef.current.handleOpenMap(nextTab.projectPath, false, nextTab.name);
        }
      }

    } catch (loadError) {
      switchSucceeded = false;
      await revertToPreviousTab(loadError);
    } finally {
      // Always unblock auto-save when the tab switch completes (or fails).
      editorWithSwitch.setTabSwitching?.(false);
      setSwitchingTabId(null);
      switchInFlightRef.current = false;
      console.log(
        `[TAB SWITCH TIMING] ${prevTab?.name ?? '(none)'} -> ${nextTab.name}`,
        { saveMs: Math.round(saveMs), readMs: Math.round(readMs), loadMs: Math.round(loadMs), totalMs: Math.round(performance.now() - switchStart), ok: switchSucceeded }
      );
    }
  }, [
    captureSessionState,
    invalidatePrefetchedMap,
    readMapData,
    restoreSessionState,
    setActiveTabId,
    setCurrentProjectPath,
    setTabs,
    syncMapConfigForTab,
    switchToTabHelpersRef,
  ]);

  const openOrCreateMapTab = useCallback(async (name: string, projectPath: string) => {
    const safe = String(name || '').replace(/\.(txt|json)$/i, '').trim();
    if (!safe || !projectPath) return false;
    const norm = (value: string) => value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase();
    const fileKey = (value: string) => slugFileName(String(value || '').replace(/\.(json|txt)$/i, '')).toLowerCase();
    const wantedKey = fileKey(safe);
    const existing = tabsRef.current.find(
      (tab) => fileKey(tab.name) === wantedKey && norm(tab.projectPath || '') === norm(projectPath),
    );
    if (existing) {
      if (existing.id !== activeTabIdRef.current) {
        await switchToTab(existing.id);
        return activeTabIdRef.current === existing.id;
      }
      return true;
    }
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const tab: EditorTab = { id, name: safe, projectPath, config: null };
    tabsRef.current = [...tabsRef.current, tab];
    setTabs(tabsRef.current);
    await switchToTab(id);
    return activeTabIdRef.current === id;
  }, [switchToTab, setTabs]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const direction = matchEditorTabCycleShortcut(event);
      if (!direction) return;
      if (isTypingOrDialogTarget(event.target)) return;
      const nextId = nextEditorTabId(tabsRef.current, activeTabIdRef.current, direction);
      if (!nextId) return;
      event.preventDefault();
      event.stopPropagation();
      void switchToTab(nextId);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [switchToTab]);

  const activeTab = useMemo(() => tabs.find(t => t.id === activeTabId) || null, [tabs, activeTabId]);
  const isEnemyTabActive = !!activeTab && activeTab.tabType === 'enemy';

  return {
    tabs,
    setTabs,
    activeTabId,
    setActiveTabId,
    activeTab,
    isEnemyTabActive,
    createTabFor,
    closeEditorTab,
    switchToTab,
    openOrCreateMapTab,
    switchingTabId,
    prefetchTab,
  };
};
export default useEditorTabs;
