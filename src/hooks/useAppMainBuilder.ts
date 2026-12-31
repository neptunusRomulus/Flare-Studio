import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadingOverlay } from '@/components/loadingOverlayStore';
import { isProjectEmptyAfterDelete } from '@/hooks/mapDelete';
import { markPreMapSlots } from '@/flare/projectTemplate';
import { shouldCreatePreMapEditor } from '@/hooks/preMapEditor';
import { clearProjectForReload } from '@/hooks/useProjectSession';
import useDialogsCtx from './useDialogsCtx';
import buildConfirmDialogProps from './buildConfirmDialogProps';
import useAppMainState, { AssetOriginPreset, ImportReviewData } from './useAppMainState';
import useUndoRedoZoom from './useUndoRedoZoom';
import useTooltip from './useTooltip';
import useMapConfig from './useMapConfig';
import useEditorTabs from './useEditorTabs';
import type { EditorTab } from './useEditorTabs';
import useProjectManager from './useProjectManager';
type ProjectManagerParams = Parameters<typeof useProjectManager>[0];
import useLayerHandlers from './useLayerHandlers';
import useMapHandlers from './useMapHandlers';
import useAppEffects from './useAppEffects';
import useNpcDrag from './useNpcDrag';
import useEventDrag from './useEventDrag';
import useEventScripts from './useEventScripts';
import { useSaveHealth } from '@/context/SaveHealthContext';
import type { ScriptUsageLiveMap } from '@/editor/eventScripts';
import { normalizeEventScriptPath } from '@/editor/eventScripts';
import { presetPathForObject } from '@/editor/presetRegistry';
import { LIVE_MAP_FILE, presetInstanceIdentityOfObject, type PresetInstance } from '@/editor/presetUsage';
import { usePresetDeletion } from './usePresetDeletion';
import { npcFilePath } from '@/utils/npcFileHydrate';
import { enemyFilePath } from '@/utils/enemyFileHydrate';
import useObjectEditing from './useObjectEditing';
import useAppMainObjectCommands from './useAppMainObjectCommands';
import { useMapInstanceActions } from './useMapInstanceActions';
import useAppMainSidebarDeps, { type ProjectManagerView } from './useAppMainSidebarDeps';
import usePresetInstances from './usePresetInstances';
import useVendorDialogs from './useVendorDialogs';
import useClearLayerHandler from './useClearLayerHandler';
import { normalizeItemsForState } from '@/utils/items';
import { buildConstantStockString } from '@/utils/parsers';
// ItemRole type intentionally not imported — unused in this module
import { toast } from '@/hooks/use-toast';
import useActiveGidCallback from './useActiveGidCallback';
import useHoverGidCallback from './useHoverGidCallback';
import useDeleteActiveTab from './useDeleteActiveTab';
import buildConfirmActionHandlers from './useConfirmActionHandlers';
import useBeforeCreateMap from './useBeforeCreateMap';
import { TileMapEditor } from '@/editor/TileMapEditor';
import type { EditorProjectData } from '@/editor/TileMapEditor';
import type { MapObject } from '@/types';
import { slugFileName } from '@/adapters/flare/flareAdapter.cjs';
import { resolveSaveMapName } from '@/editor/mapSaveName';

const mapFileKey = (value: string | null | undefined): string => {
  const base = String(value || '')
    .replace(/\\/g, '/')
    .split('/')
    .pop()!
    .replace(/\.(json|txt)$/i, '');
  return slugFileName(base).toLowerCase();
};

export default function useAppMainBuilder() {
  type EditorTabsType = ReturnType<typeof useEditorTabs>;
  type ProjectManagerType = ReturnType<typeof useProjectManager>;

  const {
    editorRefs,
    editorSetup,
    loadProjectData,
    preferences,
    appState,
    toolbarState,
    helpState,
    currentProjectPath,
    setCurrentProjectPath,
    showActiveGid,
    setShowActiveGid,
    debugMode,
    setDebugMode,
    showImportReview,
    setShowImportReview,
    importReviewOriginPreset,
    setImportReviewOriginPreset,
    importReviewData,
    setImportReviewData,
    itemsHook,
    vendorState,
    showQuestDialog,
    setShowQuestDialog,
    editingQuestId,
    questDraft,
    setQuestDraft,
    rulesList,
    handleOpenQuestDialog,
    handleCloseQuestDialog,
    handleOpenQuestEditDialog,
    handleSaveQuest,
    handleRenameQuestId
  } = useAppMainState();

  const { isDarkMode, setIsDarkMode } = preferences;
  const { itemsList, expandedItemCategories, setExpandedItemCategories, handleOpenItemEdit, handleOpenItemDialog } = itemsHook;

  const dialogsCtx = useDialogsCtx({
    showQuestDialog,
    setShowQuestDialog,
    questDraft,
    setQuestDraft,
    handleOpenQuestDialog,
    handleCloseQuestDialog,
    handleSaveQuest,
    handleRenameQuestId
  });

  const [showStatusDialog, setShowStatusDialog] = useState(false);
  const handleOpenStatusDialog = useCallback(() => {
    setShowStatusDialog(true);
  }, []);
  const handleCloseStatusDialog = useCallback(() => {
    setShowStatusDialog(false);
  }, []);

  const {
    editor,
    setEditor,
    canvasRef,
    setupAutoSaveWrapper: setupAutoSave,
    updateLayersListWrapper: updateLayersList,
    updateLayersListRef,
    syncMapObjectsWrapper: syncMapObjects,
    syncMapObjectsRef,
    handlePlaceActorOnMap,
    handleUnplaceActorFromMap,
    handleDeleteMapNpcInstance,
    handleDuplicateMapNpcInstance,
    handlePlaceEventOnMap,
    handleFillSelection,
    handleDeleteSelection,
    handleClearSelection
  } = editorSetup;

  // Wire up active GID callback to track current brush GID
  useActiveGidCallback(editor as TileMapEditor | null, toolbarState.setActiveGidValue);

  // Wire up hover GID callback to track GID under cursor
  useHoverGidCallback(editor as TileMapEditor | null, toolbarState.hoverCoords, toolbarState.setHoverGidValue);

  // Get the REAL syncMapObjects from useMapHandlers - not the wrapper
  // This needs to be before useAppEffects so the ref gets the real function
  const { syncMapObjects: realSyncMapObjects, updateLayersList: realUpdateLayersList } = useMapHandlers({
    editor: editor as any,
    setMapObjects: appState.setMapObjects,
    setLayers: appState.setLayers,
    setActiveLayerId: appState.setActiveLayerId
  });

  const activeTabForSaveRef = useRef<{ name: string } | null>(null);

  const [saveStatus, setSaveStatusState] = useState<'saving' | 'saved' | 'unsaved' | 'backed-up' | 'error'>('saved');
  const [lastSaveTime, setLastSaveTime] = useState(0);
  const [backedUpAt, setBackedUpAt] = useState<number | null>(null);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const applySaveStatus = useCallback((status: 'saving' | 'saved' | 'unsaved' | 'backed-up' | 'error') => {
    setSaveStatusState(status);
    setHasUnsavedChanges(status === 'unsaved' || status === 'error' || status === 'backed-up' || status === 'saving');
    if (status === 'saved') {
      setLastSaveTime(Date.now());
      setBackedUpAt(null);
    }
    if (status === 'backed-up') setBackedUpAt(Date.now());
  }, []);
  const handleSaveStatus = useCallback((status: React.SetStateAction<'saving' | 'saved' | 'unsaved' | 'backed-up' | 'error'>) => {
    if (typeof status === 'function') {
      setSaveStatusState((prev) => {
        const next = status(prev);
        setHasUnsavedChanges(next === 'unsaved' || next === 'error' || next === 'backed-up' || next === 'saving');
        if (next === 'saved') {
          setLastSaveTime(Date.now());
          setBackedUpAt(null);
        }
        if (next === 'backed-up') setBackedUpAt(Date.now());
        return next;
      });
      return;
    }
    applySaveStatus(status);
  }, [applySaveStatus]);

  useEffect(() => {
    const prev = editorRefs.editorOptsRef.current ?? {};
    // eslint-disable-next-line react-hooks/immutability -- existing opts ref write
    editorRefs.editorOptsRef.current = {
      ...prev,
      setSaveStatus: handleSaveStatus,
      setHasUnsavedChanges,
    };
  }, [editorRefs.editorOptsRef, handleSaveStatus]);

  useEffect(() => {
    if (!editor) return;
    editor.setSaveStatusCallback(applySaveStatus);
  }, [editor, applySaveStatus]);


  const mapConfig = useMapConfig({
    editor: editor ?? null,
    setEditor,
    canvasRef,
    isDarkMode,
    setupAutoSave,
    updateLayersList,
    syncMapObjects,
    showToolbarTemporarily: toolbarState.showToolbarTemporarily,
    showBottomToolbarTemporarily: toolbarState.showBottomToolbarTemporarily,
    getCreateTabFor: () => (appState.createTabForRef?.current ?? null),
    getBeforeCreateMap: () => (appState.beforeCreateMapRef?.current ?? null),
    getActiveTab: () => activeTabForSaveRef.current,
    currentProjectPath,
    setLayers: appState.setLayers,
    setActiveLayerId: appState.setActiveLayerId,
    setStamps: toolbarState.setStamps,
    setSelectedStamp: () => {},
    setMapObjects: appState.setMapObjects,
    setHoverCoords: toolbarState.setHoverCoords,
    setBrushTool: () => {},
    setShowSeparateDialog: () => {},
    setBrushToSeparate: () => {},
    setSaveStatus: handleSaveStatus,
    setHasUnsavedChanges,
    setHasSelection: toolbarState.setHasSelection,
    setSelectionCount: toolbarState.setSelectionCount
  });

  
  const editorTabs = useEditorTabs({
    editor: editor ?? null,
    currentProjectPath,
    setCurrentProjectPath,
    syncMapConfigForTab: mapConfig.syncMapConfigForTab,
    switchToTabHelpersRef: editorRefs.switchToTabHelpersRef
  }) as EditorTabsType;
  const { tabs, activeTabId, setTabs, setActiveTabId, switchToTab, createTabFor, closeEditorTab, openOrCreateMapTab, switchingTabId, prefetchTab } = editorTabs as unknown as EditorTabsType;
  activeTabForSaveRef.current = (tabs.find((t: { id: string; name: string }) => t.id === activeTabId) as { name: string } | undefined) ?? null;

  const handleCloseEditorTab = useCallback(async (tabId: string) => {
    const tab = (tabs as Array<{ id: string; name: string; tabType?: 'map' | 'enemy'; projectPath?: string | null }>).find((entry) => entry.id === tabId);
    if (!tab) return;
    if (tab.tabType !== 'enemy' && tab.id === activeTabId && editor && tab.projectPath) {
      const editorIsDirty =
        typeof (editor as unknown as { getUnsavedChanges?: () => boolean }).getUnsavedChanges === 'function'
          ? (editor as unknown as { getUnsavedChanges: () => boolean }).getUnsavedChanges()
          : true;
      if (editorIsDirty) {
        try {
          await editor.ensureTilesetsLoaded();
        } catch (err) {
          console.warn('Failed to ensure tilesets loaded before closing a tab:', err);
        }
        const editorName = typeof editor.getMapName === 'function' ? editor.getMapName() : undefined;
        const persistName = resolveSaveMapName(editorName, tab.name);
        const saved = await editor.saveProjectData(tab.projectPath, persistName ? { mapName: persistName } : undefined);
        if (saved === false) return;
      }
    }
    closeEditorTab(tabId);
  }, [activeTabId, closeEditorTab, editor, tabs]);


  // Wire up the before-create-map callback so that when the user creates a new map,
  // the CURRENT map's full state (including any imported tileset images) is saved to
  // disk BEFORE the editor is reset for the new map.
  const { handleBeforeCreateMap: beforeCreateMapFn } = useBeforeCreateMap({
    editor: editor ?? null,
    activeTabId: activeTabId ?? null,
    tabs: tabs as import('./useEditorTabs').EditorTab[],
    setTabs: setTabs as React.Dispatch<React.SetStateAction<import('./useEditorTabs').EditorTab[]>>,
    currentProjectPath
  });
  useEffect(() => {
    if (appState.beforeCreateMapRef) {
      // eslint-disable-next-line react-hooks/immutability -- existing before-create ref write
      appState.beforeCreateMapRef.current = beforeCreateMapFn;
    }
  }, [appState.beforeCreateMapRef, beforeCreateMapFn]);

  const _beforeCreateRunningRef = useRef(false);
  const handleBeforeCreateMap = async () => {
    if (_beforeCreateRunningRef.current) return;
    _beforeCreateRunningRef.current = true;
    try {
      const fn = appState.beforeCreateMapRef?.current;
      if (fn) await fn();
    } finally {
      _beforeCreateRunningRef.current = false;
    }
  };

  useAppEffects({
    createTabForRef: appState.createTabForRef,
    createTabFor,
    beforeCreateMapRef: appState.beforeCreateMapRef,
    handleBeforeCreateMap,
    tabs,
    activeTabId,
    currentProjectPath,
    setActiveTabId,
    updateLayersList: realUpdateLayersList,
    updateLayersListRef,
    syncMapObjects: realSyncMapObjects,
    syncMapObjectsRef,
    setupAutoSaveWrapper: setupAutoSave,
    setTabTick: appState.setTabTick,

    // Editor and toolbar sync (ensure UI tool state is forwarded to the editor)
    editor,
    selectedTool: toolbarState.effectiveSelectedTool,
    selectedBrushTool: toolbarState.selectedBrushTool,
    selectedSelectionTool: toolbarState.effectiveSelectedSelectionTool,
    selectedShapeTool: toolbarState.selectedShapeTool,
    stampMode: toolbarState.stampMode,
    selectedStamp: toolbarState.selectedStamp,
    setSelectionCount: toolbarState.setSelectionCount,
    setHasSelection: toolbarState.setHasSelection
  });
  const { pendingMapConfig, setPendingMapConfig, showWelcome: appShowWelcome } = appState;

  useEffect(() => {
    const pending = pendingMapConfig;
    if (!pending || editor || !canvasRef?.current || appShowWelcome) return;

    const createEditorWithConfig = async () => {
      try {
        const newEditor = new TileMapEditor(canvasRef.current!);
        if (pending.name) newEditor.setMapName((pending as EditorProjectData).name!);
        
        // Set the current project path so tilesets store full paths when imported
        if (currentProjectPath) {
          newEditor.setCurrentProjectPath(currentProjectPath);
        }

        newEditor.setMapSize((pending as EditorProjectData).width ?? 20, (pending as EditorProjectData).height ?? 15);

        const pendingData = pending as EditorProjectData;
        try {
          if (pendingData.flareMapText) {
            // A legacy Flare mod has authored maps/*.txt and no Studio root JSON.
            newEditor.loadFlareMapTxt(pendingData.flareMapText);
            if (currentProjectPath) {
              try {
                await newEditor.restoreImportedLayerTilesets(currentProjectPath);
              } catch (tilesetErr) {
                console.warn('Failed to restore tilesets for legacy map:', tilesetErr);
              }
              try {
                await newEditor.applyPresetRegistry?.(currentProjectPath);
              } catch (presetErr) {
                console.warn('Failed to apply preset registry for legacy map:', presetErr);
              }
            }
            if (pendingData.name) newEditor.setMapName(pendingData.name);
          } else {
            newEditor.loadProjectData(pendingData);
          }
        } catch (err) {
          console.warn('Failed to load project data into new editor:', err);
        }

        // After loading project data, force refresh of tileset palette
        // to ensure imported brushes/tiles display in the sidebar
        try {
          const activeLayerType = typeof newEditor.getActiveLayerType === 'function'
            ? newEditor.getActiveLayerType()
            : null;
          if (activeLayerType && typeof newEditor.updateCurrentTileset === 'function') {
            newEditor.updateCurrentTileset(activeLayerType);
          }
          if (typeof newEditor.refreshTilePalette === 'function') {
            newEditor.refreshTilePalette(true);
          }
        } catch (e) {
          console.warn('Palette refresh after loadProjectData failed:', e);
        }

        try { setupAutoSave(newEditor); } catch (err) { console.warn('Failed to setup autosave:', err); }
        setEditor(newEditor);
        try {
          const restoredLayers = typeof newEditor.getLayers === 'function' ? newEditor.getLayers() : [];
          try { appState.setLayers(Array.isArray(restoredLayers) ? [...restoredLayers] : []); } catch (e) { console.warn('setLayers failed', e); }
          try { appState.setActiveLayerId?.(typeof newEditor.getActiveLayerId === 'function' ? newEditor.getActiveLayerId() : null); } catch (e) { console.warn('setActiveLayerId failed', e); }
        } catch (err) {
          console.warn('Failed to hydrate appState from new editor:', err);
        }
        mapConfig.setMapInitialized(true);
        mapConfig.setShowCreateMapDialog(false);
        toolbarState.showToolbarTemporarily?.();
        toolbarState.showBottomToolbarTemporarily?.();

        setTimeout(() => {
          try { updateLayersList(); } catch (err) { console.warn(err); }
          try { syncMapObjects(); } catch (err) { console.warn(err); }
          try {
            // Re-refresh palette after a small delay to ensure DOM is ready
            const activeLayerType = typeof newEditor.getActiveLayerType === 'function'
              ? newEditor.getActiveLayerType()
              : null;
            if (activeLayerType && typeof newEditor.updateCurrentTileset === 'function') {
              newEditor.updateCurrentTileset(activeLayerType);
            }
            if (typeof newEditor.refreshTilePalette === 'function') {
              newEditor.refreshTilePalette(true);
            }
          } catch (err) { void err; }
          try { newEditor.redraw(); } catch (err) { void err; }
          // Bump tabTick so TilesetPalette re-polls the newly loaded tileset images.
          // This fires after the 150ms delay, giving data-URL images time to decode.
          try { appState.setTabTick((t: number) => (t || 0) + 1); } catch (err) { void err; }
        }, 150);

        setPendingMapConfig(null);
      } catch (error) {
        console.error('Failed to create editor with pending config:', error);
        setPendingMapConfig(null);
        mapConfig.setMapInitialized(false);
      }
    };

    void createEditorWithConfig();
  }, [pendingMapConfig, editor, canvasRef, appShowWelcome, setupAutoSave, mapConfig, updateLayersList, syncMapObjects, setEditor, setPendingMapConfig, toolbarState, appState, currentProjectPath]);
  // Loading overlay while a project opens / its map config loads into the editor
  const projectLoading = !!appState.isOpeningProject || !!pendingMapConfig;
  useEffect(() => {
    if (projectLoading) loadingOverlay.begin('project');
    else loadingOverlay.end('project');
  }, [projectLoading]);
  useEffect(() => () => loadingOverlay.end('project'), []);

  // Empty project (no maps): create a blank editor so the sidebar + palette dock render before the first map.
  useEffect(() => {
    if (!shouldCreatePreMapEditor({
      hasEditor: !!editor,
      canvasMounted: !!canvasRef?.current,
      showWelcome: !!appShowWelcome,
      isOpeningProject: !!appState.isOpeningProject,
      hasPendingMapConfig: !!pendingMapConfig,
      mapInitialized: !!mapConfig.mapInitialized,
      projectPath: currentProjectPath,
    })) return;
    try {
      const blank = new TileMapEditor(canvasRef.current!);
      blank.setDarkMode(Boolean(isDarkMode));
      if (currentProjectPath) blank.setCurrentProjectPath(currentProjectPath);
      blank.resetForNewProject();
      blank.setMapSize(0, 0);
      try { setupAutoSave(blank); } catch (err) { console.warn('Failed to setup autosave:', err); }
      setEditor(blank);
      const blankLayers = typeof blank.getLayers === 'function' ? blank.getLayers() : [];
      try { appState.setLayers([...blankLayers]); } catch (e) { void e; }
      const bg = blankLayers.find(l => l.type === 'background');
      if (bg) {
        try { blank.setActiveLayer(bg.id); } catch (e) { void e; }
        try { appState.setActiveLayerId?.(bg.id); } catch (e) { void e; }
      }
    } catch (error) {
      console.error('Failed to create pre-map editor:', error);
    }
  }, [editor, canvasRef, appShowWelcome, appState, pendingMapConfig, mapConfig.mapInitialized, currentProjectPath, isDarkMode, setupAutoSave, setEditor]);

  const { handleUndo, handleRedo, handleZoomIn, handleZoomOut, handleResetZoom } = useUndoRedoZoom({ editor, updateLayersList, syncMapObjects });

  const { tooltip, showTooltipWithDelay, hideTooltip } = useTooltip({ toolbarRef: toolbarState.toolbarContainerRef, canvasRef });

  // Ensure editor always has the current canvas element reference. React may replace the
  // canvas DOM node during re-renders; when that happens the editor must rebind its
  // event listeners to the new canvas via `updateCanvas` otherwise mouse events will
  // not be received and dragging/painting will fail.
  useEffect(() => {
    if (!editor || !canvasRef?.current) return;
    try {
      editor.updateCanvas(canvasRef.current);
    } catch (e) {
      console.warn('Failed to update editor canvas reference', e);
    }
  }, [editor, canvasRef]);

  const [showClearLayerDialog, setShowClearLayerDialog] = useState(false);
  const { handleClearLayerClose, handleClearLayerConfirm } = useClearLayerHandler({
    editor,
    setSelectedBrushTool: toolbarState.setSelectedBrushTool,
    setShowClearLayerDialog
  });

  const projectManager = useProjectManager({
    editor,
    tabs,
    activeTabId,
    currentProjectPath,
    mapName: mapConfig.mapName,
    mapObjects: appState.mapObjects,
    buildConstantStockString,
    toast,
    refreshProjectMaps: undefined,
    setIsOpeningProject: appState.setIsOpeningProject,
    setCurrentProjectPath,
    startingMapIntermap: mapConfig.startingMapIntermap,
    setStartingMapIntermap: mapConfig.setStartingMapIntermap,
    setTabs,
    setActiveTabId,
    setEditor,
    setPendingMapConfig: appState.setPendingMapConfig,
    setMapName: mapConfig.setMapName,
    setNewMapName: mapConfig.setNewMapName,
    setMapWidth: mapConfig.setMapWidth,
    setMapHeight: mapConfig.setMapHeight,
    setMapInitialized: mapConfig.setMapInitialized,
    setNewMapStarting: mapConfig.setNewMapStarting,
    updateStartingMap: mapConfig.updateStartingMap,
    setLayers: appState.setLayers,
    setActiveLayerId: appState.setActiveLayerId,
    setStamps: toolbarState.setStamps,
    setMapObjects: appState.setMapObjects,
    setHoverCoords: toolbarState.setHoverCoords,
    setReservedMapNames: mapConfig.setReservedMapNames,
    setHasSelection: toolbarState.setHasSelection,
    setSelectionCount: toolbarState.setSelectionCount,
    setHasUnsavedChanges,
    setSaveStatus: handleSaveStatus,
    setCreateMapError: mapConfig.setCreateMapError,
    setShowCreateMapDialog: mapConfig.setShowCreateMapDialog,
    setShowWelcome: appState.setShowWelcome,
    setNewMapWidth: mapConfig.setNewMapWidth,
    setNewMapHeight: mapConfig.setNewMapHeight,
    showToolbarTemporarily: toolbarState.showToolbarTemporarily,
    showBottomToolbarTemporarily: toolbarState.showBottomToolbarTemporarily
  } as ProjectManagerParams);

  const {
    handleFileUpload,
    handleSetActiveLayer,
    handleToggleLayerVisibility,
    handleLayerTransparencyChange,
    handleAddLayer,
    handleDeleteLayer,
    handleRenameLayer,
    handleMoveLayer
  } = useLayerHandlers({
    editor,
    layers: appState.layers,
    setLayers: appState.setLayers,
    setActiveLayerId: appState.setActiveLayerId,
    setItemsList: itemsHook.setItemsList,
    normalizeItemsForState,
    currentProjectPath,
    updateLayersList
  });

  const { handleNpcDragStart, handleNpcDragEnd } = useNpcDrag({ editor, setDraggingNpcId: appState.setDraggingNpcId });

  const { handleEventDragStart, handleEventDragEnd } = useEventDrag({ editor, setDraggingEventId: appState.setDraggingEventId });

  const { mapDrafts, setMapDraft } = useSaveHealth();
  const eventLiveMaps = useMemo<ScriptUsageLiveMap[]>(() => {
    const current = String(mapConfig.mapName || '').trim();
    const maps: ScriptUsageLiveMap[] = [
      { name: current || 'current', objects: appState.mapObjects || [] },
    ];
    const currentKey = current.toLowerCase();
    for (const draft of mapDrafts) {
      if (draft.mapName.trim().toLowerCase() === currentKey) continue;
      const objects = Array.isArray(draft.snapshot?.objects) ? draft.snapshot.objects : [];
      maps.push({ name: draft.mapName, objects: objects as ScriptUsageLiveMap['objects'] });
    }
    return maps;
  }, [mapConfig.mapName, appState.mapObjects, mapDrafts]);
  const eventScripts = useEventScripts(currentProjectPath, eventLiveMaps);
  const deletePreset = usePresetDeletion({
    editor: editor as { getMapObjects?: () => MapObject[]; removeMapObject?: (objectId: number) => void } | null,
    projectPath: currentProjectPath,
    currentMapName: String(mapConfig.mapName || '').trim(),
    mapDrafts,
    setMapDraft,
    syncMapObjects: realSyncMapObjects,
  });


  const handleEditEventScript = useCallback((scriptPath: string) => {
    appState.setEditingScriptPath(scriptPath);
    appState.setEditingEventId(null);
    appState.setEventDialogLocation(null);
    appState.setEventDialogOpen(true);
  }, [appState]);

  /** Creates the script only; the user opens it by clicking the new rail row. */
  const handleCreateEventScript = useCallback(async (name: string) => {
    const path = await eventScripts.create(name);
    return Boolean(path);
  }, [eventScripts]);

  const handleDeleteEventPreset = useCallback(async (scriptPath: string) => {
    if (!currentProjectPath) return;
    const rel = normalizeEventScriptPath(scriptPath);
    if (!rel) return;
    const deleted = await deletePreset({ kind: 'event', file: rel, name: rel });
    if (!deleted) return;
    appState.setEventDialogOpen(false);
    appState.setEditingEventId(null);
  }, [currentProjectPath, deletePreset, appState]);

  const handleEditEvent = useCallback((eventId: number) => {
    appState.setEditingEventId(eventId);
    appState.setEditingScriptPath(null);
    appState.setEventDialogLocation(null);
    appState.setEventDialogOpen(true);
  }, [appState]);

  const handleDuplicateEventScript = useCallback(async (scriptPath: string) => {
    const path = await eventScripts.duplicate(scriptPath);
    if (path) toast({ title: 'Event duplicated', description: path });
    else toast({ title: 'Error', description: 'Failed to duplicate the event.', variant: 'destructive' });
  }, [eventScripts]);

  // Wire canvas double-click on events to open the edit dialog
  useEffect(() => {
    if (editor && typeof editor.setEventEditCallback === 'function') {
      editor.setEventEditCallback((eventId: number) => {
        handleEditEvent(eventId);
      });
      return () => {
        editor.setEventEditCallback(null);
      };
    }
    return undefined;
  }, [editor, handleEditEvent]);

  const objectEditing = useObjectEditing({ 
    editor: editor as any,
    onEditEvent: handleEditEvent,
    syncMapObjects: realSyncMapObjects,
    createTabFor, 
    switchToTab, 
    currentProjectPath,
    liveMaps: eventLiveMaps as unknown as import('@/editor/presetUsage').PresetLiveMap[],
  });

  const presetInstances = usePresetInstances({
    projectPath: currentProjectPath,
    currentMapName: String(mapConfig.mapName || '').trim(),
    objects: appState.mapObjects,
  });

  const currentMapKey = String(mapConfig.mapName || '').trim();
  const [hiddenEnemyIdsByMap, setHiddenEnemyIdsByMap] = useState<Record<string, number[]>>({});
  const hiddenEnemyIds = useMemo(
    () => new Set(hiddenEnemyIdsByMap[currentMapKey] ?? []),
    [hiddenEnemyIdsByMap, currentMapKey],
  );
  const pendingFocusRef = useRef<{ mapName: string; x: number; y: number; layerType: string | null } | null>(null);

  // Hiding an instance is an editor view state only; it never changes map data.
  useEffect(() => {
    const ed = editor as unknown as { setHiddenObjectIds?: (ids: number[]) => void } | null;
    ed?.setHiddenObjectIds?.([...hiddenEnemyIds]);
  }, [editor, hiddenEnemyIds]);

  // Hidden instance ids belong to the current project's maps.
  useEffect(() => {
    setHiddenEnemyIdsByMap({});
  }, [currentProjectPath]);

  // Focus the camera once the target map (including a freshly switched tab) is live.
  useEffect(() => {
    const pending = pendingFocusRef.current;
    if (!pending || !editor || typeof editor.focusTile !== 'function') return;
    if (!currentMapKey) return;
    if (mapFileKey(currentMapKey) !== mapFileKey(pending.mapName)) return;
    pendingFocusRef.current = null;
    editor.focusTile(pending.x, pending.y);
    // Switching maps resets the active layer to the editor default; keep the sidebar
    // the user was working in (e.g. Enemies) when focusing an instance on another map.
    if (pending.layerType) {
      try {
        const layers = typeof editor.getLayers === 'function' ? editor.getLayers() : [];
        const layer = layers.find((item) => item.type === pending.layerType);
        if (layer) {
          if (typeof editor.setActiveLayer === 'function') editor.setActiveLayer(layer.id);
          appState.setActiveLayerId?.(layer.id);
        }
      } catch (err) {
        console.warn('Could not restore sidebar layer after focusing an instance:', err);
      }
    }
  }, [editor, currentMapKey, appState.setActiveLayerId]);

  const handleToggleInstanceVisibility = useCallback((instance: PresetInstance) => {
    if (instance.kind !== 'enemy' || instance.mapFile !== LIVE_MAP_FILE || instance.objectId == null) return;
    const mapKey = String(mapConfig.mapName || '').trim();
    if (!mapKey) return;
    const objectId = instance.objectId;
    setHiddenEnemyIdsByMap((prev) => {
      const next = new Set(prev[mapKey] ?? []);
      if (next.has(objectId)) next.delete(objectId);
      else next.add(objectId);
      return { ...prev, [mapKey]: [...next] };
    });
  }, [mapConfig.mapName]);

  const handleFocusInstance = useCallback(async (instance: PresetInstance) => {
    const x = Math.trunc(Number(instance.x) || 0);
    const y = Math.trunc(Number(instance.y) || 0);
    if (instance.mapFile === LIVE_MAP_FILE) {
      if (typeof editor?.focusTile === 'function') editor.focusTile(x, y);
      return;
    }
    const mapName = String(instance.mapFile || '')
      .replace(/\\/g, '/')
      .split('/')
      .pop()!
      .replace(/\.(json|txt)$/i, '');
    if (!mapName) return;
    // A saved copy of the map that is already open is still the same map: focus it
    // directly instead of reopening/reloading the tab.
    if (currentMapKey && mapFileKey(mapName) === mapFileKey(currentMapKey)) {
      if (typeof editor?.focusTile === 'function') editor.focusTile(x, y);
      return;
    }
    if (!currentProjectPath) return;
    const layerType = appState.layers.find((layer) => layer.id === appState.activeLayerId)?.type ?? null;
    pendingFocusRef.current = { mapName, x, y, layerType };
    const opened = await openOrCreateMapTab(mapName, currentProjectPath);
    if (!opened) pendingFocusRef.current = null;
  }, [editor, openOrCreateMapTab, currentProjectPath, currentMapKey, appState.layers, appState.activeLayerId]);

  const handleEditInstance = useCallback(async (instance: PresetInstance) => {
    const openEditor = (objectId: number) => {
      if (instance.kind === 'event') handleEditEvent(objectId);
      else objectEditing.handleEditObject(objectId);
    };
    const findMatchingObject = (objects: MapObject[]) => {
      const matches = objects.filter(
        (obj) => obj.type === instance.kind
          && presetInstanceIdentityOfObject(instance.kind, obj as unknown as Record<string, unknown>) === instance.file,
      );
      return matches.find(
        (obj) => Math.trunc(Number(obj.x) || 0) === instance.x && Math.trunc(Number(obj.y) || 0) === instance.y,
      ) ?? matches[0];
    };

    // Live placement on the current map: edit directly.
    if (instance.mapFile === LIVE_MAP_FILE) {
      if (instance.objectId != null) {
        openEditor(instance.objectId);
        return;
      }
      const objects = typeof editor?.getMapObjects === 'function' ? editor.getMapObjects() : [];
      const match = findMatchingObject(objects);
      if (match) openEditor(match.id);
      return;
    }

    // Cross-map: open the map tab, then edit the matching placement.
    const mapName = String(instance.mapFile || '')
      .replace(/\\/g, '/')
      .split('/')
      .pop()!
      .replace(/\.(json|txt)$/i, '');
    if (!mapName || !currentProjectPath) return;
    await openOrCreateMapTab(mapName, currentProjectPath);

    const objects = typeof editor?.getMapObjects === 'function' ? editor.getMapObjects() : [];
    const match = findMatchingObject(objects);
    if (match) openEditor(match.id);
  }, [objectEditing, handleEditEvent, openOrCreateMapTab, currentProjectPath, editor]);

  const vendorDialogs = useVendorDialogs({
    editingObject: objectEditing.editingObject,
    setEditingObject: objectEditing.setEditingObject,
    vendorStockSelection: vendorState.vendorStockSelection,
    setVendorStockSelection: vendorState.setVendorStockSelection,
    vendorUnlockEntries: vendorState.vendorUnlockEntries,
    setVendorUnlockEntries: vendorState.setVendorUnlockEntries,
    vendorRandomSelection: vendorState.vendorRandomSelection,
    setVendorRandomSelection: vendorState.setVendorRandomSelection,
    vendorRandomCount: vendorState.vendorRandomCount,
    setVendorRandomCount: vendorState.setVendorRandomCount,
    setShowVendorStockDialog: vendorState.setShowVendorStockDialog,
    setShowVendorUnlockDialog: vendorState.setShowVendorUnlockDialog,
    setShowVendorRandomDialog: vendorState.setShowVendorRandomDialog
  });

  const mapInstanceActions = useMapInstanceActions({
    editor,
    currentProjectPath,
    currentMapName: mapConfig.mapName,
    openMapNames: tabs.map((tab) => tab.name),
    onEdit: objectEditing.handleEditObject,
  });

  // Wire canvas click on objects to open the edit dialog
  useEffect(() => {
    if (editor && typeof editor.setObjectEditCallback === 'function') {
      editor.setObjectEditCallback((objectId: number) => {
        if (objectEditing && objectEditing.handleEditObject) {
          objectEditing.handleEditObject(objectId);
        }
      });
      return () => {
        editor.setObjectEditCallback(null);
      };
    }
    return undefined;
  }, [editor, objectEditing]);

  useEffect(() => {
  }, [appState.mapObjects]);

  useEffect(() => {
  }, [appState.activeLayerId]);

  const activeLayer = useMemo(() => appState.layers.find((layer) => layer.id === appState.activeLayerId) ?? null, [appState.activeLayerId, appState.layers]);

  // Confirmation state for tileset tab deletion
  type ConfirmPayload = { layerType: string; tabId: number };
  type ConfirmActionType = null | { type: 'removeBrush' | 'removeTileset' | 'removeTab'; payload?: number | ConfirmPayload };
  const [confirmAction, setConfirmAction] = useState<ConfirmActionType>(null);
  const [tabToDelete, setTabToDelete] = useState<ConfirmPayload | null>(null);
  const confirmPayloadRef = useRef<ConfirmPayload | null>(null);

  // Hook to handle tileset tab deletion with confirmation
  const { handleDeleteActiveTab: handleDeleteTilesetTab } = useDeleteActiveTab({
    editor,
    activeLayer,
    toast,
    confirmPayloadRef,
    setTabToDelete,
    setConfirmAction
  });

  // Handlers for the confirmation dialog
  const { onCancel, onConfirm } = buildConfirmActionHandlers({
    confirmAction,
    tabToDelete,
    confirmPayloadRef,
    editor,
    setTabTick: appState.setTabTick,
    setTabToDelete,
    setConfirmAction
  });

  const isNpcLayer = activeLayer?.type === 'npc';
  const isEnemyLayer = activeLayer?.type === 'enemy';
  const isStatusesLayer = activeLayer?.type === 'status';
  const isRulesLayer = activeLayer?.type === 'rules';
  const isItemsLayer = activeLayer?.type === 'items';
  const isGameSettingsLayer = activeLayer?.type === 'gameSettings';

  const showEnemyActorArea = isEnemyLayer;
  const showNpcActorArea = isNpcLayer;

  const handleToggleBrushTool = useCallback((tool: 'move' | 'merge' | 'separate' | 'remove') => {
    toolbarState.setBrushTool((current) => (current === tool ? 'none' : tool));
    toolbarState.showBrushToolbarTemporarily();
  }, [toolbarState]);

  const uiHelpers = useMemo(() => ({
    tooltip,
    toolbarRef: toolbarState.toolbarContainerRef,
    canvasRef
  }), [tooltip, canvasRef, toolbarState.toolbarContainerRef]);

  const projectManagerRecord = projectManager as ProjectManagerType;

  useEffect(() => {
    const switchToTabHelpersRef = editorRefs.switchToTabHelpersRef;
    if (!switchToTabHelpersRef) return;

    switchToTabHelpersRef.current = {
      handleOpenMap: async (...args: unknown[]) => {
        const manager = projectManager as ProjectManagerType;
        if (manager && typeof manager.handleOpenMap === 'function') {
          const [projectDir, createTab, mapName] = args as [string, boolean | undefined, string | undefined];
          await manager.handleOpenMap(projectDir, createTab, mapName);
        }
      },
      loadProjectData: async (...args: unknown[]) => {
        try {
          return await (loadProjectData as (...inner: unknown[]) => Promise<boolean>)(...(args as unknown[]));
        } catch (e) {
          console.warn('switchToTab loadProjectData helper failed', e);
          return false;
        }
      },
      setupAutoSave: (editorInstance: unknown) => {
          try {
            setupAutoSave(editorInstance as TileMapEditor);
          } catch (e) {
            console.warn('setupAutoSave helper error:', e);
          }
        },
      syncMapObjects: () => void syncMapObjects(),
      updateLayersList: () => void updateLayersList()
      ,
      setTabTick: (_fn?: (() => void)) => {
        try { appState.setTabTick((t: number) => (t || 0) + 1); } catch (e) { void e; }
      }
    };
  }, [editorRefs, projectManager, setupAutoSave, syncMapObjects, updateLayersList, appState, loadProjectData]);

  const handleCreateNewMap = (config: { name?: string; width?: number; height?: number; isStartingMap?: boolean } , projectPath?: string | null) => {
    try {
      if (projectPath) {
        // The project folder and its initial map file were already created on disk by
        // Electron (via createMapProject). Open it directly so that the editor name,
        // tabs, and all state are derived from what's on disk.
        // This avoids the stale-React-state bug where `newMapName` hadn't updated
        // yet when `handleConfirmCreateMap` was called, which previously caused the
        // editor to initialise with the default name "Untitled Map" — eventually
        // writing an unwanted "Untitled_Map.json" into the project folder.
        const manager = projectManager as ProjectManagerType;
        if (manager && typeof manager.handleOpenMap === 'function') {
          void manager.handleOpenMap(projectPath);
        }
        if (typeof appState.setShowWelcome === 'function') appState.setShowWelcome(false);
        return;
      }

      // Fallback path (no projectPath — e.g. pure-web mode or legacy callers):
      // set the dialog state and confirm synchronously. We still call setNewMapName
      // here for consistency, but this path is not used in the normal Electron flow.
      setCurrentProjectPath(null);
      if (typeof mapConfig.setNewMapWidth === 'function') mapConfig.setNewMapWidth(config.width ?? 20);
      if (typeof mapConfig.setNewMapHeight === 'function') mapConfig.setNewMapHeight(config.height ?? 15);
      if (typeof mapConfig.setNewMapName === 'function') mapConfig.setNewMapName(config.name ?? 'Map Name');
      if (typeof mapConfig.setNewMapStarting === 'function') mapConfig.setNewMapStarting(Boolean(config.isStartingMap));
      if (typeof mapConfig.setShowCreateMapDialog === 'function') mapConfig.setShowCreateMapDialog(false);
      if (typeof mapConfig.handleConfirmCreateMap === 'function') {
        // call confirm to create map state
        void mapConfig.handleConfirmCreateMap();
      }
      if (typeof appState.setShowWelcome === 'function') appState.setShowWelcome(false);
    } catch {
      // ignore
    }
  };

  type AssembledSidebar = import('./useAssembledSidebar').AssembledSidebar;

  const [showSettings, setShowSettings] = useState(false);
  const [showMapSettingsOnly, setShowMapSettingsOnly] = useState(false);

  const {
    handleDuplicateObject,
    handleReorderActors,
    handleReorderEvents,
    handleDuplicateItem,
    handleDeleteItem,
  } = useAppMainObjectCommands({
    editor: editor ?? null,
    realSyncMapObjects,
    showNpcActorArea,
    showEnemyActorArea,
    currentProjectPath,
    itemsHook,
  });

  const handleDeletePresetForObject = useCallback(async (objectId: number) => {
    if (!currentProjectPath || !editor) return;
    const object = editor.getMapObjects().find((item) => item.id === objectId);
    if (!object || (object.type !== 'npc' && object.type !== 'enemy')) return;
    const file = presetPathForObject(currentProjectPath, object);
    const absolutePath = object.type === 'npc'
      ? npcFilePath(currentProjectPath, object)
      : enemyFilePath(currentProjectPath, object);
    await deletePreset({
      kind: object.type,
      file,
      name: object.name || file,
      absolutePath,
    });
  }, [currentProjectPath, editor, deletePreset]);

  const sidebarDeps = useAppMainSidebarDeps({
    projectManagerRecord,
    appState,
    showNpcActorArea,
    showEnemyActorArea,
    objectEditing,
    presetInstances: presetInstances.instances,
    onEditInstance: handleEditInstance,
    hiddenInstanceIds: hiddenEnemyIds,
    onToggleInstanceVisibility: handleToggleInstanceVisibility,
    onFocusInstance: handleFocusInstance,
    handleDuplicateObject,
    handleDeleteObject: handleDeletePresetForObject,
    handleReorderActors,
    handleNpcDragStart,
    handleNpcDragEnd,
    activeLayer,
    handleEditEvent: handleEditEventScript,
    handleDuplicateEvent: handleDuplicateEventScript,
    handleDeleteEvent: handleDeleteEventPreset,
    handleReorderEvents,
    handleEventDragStart,
    handleEventDragEnd,
    handleCreateEvent: handleCreateEventScript,
    eventScriptEntries: eventScripts.entries,
    isRulesLayer,
    rulesList,
    handleOpenQuestDialog,
    handleOpenQuestEditDialog,
    isStatusesLayer,
    handleOpenStatusDialog,
    isItemsLayer,
    itemsList,
    expandedItemCategories,
    setExpandedItemCategories,
    handleOpenItemEdit,
    handleDuplicateItem,
    handleDeleteItem,
    handleOpenItemDialog,
    isGameSettingsLayer,
    handleSetActiveLayer,
    handleToggleLayerVisibility,
    handleLayerTransparencyChange,
    handleAddLayer,
    handleDeleteLayer,
    handleRenameLayer,
    handleMoveLayer,
    showTooltipWithDelay,
    hideTooltip,
    uiHelpers,
    editor,
    handleFileUpload,
    handleToggleBrushTool,
    handleDeleteTilesetTab,
    toolbarState,
    currentProjectPath,
    setImportReviewOriginPreset,
    setImportReviewData,
    setShowImportReview,
    helpState,
    mapConfig,
    isNpcLayer,
    isEnemyLayer,
    setShowSettings,
  });

  const handleCloseSettings = useCallback(() => setShowSettings(false), []);
  const handleCloseMapSettings = useCallback(() => setShowMapSettingsOnly(false), []);
  const handleMapResize = useCallback(() => {
    mapConfig.handleMapResize();
    if (activeTabId) {
      const tabName = slugFileName(mapConfig.mapName) || mapConfig.mapName;
      setTabs((prev: EditorTab[]) =>
        prev.map((t) => t.id === activeTabId ? { ...t, name: tabName } : t)
      );
    }
  }, [mapConfig, activeTabId, setTabs]);
  const handleDeleteMap = useCallback(async (): Promise<boolean> => {
    if (!currentProjectPath || !mapConfig.mapName) return false;
    try {
      const deletedName = mapConfig.mapName;
      const result = await window.electronAPI?.deleteMap?.(currentProjectPath, deletedName);
      if (result?.success) {
        // Clear spawn.txt reference if this was the starting map
        if (mapConfig.isStartingMap) {
          mapConfig.updateStartingMap(false);
        }
        let listed: string[] = [];
        try { listed = (await window.electronAPI?.listMaps?.(currentProjectPath)) ?? []; } catch { listed = ['?']; }
        if (isProjectEmptyAfterDelete(listed, deletedName)) {
          // Last map gone: same empty state as a fresh project; keep project path, layers and tileset slots.
          try { editor?.clearMapKeepSlots?.(); } catch (e) { console.warn('clearMapKeepSlots failed', e); }
          try { void window.electronAPI?.clearCrashBackup?.(currentProjectPath); } catch { /* ignore */ }
          if (editor) markPreMapSlots(editor);
          if (activeTabId) {
            setTabs((prev: EditorTab[]) => prev.filter(t => t.id !== activeTabId));
            setActiveTabId(null);
          }
          mapConfig.setMapInitialized(false);
          mapConfig.setMapName('');
          mapConfig.setMapWidth(0);
          mapConfig.setMapHeight(0);
          mapConfig.setShowCreateMapDialog(false);
          appState.setMapObjects?.([]);
          try { appState.setLayers(editor ? [...editor.getLayers()] : []); } catch { /* ignore */ }
          try { appState.setTabTick((t: number) => (t || 0) + 1); } catch { /* ignore */ }
          return true;
        }
        if (activeTabId) closeEditorTab(activeTabId);
        return true;
      }
      return false;
    } catch (e) {
      console.warn('handleDeleteMap failed', e);
      return false;
    }
  }, [currentProjectPath, mapConfig, activeTabId, closeEditorTab, editor, setTabs, setActiveTabId, appState]);

  useEffect(() => {
    if (!editor) return;
    if (editor.getDebugMode() !== debugMode) editor.toggleDebugMode();
  }, [editor, debugMode]);

  function buildAppMainCtxFromSidebar(assembledSidebar: AssembledSidebar) {
    const sb = assembledSidebar;

    const defaultEditor = editor ?? null;

    const defaultActors = {
      isNpcLayer: false,
      isEnemyLayer: false,
      actorEntries: [],
      draggingNpcId: null,
      handleEditObject: () => {},
      handleDuplicateObject: () => {},
      handleDeleteObject: () => {},
      setNpcHoverTooltip: () => {},
      handleNpcDragStart: () => {},
      handleNpcDragEnd: () => {},
      handleReorderActors: () => {},
      handleOpenActorDialog: () => {}
    };

    const defaultRules = { isRulesLayer: false, rulesList: [], handleAddRule: () => {} };

    const defaultStatuses = {
      isStatusesLayer: false,
      handleOpenStatusDialog: () => {}
    };

    const defaultItems = {
      isItemsLayer: false,
      itemsList: [],
      expandedItemCategories: new Set(),
      setExpandedItemCategories: () => {},
      handleOpenItemEdit: () => {},
      handleDuplicateItem: () => {},
      handleDeleteItem: () => {},
      handleOpenItemDialog: () => {}
    };

    const defaultEvents = {
      isEventLayer: false,
      eventEntries: [],
      draggingEventId: null,
      handleEditEvent: () => {},
      handleDuplicateEvent: () => {},
      handleDeleteEvent: () => {},
      setEventHoverTooltip: () => {},
      handleEventDragStart: () => {},
      handleEventDragEnd: () => {},
      handleReorderEvents: () => {},
      handleCreateEvent: async () => false,
    };

    const defaultLayers = {
      layers: [],
      activeLayerId: null,
      hoveredLayerId: null,
      layersPanelExpanded: false,
      setLayersPanelExpanded: () => {},
      setHoveredLayerId: () => {},
      handleSetActiveLayer: () => {},
      handleToggleLayerVisibility: () => {},
      handleLayerTransparencyChange: () => {},
      showTooltipWithDelay: () => {},
      hideTooltip: () => {},
      uiHelpers: undefined,
    };

    const defaultTileset = {
      editor: defaultEditor,
      activeLayer: null,
      tabTick: 0,
      setTabTick: () => {},
      brushTool: 'none',
      isCollisionLayer: false,
      handleFileUpload: () => {},
      handleToggleBrushTool: () => {},
      handleDeleteActiveTab: () => {},
      onAddLayer: () => false,
      onDeleteLayer: () => false,
      onRenameLayer: () => false,
      onMoveLayer: () => false,
      toast: undefined,
      handleOpenActorDialog: () => {},
      stampsState: undefined,
      onShowImportReview: (data: unknown) => {
        const parsedData = data as ImportReviewData;
        setImportReviewOriginPreset('bottom-center');
        setImportReviewData(parsedData);
        setShowImportReview(true);
      }
    };

    const pmForDefaults = projectManager as ProjectManagerView;
    
    const defaultControls = {
      currentProjectPath: currentProjectPath,
      onSaveAndQuit: async () => { if (pmForDefaults?.handleManualSave) await pmForDefaults.handleManualSave(); clearProjectForReload(); appState.setShowWelcome(true); },
      onQuit: () => { clearProjectForReload(); appState.setShowWelcome(true); },
      onShowProjectFolder: () => {
        if (currentProjectPath) {
          try { (window as unknown as { electronAPI?: { showItemInFolder?: (p: string) => Promise<boolean> } }).electronAPI?.showItemInFolder?.(currentProjectPath); } catch (e) { console.warn(e); }
        }
      },
      onShowHelp: () => { if (typeof helpState.setShowHelp === 'function') helpState.setShowHelp(true); },
      onSaveAsCopy: async () => {},
      onRestart: () => { try { (window as unknown as { electronAPI?: { restartApp?: () => void } }).electronAPI?.restartApp?.(); } catch (e) { console.warn(e); } },
      onExport: () => {},
      onCheckUpdates: () => {},
      handleManualSave: async () => { if (pmForDefaults?.handleManualSave) await pmForDefaults.handleManualSave(); },
      isManuallySaving: false,
      isPreparingNewMap: false,
      hasUnsavedChanges,
      setShowSettings: setShowSettings,
      uiHelpers: undefined,
      toast: undefined
    } as unknown as Record<string, unknown>;

    return {
      showWelcome: appState.showWelcome,
      handleCreateNewMap: handleCreateNewMap,
      handleOpenMap: (projectPath?: string) => { try { const manager = projectManager as ProjectManagerType; if (manager && typeof manager.handleOpenMap === 'function' && typeof projectPath === 'string') void manager.handleOpenMap(projectPath); } catch (e) { console.warn(e); } },
      openMapForRecovery: async (name: string) => {
        const mapName = String(name || '').trim();
        if (!currentProjectPath || !mapName) return false;
        try {
          const match = (tabs as { id: string; name: string }[]).find((tab) => tab.name.toLowerCase() === mapName.toLowerCase());
          if (match) {
            if (match.id !== activeTabId) await switchToTab(match.id);
            return true;
          }
          const manager = projectManager as ProjectManagerType;
          if (manager && typeof manager.handleOpenMap === 'function') {
            await manager.handleOpenMap(currentProjectPath, true, mapName);
            return true;
          }
        } catch (err) {
          console.warn('openMapForRecovery failed', err);
        }
        return false;
      },
      openOrCreateMapTab: async (name: string, projectPath?: string) => {
        const fn = (editorTabs as unknown as { openOrCreateMapTab?: (n: string, p: string) => Promise<boolean> }).openOrCreateMapTab;
        const root = projectPath || currentProjectPath;
        if (!fn || !root) return false;
        return fn(name, root);
      },
      isDarkMode,
      titleBarProps: {
        saveStatus,
        lastSaveTime,
        backedUpAt,
        onMinimize: () => {
          try { window?.electronAPI?.minimize?.(); } catch (e) { console.warn('Minimize failed', e); }
        },
        onMaximize: () => {
          try { window?.electronAPI?.maximize?.(); } catch (e) { console.warn('Maximize failed', e); }
        },
        onClose: () => {
          try { window?.electronAPI?.close?.(); } catch (e) { console.warn('Close failed', e); }
        },
        flareIconUrl: `${import.meta.env.BASE_URL}brand/flare-studio-icon-small.svg`
      },
      actors: sb['actors'] ?? defaultActors,
      mapObjects: appState.mapObjects,
      rules: sb['rules'] ?? defaultRules,
      statuses: sb['statuses'] ?? defaultStatuses,
      items: sb['items'] ?? defaultItems,
      gameSettings: sb['gameSettings'] ?? { isGameSettingsLayer: false },
      itemsList,
      handleOpenItemEdit,
      handleOpenQuestEditDialog,
      openProjectMap: async (filename: string) => {
        const manager = projectManager as ProjectManagerView;
        if (manager?.handleOpenMapFromMapsFolder) await manager.handleOpenMapFromMapsFolder(filename);
      },
      events: sb['events'] ?? defaultEvents,
      tileset: {
        ...defaultTileset,
        ...(sb['tileset'] ?? {})
      },
      layersObj: sb['layersObj'] ?? {
        ...defaultLayers,
        layers: appState.layers,
        activeLayerId: appState.activeLayerId,
        hoveredLayerId: appState.hoveredLayerId,
        setLayersPanelExpanded: defaultLayers.setLayersPanelExpanded,
        setHoveredLayerId: defaultLayers.setHoveredLayerId,
        handleSetActiveLayer: defaultLayers.handleSetActiveLayer,
        handleToggleLayerVisibility: defaultLayers.handleToggleLayerVisibility,
        handleLayerTransparencyChange: defaultLayers.handleLayerTransparencyChange,
        showTooltipWithDelay: defaultLayers.showTooltipWithDelay,
        hideTooltip: defaultLayers.hideTooltip,
        uiHelpers: defaultLayers.uiHelpers,
      },
      exportStatus: (sb['maps'] as Record<string, unknown> | undefined)?.['exportStatus'] ?? { isExporting: false, exportProgress: 0 },
      controls: (() => {
        const provided = ((sb['maps'] as Record<string, unknown> | undefined)?.['controls'] as Record<string, unknown> | undefined) ?? undefined;
        if (!provided) return defaultControls;
        const merged: Record<string, unknown> = { ...(defaultControls as Record<string, unknown>) };
        Object.keys(provided).forEach((k) => {
          const val = (provided as Record<string, unknown>)[k];
          if (val !== undefined) merged[k] = val;
        });
        return merged;
      })(),
      showSettings,
      handleCloseSettings,
      setIsDarkMode,
      showStatusDialog,
      handleCloseStatusDialog,
      editor: defaultEditor,
      syncMapObjectsWrapper: syncMapObjects,
      showActiveGid,
      setShowActiveGid,
      debugMode,
      setDebugMode,
      showCreateMapDialog: mapConfig.showCreateMapDialog,
      setShowCreateMapDialog: mapConfig.setShowCreateMapDialog,
      newMapName: mapConfig.newMapName,
      setNewMapName: mapConfig.setNewMapName,
      newMapWidth: mapConfig.newMapWidth,
      setNewMapWidth: mapConfig.setNewMapWidth,
      newMapHeight: mapConfig.newMapHeight,
      setNewMapHeight: mapConfig.setNewMapHeight,
      newMapStarting: mapConfig.newMapStarting,
      setNewMapStarting: mapConfig.setNewMapStarting,
      createMapError: mapConfig.createMapError,
      setCreateMapError: mapConfig.setCreateMapError,
      isPreparingNewMap: mapConfig.isPreparingNewMap,
      handleConfirmCreateMap: mapConfig.handleConfirmCreateMap,
      showMapSettingsOnly,
      handleCloseMapSettings,
      handleDeleteMap,
      mapName: mapConfig.mapName,
      setMapName: mapConfig.setMapName,
      mapWidth: mapConfig.mapWidth,
      setMapWidth: mapConfig.setMapWidth,
      mapHeight: mapConfig.mapHeight,
      setMapHeight: mapConfig.setMapHeight,
      isStartingMap: mapConfig.isStartingMap,
      updateStartingMap: mapConfig.updateStartingMap,
      handleMapResize: handleMapResize,
      showClearLayerDialog,
      handleClearLayerClose,
      handleClearLayerConfirm,
      eventDialogOpen: appState.eventDialogOpen,
      setEventDialogOpen: appState.setEventDialogOpen,
      eventDialogLocation: appState.eventDialogLocation,
      setEventDialogLocation: appState.setEventDialogLocation,
      editingEventId: appState.editingEventId,
      setEditingEventId: appState.setEditingEventId,
      editingScriptPath: appState.editingScriptPath,
      setEditingScriptPath: appState.setEditingScriptPath,
      eventScriptPaths: eventScripts.scripts,
      onEventScriptSaved: eventScripts.refresh,
      onEditEventScript: handleEditEventScript,
      confirmDialogProps: buildConfirmDialogProps({ confirmAction, setConfirmAction, onCancel, onConfirm }),
      showHelp: helpState.showHelp,
      handleHelpClose: () => { if (typeof helpState.setShowHelp === 'function') helpState.setShowHelp(false); },
      topBarProps: {
        toolbarExpanded: toolbarState.toolbarExpanded,
        containerRef: toolbarState.toolbarContainerRef,
        onMouseEnter: toolbarState.handleToolbarMouseEnter,
        onMouseLeave: toolbarState.handleToolbarMouseLeave,
        onFocus: toolbarState.handleToolbarFocus,
        onBlur: toolbarState.handleToolbarBlur,
        handleUndo,
        handleRedo,
        handleZoomIn,
        handleZoomOut,
        handleResetZoom,
        tipsMinimized: appState.tipsMinimized,
        setTipsMinimized: appState.setTipsMinimized,
        setShowHelp: helpState.setShowHelp,
        isEnemyTabActive: Boolean((tabs as Array<{ id: string; tabType?: string }>).find((tab) => tab.id === activeTabId)?.tabType === 'enemy'),
      },
      canvasCtx: {
        editor: editor,
        canvasRef,
        draggingNpcId: appState.draggingNpcId,
        setDraggingNpcId: appState.setDraggingNpcId,
        draggingEventId: appState.draggingEventId,
        setDraggingEventId: appState.setDraggingEventId,
        tipsMinimized: appState.tipsMinimized,
        setTipsMinimized: appState.setTipsMinimized,
        setShowHelp: helpState.setShowHelp,
        isEnemyTabActive: Boolean((tabs as Array<{ id: string; tabType?: string }>).find((tab) => tab.id === activeTabId)?.tabType === 'enemy'),
        mapTabs: {
          tabs: tabs ?? [],
          activeTabId: activeTabId ?? null,
          onSwitchTab: (id: string) => { void switchToTab(id); },
          switchingTabId: switchingTabId ?? null,
          onPrefetchTab: (id: string) => { prefetchTab?.(id); },
          onOpenMapSettings: () => setShowMapSettingsOnly(true),
          onCloseTab: (id: string) => { void handleCloseEditorTab(id); },
          onCreateNewMap: () => { if (typeof mapConfig.setShowCreateMapDialog === 'function') mapConfig.setShowCreateMapDialog(true); },
        },
        mapWidth: mapConfig.mapWidth,
        mapHeight: mapConfig.mapHeight,
        handlePlaceActorOnMap: handlePlaceActorOnMap ?? (() => {}),
        handlePlaceEventOnMap: handlePlaceEventOnMap ?? (() => {}),
        mapInitialized: mapConfig.mapInitialized,
        handleOpenCreateMapDialog: mapConfig.handleOpenCreateMapDialog,
        isPreparingNewMap: mapConfig.isPreparingNewMap,
        hoverCoords: toolbarState.hoverCoords,
        showActiveGid: showActiveGid,
        debugMode,
        activeGidValue: toolbarState.activeGidValue,
        hoverGidValue: toolbarState.hoverGidValue,
        npcDeletePopup: appState.npcDeletePopup,
        setNpcDeletePopup: appState.setNpcDeletePopup,
        handleUnplaceActorFromMap: handleUnplaceActorFromMap ?? (() => {}),
        handleDeleteMapNpcInstance: handleDeleteMapNpcInstance ?? (() => {}),
        handleDuplicateMapNpcInstance: handleDuplicateMapNpcInstance ?? (() => {}),
        projectMaps: (projectManager as { projectMaps?: string[] }).projectMaps ?? [],
        currentMapName: mapConfig.mapName,
        handleEditMapInstance: mapInstanceActions.edit,
        handleDeleteMapInstance: mapInstanceActions.deleteInstance,
        handleCloneMapInstance: mapInstanceActions.cloneHere,
        handleCloneMapInstanceToMap: (objectId: number, mapFile: string) => { void mapInstanceActions.cloneToMap(objectId, mapFile); },
        npcHoverTooltip: appState.npcHoverTooltip,
        uiHelpers: { tooltip, toolbarRef: toolbarState.toolbarContainerRef, canvasRef },
        hasSelection: toolbarState.hasSelection,
        selectionCount: toolbarState.selectionCount,
        handleFillSelection: handleFillSelection ?? (() => {}),
        handleDeleteSelection: handleDeleteSelection ?? (() => {}),
        handleClearSelection: handleClearSelection ?? (() => {}),
        // bottom toolbar wiring
        bottomToolbarExpanded: toolbarState.bottomToolbarExpanded,
        setBottomToolbarNode: toolbarState.setBottomToolbarNode,
        handleBottomToolbarMouseEnter: toolbarState.handleBottomToolbarMouseEnter,
        handleBottomToolbarMouseLeave: toolbarState.handleBottomToolbarMouseLeave,
        handleBottomToolbarFocus: toolbarState.handleBottomToolbarFocus,
        handleBottomToolbarBlur: toolbarState.handleBottomToolbarBlur,
        selectedTool: toolbarState.effectiveSelectedTool,
        handleSelectTool: toolbarState.setSelectedTool,
        showBrushOptions: toolbarState.showBrushOptions,
        handleShowBrushOptions: toolbarState.handleShowBrushOptions,
        handleHideBrushOptions: toolbarState.handleHideBrushOptions,
        selectedBrushTool: toolbarState.selectedBrushTool,
        setSelectedBrushTool: toolbarState.setSelectedBrushTool,
        showTooltipWithDelayFn: showTooltipWithDelay,
        hideTooltipFn: hideTooltip,
        setShowClearLayerDialog: setShowClearLayerDialog,
        showSelectionOptions: toolbarState.showSelectionOptions,
        handleShowSelectionOptions: toolbarState.handleShowSelectionOptions,
        handleHideSelectionOptions: toolbarState.handleHideSelectionOptions,
        selectedSelectionTool: toolbarState.effectiveSelectedSelectionTool,
        setSelectedSelectionTool: toolbarState.setSelectedSelectionTool,
        showShapeOptions: toolbarState.showShapeOptions,
        handleShowShapeOptions: toolbarState.handleShowShapeOptions,
        handleHideShapeOptions: toolbarState.handleHideShapeOptions,
        selectedShapeTool: toolbarState.selectedShapeTool,
        setSelectedShapeTool: toolbarState.setSelectedShapeTool,
        stampMode: toolbarState.stampMode,
        setStampMode: toolbarState.setStampMode,
        newStampName: toolbarState.newStampName,
        setNewStampName: toolbarState.setNewStampName,
        handleCreateStamp: () => { if (typeof toolbarState.setShowStampDialog === 'function') toolbarState.setShowStampDialog(true); },
        stamps: toolbarState.stamps ?? [],
        selectedStamp: toolbarState.selectedStamp,
        handleStampSelect: (id: string | null) => { if (typeof toolbarState.setSelectedStamp === 'function') toolbarState.setSelectedStamp(id); },
        handleDeleteStamp: () => {}
      },
      bottomToolbarProps: {
        bottomToolbarExpanded: toolbarState.bottomToolbarExpanded,
        setBottomToolbarNode: toolbarState.setBottomToolbarNode,
        handleBottomToolbarMouseEnter: toolbarState.handleBottomToolbarMouseEnter,
        handleBottomToolbarMouseLeave: toolbarState.handleBottomToolbarMouseLeave,
        handleBottomToolbarFocus: toolbarState.handleBottomToolbarFocus,
        handleBottomToolbarBlur: toolbarState.handleBottomToolbarBlur,
        selectedTool: toolbarState.effectiveSelectedTool,
        handleSelectTool: toolbarState.setSelectedTool,
        showBrushOptions: toolbarState.showBrushOptions,
        handleShowBrushOptions: toolbarState.handleShowBrushOptions,
        handleHideBrushOptions: toolbarState.handleHideBrushOptions,
        selectedBrushTool: toolbarState.selectedBrushTool,
        setSelectedBrushTool: toolbarState.setSelectedBrushTool,
        showTooltipWithDelay: showTooltipWithDelay,
        hideTooltip: hideTooltip,
        setShowClearLayerDialog: setShowClearLayerDialog,
        showSelectionOptions: toolbarState.showSelectionOptions,
        handleShowSelectionOptions: toolbarState.handleShowSelectionOptions,
        handleHideSelectionOptions: toolbarState.handleHideSelectionOptions,
        selectedSelectionTool: toolbarState.effectiveSelectedSelectionTool,
        setSelectedSelectionTool: toolbarState.setSelectedSelectionTool,
        showShapeOptions: toolbarState.showShapeOptions,
        handleShowShapeOptions: toolbarState.handleShowShapeOptions,
        handleHideShapeOptions: toolbarState.handleHideShapeOptions,
        selectedShapeTool: toolbarState.selectedShapeTool,
        setSelectedShapeTool: toolbarState.setSelectedShapeTool,
        stampMode: toolbarState.stampMode,
        setStampMode: toolbarState.setStampMode,
        newStampName: toolbarState.newStampName,
        setNewStampName: toolbarState.setNewStampName,
        handleCreateStamp: () => { if (typeof toolbarState.setShowStampDialog === 'function') toolbarState.setShowStampDialog(true); },
        stamps: toolbarState.stamps ?? [],
        selectedStamp: toolbarState.selectedStamp,
        handleStampSelect: (id: string | null) => { if (typeof toolbarState.setSelectedStamp === 'function') toolbarState.setSelectedStamp(id); },
        handleDeleteStamp: () => {},
        stampsState: { stamps: toolbarState.stamps, selectedStamp: toolbarState.selectedStamp, stampMode: toolbarState.stampMode, newStampName: toolbarState.newStampName }
      },
      dialogsCtx: (() => {
        const dialogCtx = {
          ...(dialogsCtx as Record<string, unknown>),
          editor,
          // Actor dialog state and handlers
          actorDialogState: objectEditing.actorDialogState,
          setActorDialogState: objectEditing.setActorDialogState,
          actorDialogError: objectEditing.actorDialogError,
          setActorDialogError: objectEditing.setActorDialogError,
          handleOpenActorDialog: objectEditing.handleOpenActorDialog,
          handleCloseActorDialog: objectEditing.handleCloseActorDialog,
          handleActorFieldChange: objectEditing.handleActorFieldChange,
          handleActorRoleToggle: objectEditing.handleActorRoleToggle,
          handleActorSubmit: objectEditing.handleActorSubmit,
          // Item dialog state and handlers
          itemDialogState: itemsHook.itemDialogState,
          setItemDialogState: itemsHook.setItemDialogState,
          itemDialogError: itemsHook.itemDialogError,
          setItemDialogError: itemsHook.setItemDialogError,
          pendingDuplicateItem: itemsHook.pendingDuplicateItem,
          setPendingDuplicateItem: itemsHook.setPendingDuplicateItem,
          handleCloseItemDialog: itemsHook.handleCloseItemDialog,
          handleItemFieldChange: itemsHook.handleItemFieldChange,
          handleItemSubmit: itemsHook.handleItemSubmit,
          handleConfirmDuplicateItem: itemsHook.handleConfirmDuplicateItem,
          clearPendingDuplicate: () => itemsHook.setPendingDuplicateItem(null),
          showItemEditDialog: itemsHook.showItemEditDialog,
          editingItem: itemsHook.editingItem,
          updateEditingItemField: itemsHook.updateEditingItemField,
          handleCloseItemEdit: itemsHook.handleCloseItemEdit,
          handleSaveItemEdit: itemsHook.handleSaveItemEdit,
          onDeleteItem: handleDeleteItem,
          showLootGroupEditDialog: itemsHook.showLootGroupEditDialog,
          lootGroupEditingItem: itemsHook.lootGroupEditingItem,
          lootGroupEditingData: itemsHook.lootGroupEditingData,
          updateLootGroupField: itemsHook.updateLootGroupField,
          handleCloseLootGroupEdit: itemsHook.handleCloseLootGroupEdit,
          handleSaveLootGroupEdit: itemsHook.handleSaveLootGroupEdit,
          // Object management dialog state and handlers
          showObjectDialog: objectEditing.showObjectDialog,
          objectDialogMode: objectEditing.objectDialogMode,
          instanceMapName: String(mapConfig.mapName || '').trim(),
          showEnemyEditor: objectEditing.showEnemyEditor,
          setShowEnemyEditor: objectEditing.setShowEnemyEditor,
          editingObject: objectEditing.editingObject,
          objectValidationErrors: objectEditing.objectValidationErrors,
          setEditingObject: objectEditing.setEditingObject,
          handleObjectDialogClose: objectEditing.handleObjectDialogClose,
          handleObjectDialogSave: objectEditing.handleObjectDialogSave,
          handleEditObjectPreset: objectEditing.handleEditObjectPreset,
          handleEditEnemyTemplate: objectEditing.handleEditEnemyTemplate,
          handleMakeUnique: objectEditing.handleMakeUnique,
          handleDeletePreset: objectEditing.handleDeletePreset,
          presetDeleteReason: objectEditing.presetDeleteReason,
          updateEditingObjectProperty: objectEditing.updateEditingObjectProperty,
          updateEditingObjectBoolean: objectEditing.updateEditingObjectBoolean,
          getEditingObjectProperty: objectEditing.getEditingObjectProperty,
          handleUpdateObject: objectEditing.handleUpdateObject,
          // Role sub-windows (Edit dialogue / Vendor settings / Quest settings)
          showVendorSettingsDialog: objectEditing.showVendorSettingsDialog,
          handleOpenVendorSettingsDialog: objectEditing.handleOpenVendorSettingsDialog,
          handleCloseVendorSettingsDialog: objectEditing.handleCloseVendorSettingsDialog,
          handleOpenVendorStockDialog: vendorDialogs.handleOpenVendorStockDialog,
          handleOpenVendorUnlockDialog: vendorDialogs.handleOpenVendorUnlockDialog,
          handleOpenVendorRandomDialog: vendorDialogs.handleOpenVendorRandomDialog,
          handleCreateVendorStockGroup: itemsHook.handleCreateVendorStockGroup,
          itemsList,
          showQuestSettingsDialog: objectEditing.showQuestSettingsDialog,
          handleOpenQuestSettingsDialog: objectEditing.handleOpenQuestSettingsDialog,
          handleCloseQuestSettingsDialog: objectEditing.handleCloseQuestSettingsDialog,
          showDialogueTreeDialog: objectEditing.showDialogueTreeDialog,
          setShowDialogueTreeDialog: objectEditing.setShowDialogueTreeDialog,
          dialogueTrees: objectEditing.dialogueTrees,
          setDialogueTrees: objectEditing.setDialogueTrees,
          activeDialogueTab: objectEditing.activeDialogueTab,
          setActiveDialogueTab: objectEditing.setActiveDialogueTab,
          dialogueTabToDelete: objectEditing.dialogueTabToDelete,
          setDialogueTabToDelete: objectEditing.setDialogueTabToDelete,
          onDialogueClose: () => {
            objectEditing.setShowDialogueTreeDialog(false);
            objectEditing.setDialogueTabToDelete(null);
          },
          showDeleteNpcConfirm: objectEditing.showDeleteNpcConfirm,
          setShowDeleteNpcConfirm: objectEditing.setShowDeleteNpcConfirm,
          showDeleteEnemyConfirm: objectEditing.showDeleteEnemyConfirm,
          setShowDeleteEnemyConfirm: objectEditing.setShowDeleteEnemyConfirm,
          syncMapObjects: realSyncMapObjects,
          canUseTilesetDialog: typeof window !== 'undefined' && !!window.electronAPI?.selectTilesetFile,
          handleEditingTilesetBrowse: objectEditing.handleEditingTilesetBrowse,
          handleEditingPortraitBrowse: objectEditing.handleEditingPortraitBrowse,
          currentProjectPath,
          showCreateMapDialog: mapConfig.showCreateMapDialog,
          setShowCreateMapDialog: mapConfig.setShowCreateMapDialog,
          newMapName: mapConfig.newMapName,
          setNewMapName: mapConfig.setNewMapName,
          newMapWidth: mapConfig.newMapWidth,
          setNewMapWidth: mapConfig.setNewMapWidth,
          newMapHeight: mapConfig.newMapHeight,
          setNewMapHeight: mapConfig.setNewMapHeight,
          newMapStarting: mapConfig.newMapStarting,
          setNewMapStarting: mapConfig.setNewMapStarting,
          createMapError: mapConfig.createMapError,
          setCreateMapError: mapConfig.setCreateMapError,
          isPreparingNewMap: mapConfig.isPreparingNewMap,
          handleConfirmCreateMap: mapConfig.handleConfirmCreateMap,
        // Phase 3: Import Review Modal
        showImportReview,
        setShowImportReview,
        importReviewData,
        setImportReviewData,
        importReviewOriginPreset,
        setImportReviewOriginPreset,
        handleImportReviewConfirm: (
          profile: { id: string },
          options?: { tileWidth: number; tileHeight: number; originPreset: AssetOriginPreset }
        ) => {
          const effectiveOriginPreset = options?.originPreset ?? importReviewOriginPreset;

          const resolveOrigin = (
            asset: { sourceX: number; sourceY: number; width: number; height: number },
            preset: AssetOriginPreset
          ) => {
            switch (preset) {
              case 'top-left':
                return { originX: asset.sourceX, originY: asset.sourceY };
              case 'top-center':
                return { originX: asset.sourceX + Math.floor(asset.width / 2), originY: asset.sourceY };
              case 'center':
                return {
                  originX: asset.sourceX + Math.floor(asset.width / 2),
                  originY: asset.sourceY + Math.floor(asset.height / 2)
                };
              case 'bottom-left':
                return { originX: asset.sourceX, originY: asset.sourceY + asset.height };
              case 'bottom-center':
              default:
                return { originX: asset.sourceX + Math.floor(asset.width / 2), originY: asset.sourceY + asset.height };
            }
          };

          const resetImportReviewState = () => {
            setShowImportReview(false);
            setImportReviewData(null);
            setImportReviewOriginPreset('bottom-center');
          };

          // Tile size is fixed — no re-import needed, just save profile directly
          if (editor && window.electronAPI?.saveTilesetProfiles) {
            const profilesToSave = { [profile.id]: profile };
            window.electronAPI.saveTilesetProfiles(currentProjectPath || '', profilesToSave).then(result => {
              if (result.success) {
                toast({
                  title: 'Profile Saved',
                  description: `Asset definitions for ${importReviewData?.tilesetFileName} have been saved.`
                });
                resetImportReviewState();
              } else {
                console.error('[useAppMainBuilder] ERROR: Failed to save tileset profile:', result.error);
                toast({
                  title: 'Save Failed',
                  description: result.error || 'Failed to save tileset profile',
                  variant: 'destructive'
                });
              }
            });
          } else {
            // Fallback: just close the modal
            toast({
              title: 'Profile Confirmed',
              description: 'Asset definitions have been confirmed (profile persistence not available).'
            });
            resetImportReviewState();
          }
          void resolveOrigin; void effectiveOriginPreset;
        },
        handleImportReviewCancel: () => {
          setShowImportReview(false);
          setImportReviewData(null);
          setImportReviewOriginPreset('bottom-center');
        }
        } as Record<string, unknown>;
        // Inject projectMaps into dialogCtx for DialogsContainer
        const controls = (sb as { controls?: Record<string, unknown> }).controls ?? {};
        const maps = (controls.projectMaps as string[] | undefined) ?? [];
        if (Array.isArray(maps)) {
          dialogCtx.projectMaps = maps;
        } else {
          dialogCtx.projectMaps = [];
        }
        return dialogCtx;
      })(),
      // Flatten dialog properties to top level for dialog containers
      actorDialogState: objectEditing.actorDialogState,
      setActorDialogState: objectEditing.setActorDialogState,
      actorDialogError: objectEditing.actorDialogError,
      setActorDialogError: objectEditing.setActorDialogError,
      handleOpenActorDialog: objectEditing.handleOpenActorDialog,
      handleCloseActorDialog: objectEditing.handleCloseActorDialog,
      handleActorFieldChange: objectEditing.handleActorFieldChange,
      handleActorRoleToggle: objectEditing.handleActorRoleToggle,
      handleActorTilesetBrowse: objectEditing.handleActorTilesetBrowse,
      handleActorPortraitBrowse: objectEditing.handleActorPortraitBrowse,
      handleActorSubmit: objectEditing.handleActorSubmit,
      canUseTilesetDialog: typeof window !== 'undefined' && !!window.electronAPI?.selectTilesetFile,
      // Object management dialog (NPC edit on click)
      showObjectDialog: objectEditing.showObjectDialog,
      objectDialogMode: objectEditing.objectDialogMode,
      showEnemyEditor: objectEditing.showEnemyEditor,
      setShowEnemyEditor: objectEditing.setShowEnemyEditor,
      editingObject: objectEditing.editingObject,
      objectValidationErrors: objectEditing.objectValidationErrors,
      setEditingObject: objectEditing.setEditingObject,
      handleObjectDialogClose: objectEditing.handleObjectDialogClose,
      handleObjectDialogSave: objectEditing.handleObjectDialogSave,
      handleEditObjectPreset: objectEditing.handleEditObjectPreset,
      handleMakeUnique: objectEditing.handleMakeUnique,
      handleDeletePreset: objectEditing.handleDeletePreset,
      presetDeleteReason: objectEditing.presetDeleteReason,
      handleDeleteEventPreset,
      handleUpdateObject: objectEditing.handleUpdateObject,
      updateEditingObjectProperty: objectEditing.updateEditingObjectProperty,
      updateEditingObjectBoolean: objectEditing.updateEditingObjectBoolean,
      getEditingObjectProperty: objectEditing.getEditingObjectProperty,
      currentProjectPath,
      handleEditEnemyTemplate: objectEditing.handleEditEnemyTemplate,
      handleEditingTilesetBrowse: objectEditing.handleEditingTilesetBrowse,
      handleEditingPortraitBrowse: objectEditing.handleEditingPortraitBrowse,
      showDeleteNpcConfirm: objectEditing.showDeleteNpcConfirm,
      setShowDeleteNpcConfirm: objectEditing.setShowDeleteNpcConfirm,
      showDeleteEnemyConfirm: objectEditing.showDeleteEnemyConfirm,
      setShowDeleteEnemyConfirm: objectEditing.setShowDeleteEnemyConfirm,
      showVendorSettingsDialog: objectEditing.showVendorSettingsDialog,
      handleOpenVendorSettingsDialog: objectEditing.handleOpenVendorSettingsDialog,
      handleCloseVendorSettingsDialog: objectEditing.handleCloseVendorSettingsDialog,
      vendorState: {
        itemsList,
        showVendorStockDialog: vendorState.showVendorStockDialog,
        setShowVendorStockDialog: vendorState.setShowVendorStockDialog,
        vendorStockSelection: vendorState.vendorStockSelection,
        showVendorUnlockDialog: vendorState.showVendorUnlockDialog,
        setShowVendorUnlockDialog: vendorState.setShowVendorUnlockDialog,
        vendorUnlockEntries: vendorState.vendorUnlockEntries,
        showVendorRandomDialog: vendorState.showVendorRandomDialog,
        setShowVendorRandomDialog: vendorState.setShowVendorRandomDialog,
        vendorRandomSelection: vendorState.vendorRandomSelection,
        vendorRandomCount: vendorState.vendorRandomCount
      },
      vendorHandlers: {
        handleUpdateVendorUnlockRequirement: vendorDialogs.handleUpdateVendorUnlockRequirement,
        handleRemoveVendorUnlockRequirement: vendorDialogs.handleRemoveVendorUnlockRequirement,
        handleToggleVendorUnlockItem: vendorDialogs.handleToggleVendorUnlockItem,
        handleVendorUnlockQtyChange: vendorDialogs.handleVendorUnlockQtyChange,
        handleAddVendorUnlockRequirement: vendorDialogs.handleAddVendorUnlockRequirement,
        handleSaveVendorUnlock: vendorDialogs.handleSaveVendorUnlock,
        handleToggleVendorRandomItem: vendorDialogs.handleToggleVendorRandomItem,
        handleVendorRandomFieldChange: vendorDialogs.handleVendorRandomFieldChange,
        handleRandomCountChange: vendorDialogs.handleRandomCountChange,
        handleSaveVendorRandom: vendorDialogs.handleSaveVendorRandom,
        handleToggleVendorStockItem: vendorDialogs.handleToggleVendorStockItem,
        handleVendorStockQtyChange: vendorDialogs.handleVendorStockQtyChange,
        handleSaveVendorStock: vendorDialogs.handleSaveVendorStock
      },
      handleOpenVendorStockDialog: vendorDialogs.handleOpenVendorStockDialog,
      handleOpenVendorUnlockDialog: vendorDialogs.handleOpenVendorUnlockDialog,
      handleOpenVendorRandomDialog: vendorDialogs.handleOpenVendorRandomDialog,
      handleCreateVendorStockGroup: itemsHook.handleCreateVendorStockGroup,
      showQuestSettingsDialog: objectEditing.showQuestSettingsDialog,
      handleOpenQuestSettingsDialog: objectEditing.handleOpenQuestSettingsDialog,
      handleCloseQuestSettingsDialog: objectEditing.handleCloseQuestSettingsDialog,
      setDialogueTrees: objectEditing.setDialogueTrees,
      setActiveDialogueTab: objectEditing.setActiveDialogueTab,
      showDialogueTreeDialog: objectEditing.showDialogueTreeDialog,
      setShowDialogueTreeDialog: objectEditing.setShowDialogueTreeDialog,
      dialogueTrees: objectEditing.dialogueTrees,
      activeDialogueTab: objectEditing.activeDialogueTab,
      dialogueTabToDelete: objectEditing.dialogueTabToDelete,
      setDialogueTabToDelete: objectEditing.setDialogueTabToDelete,
      onDialogueClose: () => { objectEditing.setShowDialogueTreeDialog(false); objectEditing.setDialogueTabToDelete(null); },
      syncMapObjects: realSyncMapObjects,
      itemDialogState: itemsHook.itemDialogState,
      setItemDialogState: itemsHook.setItemDialogState,
      itemDialogError: itemsHook.itemDialogError,
      setItemDialogError: itemsHook.setItemDialogError,
      pendingDuplicateItem: itemsHook.pendingDuplicateItem,
      setPendingDuplicateItem: itemsHook.setPendingDuplicateItem,
      handleCloseItemDialog: itemsHook.handleCloseItemDialog,
      handleItemFieldChange: itemsHook.handleItemFieldChange,
      handleItemSubmit: itemsHook.handleItemSubmit,
      handleConfirmDuplicateItem: itemsHook.handleConfirmDuplicateItem,
      clearPendingDuplicate: () => itemsHook.setPendingDuplicateItem(null),
      showItemEditDialog: itemsHook.showItemEditDialog,
      editingItem: itemsHook.editingItem,
      updateEditingItemField: itemsHook.updateEditingItemField,
      handleCloseItemEdit: itemsHook.handleCloseItemEdit,
      handleSaveItemEdit: itemsHook.handleSaveItemEdit,
      showLootGroupEditDialog: itemsHook.showLootGroupEditDialog,
      lootGroupEditingItem: itemsHook.lootGroupEditingItem,
      lootGroupEditingData: itemsHook.lootGroupEditingData,
      updateLootGroupField: itemsHook.updateLootGroupField,
      handleCloseLootGroupEdit: itemsHook.handleCloseLootGroupEdit,
      handleSaveLootGroupEdit: itemsHook.handleSaveLootGroupEdit,
      onDeleteItem: handleDeleteItem,
      tooltip: null
    };
  }

  // Note: When state (showImportReview, importReviewData) changes, this hook triggers a re-render
  // which causes SidebarProvider to re-render, which calls buildAppMainCtxFromSidebar again
  // with fresh state, so the context automatically gets the updated values
  
  return { sidebarDeps, buildAppMainCtxFromSidebar };
}

