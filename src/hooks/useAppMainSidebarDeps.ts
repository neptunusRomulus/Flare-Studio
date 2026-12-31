import { useMemo } from 'react';
import type { ImportReviewData } from './useAppMainState';
import { toast } from '@/hooks/use-toast';
import { clearProjectForReload } from './useProjectSession';
import { npcFileForActor } from '@/editor/npcInstances';
import { enemyPresetIdentity } from '@/editor/actorPresetIdentity';
import type { PresetInstance } from '@/editor/presetUsage';

/** The slice of the project manager that the sidebar reads. */
export type ProjectManagerView = {
  projectMaps?: string[];
  handleOpenMapFromMapsFolder?: (filename: string) => Promise<void>;
  handleManualSave?: () => Promise<void>;
  refreshProjectMaps?: () => Promise<void>;
  isExporting?: boolean;
  exportProgress?: number;
  isManuallySaving?: boolean;
  saveProgress?: number;
};

/** Narrow the project manager once instead of casting at every read. */
function asProjectManagerView(value: unknown): ProjectManagerView {
  return value !== null && typeof value === 'object' ? (value as ProjectManagerView) : {};
}

type AppMainState = ReturnType<typeof import('./useAppMainState').default>;
type ObjectEditing = ReturnType<typeof import('./useObjectEditing').default>;
type MapConfig = ReturnType<typeof import('./useMapConfig').default>;
type LayerHandlers = ReturnType<typeof import('./useLayerHandlers').default>;
type NpcDrag = ReturnType<typeof import('./useNpcDrag').default>;
type EventDrag = ReturnType<typeof import('./useEventDrag').default>;
type TooltipState = ReturnType<typeof import('./useTooltip').default>;

export type AppMainSidebarDepsInput = {
  projectManagerRecord: unknown;
  appState: AppMainState['appState'];
  showNpcActorArea: boolean;
  showEnemyActorArea: boolean;
  objectEditing: ObjectEditing;
  presetInstances: PresetInstance[];
  onEditInstance: (instance: PresetInstance) => void;
  hiddenInstanceIds?: Set<number>;
  onToggleInstanceVisibility?: (instance: PresetInstance) => void;
  onFocusInstance?: (instance: PresetInstance) => void;
  handleDuplicateObject: (objectId: number) => void;
  handleDeleteObject: (objectId: number) => void;
  handleReorderActors: (fromIndex: number, toIndex: number) => void;
  handleNpcDragStart: NpcDrag['handleNpcDragStart'];
  handleNpcDragEnd: NpcDrag['handleNpcDragEnd'];
  activeLayer: { type?: string } | null;
  handleEditEvent: (scriptPath: string) => void;
  handleDuplicateEvent: (scriptPath: string) => void;
  handleDeleteEvent: (scriptPath: string) => void;
  eventScriptEntries?: import('@/editor/eventScripts').EventScriptEntry[];
  handleReorderEvents: (fromIndex: number, toIndex: number) => void;
  handleEventDragStart: EventDrag['handleEventDragStart'];
  handleEventDragEnd: EventDrag['handleEventDragEnd'];
  handleCreateEvent: (name: string) => Promise<boolean>;
  isRulesLayer: boolean;
  rulesList: AppMainState['rulesList'];
  handleOpenQuestDialog: AppMainState['handleOpenQuestDialog'];
  handleOpenQuestEditDialog: AppMainState['handleOpenQuestEditDialog'];
  isStatusesLayer: boolean;
  handleOpenStatusDialog: () => void;
  isItemsLayer: boolean;
  itemsList: AppMainState['itemsHook']['itemsList'];
  expandedItemCategories: AppMainState['itemsHook']['expandedItemCategories'];
  setExpandedItemCategories: AppMainState['itemsHook']['setExpandedItemCategories'];
  handleOpenItemEdit: AppMainState['itemsHook']['handleOpenItemEdit'];
  handleDuplicateItem: (item: { id: number; name: string; category: string; filePath: string; fileName: string; role?: string; resourceSubtype?: string }) => Promise<void>;
  handleDeleteItem: (item: { id: number; name: string; filePath: string }) => Promise<boolean | void>;
  handleOpenItemDialog: AppMainState['itemsHook']['handleOpenItemDialog'];
  isGameSettingsLayer: boolean;
  handleSetActiveLayer: LayerHandlers['handleSetActiveLayer'];
  handleToggleLayerVisibility: LayerHandlers['handleToggleLayerVisibility'];
  handleLayerTransparencyChange: LayerHandlers['handleLayerTransparencyChange'];
  handleAddLayer: LayerHandlers['handleAddLayer'];
  handleDeleteLayer: LayerHandlers['handleDeleteLayer'];
  handleRenameLayer: LayerHandlers['handleRenameLayer'];
  handleMoveLayer: LayerHandlers['handleMoveLayer'];
  showTooltipWithDelay: TooltipState['showTooltipWithDelay'];
  hideTooltip: TooltipState['hideTooltip'];
  uiHelpers: { tooltip: unknown; toolbarRef: unknown; canvasRef: unknown };
  editor: AppMainState['editorSetup']['editor'];
  handleFileUpload: LayerHandlers['handleFileUpload'];
  handleToggleBrushTool: (tool: 'move' | 'merge' | 'separate' | 'remove') => void;
  handleDeleteTilesetTab: () => void;
  toolbarState: AppMainState['toolbarState'];
  currentProjectPath: string | null;
  setImportReviewOriginPreset: AppMainState['setImportReviewOriginPreset'];
  setImportReviewData: AppMainState['setImportReviewData'];
  setShowImportReview: AppMainState['setShowImportReview'];
  helpState: AppMainState['helpState'];
  mapConfig: MapConfig;
  isNpcLayer: boolean;
  isEnemyLayer: boolean;
  setShowSettings: (open: boolean) => void;
};

export default function useAppMainSidebarDeps(args: AppMainSidebarDepsInput) {
  const {
    projectManagerRecord,
    appState,
    showNpcActorArea,
    showEnemyActorArea,
    objectEditing,
    presetInstances,
    onEditInstance,
    hiddenInstanceIds,
    onToggleInstanceVisibility,
    onFocusInstance,
    handleDuplicateObject,
    handleDeleteObject,
    handleReorderActors,
    handleNpcDragStart,
    handleNpcDragEnd,
    activeLayer,
    handleEditEvent,
    handleDuplicateEvent,
    handleDeleteEvent,
    handleReorderEvents,
    handleEventDragStart,
    handleEventDragEnd,
    handleCreateEvent,
    eventScriptEntries = [],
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
  } = args;

  const sidebarDeps = useMemo(() => {
    const pm = asProjectManagerView(projectManagerRecord);
    const projectMapsList = pm.projectMaps ?? [];
    const handleOpenMapFromMapsFolderFn =
      typeof pm.handleOpenMapFromMapsFolder === 'function'
        ? pm.handleOpenMapFromMapsFolder
        : async () => undefined;
    const handleManualSaveFn =
      typeof pm.handleManualSave === 'function'
        ? pm.handleManualSave
        : async () => undefined;
    const refreshProjectMapsFn =
      typeof pm.refreshProjectMaps === 'function'
        ? pm.refreshProjectMaps
        : async () => undefined;
    const isExportingValue = Boolean(pm.isExporting);
    const exportProgressValue =
      typeof pm.exportProgress === 'number'
        ? pm.exportProgress
        : 0;
    const isManuallySavingValue = Boolean(pm.isManuallySaving);
    const saveProgressValue =
      typeof pm.saveProgress === 'number'
        ? pm.saveProgress
        : 0;

    return {
      actors: {
        isNpcLayer: showNpcActorArea,
        isEnemyLayer: showEnemyActorArea,
        actorEntries: (() => {
          if (showNpcActorArea) {
            // One library row per NPC preset, not one row per map placement.
            // Prefer a placed instance so dragging the row creates a new instance.
            const byPreset = new Map<string, (typeof appState.mapObjects)[number]>();
            for (const obj of appState.mapObjects) {
              if (obj.type !== 'npc') continue;
              const key = obj.presetId || npcFileForActor(obj);
              const current = byPreset.get(key);
              if (!current || (current.x < 0 && obj.x >= 0)) byPreset.set(key, obj);
            }
            return Array.from(byPreset.values());
          }
          if (showEnemyActorArea) {
            const seen = new Set<string>();
            return appState.mapObjects.filter((obj) => {
              if (obj.type !== 'enemy') return false;
              const key = obj.presetId || enemyPresetIdentity(obj);
              if (seen.has(key)) return false;
              seen.add(key);
              return true;
            });
          }
          return [];
        })(),
        instanceObjects: appState.mapObjects.filter((obj) => obj.type === 'npc'),
        draggingNpcId: appState.draggingNpcId,
        handleEditObject: objectEditing.handleEditObject,
        handleEditObjectPreset: objectEditing.handleEditObjectPreset,
        handleEditEnemyTemplate: objectEditing.handleEditEnemyTemplate,
        handleDuplicateObject,
        handleDeleteObject,
        handleReorderActors,
        setNpcHoverTooltip: appState.setNpcHoverTooltip,
        handleNpcDragStart,
        handleNpcDragEnd,
        handleOpenActorDialog: objectEditing.handleOpenActorDialog,
        handleCreateActorShell: objectEditing.handleCreateActorShell,
        instances: presetInstances.filter((instance) => instance.kind === 'npc' || instance.kind === 'enemy'),
        onEditInstance,
        hiddenInstanceIds,
        onToggleInstanceVisibility,
        onFocusInstance,
      },
      events: {
        isEventLayer: activeLayer?.type === 'event',
        eventEntries: activeLayer?.type === 'event' ? eventScriptEntries : [],
        draggingEventId: appState.draggingEventId,
        handleEditEvent,
        handleDuplicateEvent,
        handleDeleteEvent,
        handleReorderEvents,
        setEventHoverTooltip: appState.setNpcHoverTooltip,
        handleEventDragStart,
        handleEventDragEnd,
        handleCreateEvent,
        instances: presetInstances.filter((instance) => instance.kind === 'event'),
        onEditInstance,
      },
      rules: {
        isRulesLayer,
        rulesList,
        handleAddRule: handleOpenQuestDialog,
        handleEditRule: handleOpenQuestEditDialog,
      },
      statuses: {
        isStatusesLayer,
        handleOpenStatusDialog,
      },
      items: {
        isItemsLayer,
        itemsList: itemsList,
        expandedItemCategories,
        setExpandedItemCategories,
        handleOpenItemEdit: handleOpenItemEdit,
        handleDuplicateItem,
        handleDeleteItem,
        handleOpenItemDialog: handleOpenItemDialog,
      },
      gameSettings: {
        isGameSettingsLayer,
      },
      tileset: {
        layers: appState.layers,
        activeLayerId: appState.activeLayerId,
        hoveredLayerId: appState.hoveredLayerId,
        layersPanelExpanded: appState.layersPanelExpanded,
        setLayersPanelExpanded: appState.setLayersPanelExpanded,
        setHoveredLayerId: appState.setHoveredLayerId,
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
        activeLayer,
        tabTick: appState.tabTick,
        setTabTick: appState.setTabTick,
        brushTool: toolbarState.brushTool,
        isCollisionLayer: activeLayer?.type === 'collision',
        handleFileUpload,
        handleToggleBrushTool,
        handleDeleteActiveTab: handleDeleteTilesetTab,
        toast,
        handleOpenActorDialog: objectEditing.handleOpenActorDialog,
        stampsState: {
          stamps: toolbarState.stamps,
          selectedStamp: toolbarState.selectedStamp,
          stampMode: toolbarState.stampMode
        },
        currentProjectPath,
        onShowImportReview: (data: unknown) => {
          const parsedData = data as ImportReviewData;
          setImportReviewOriginPreset('bottom-center');
          setImportReviewData(parsedData);
          setShowImportReview(true);
        },
        isExporting: isExportingValue,
        exportProgress: exportProgressValue,
        onSaveAndQuit: async () => {
          if (handleManualSaveFn) await handleManualSaveFn();
          clearProjectForReload();
          appState.setShowWelcome(true);
        },
        onQuit: () => { clearProjectForReload(); appState.setShowWelcome(true); },
        onShowProjectFolder: () => {
          if (currentProjectPath) {
            try { (window as unknown as { electronAPI?: { showItemInFolder?: (p: string) => Promise<boolean> } }).electronAPI?.showItemInFolder?.(currentProjectPath); } catch (e) { console.warn(e); }
          }
        },
        onShowHelp: () => { if (typeof helpState.setShowHelp === 'function') helpState.setShowHelp(true); },
        onSaveAsCopy: async () => {
          try {
            const api = (window as unknown as { electronAPI?: { selectDirectory?: () => Promise<string | null>; copyProject?: (src: string, dest: string) => Promise<{ success: boolean; error?: string }> } }).electronAPI;
            if (!api?.selectDirectory || !api?.copyProject || !currentProjectPath) return;
            if (handleManualSaveFn) await handleManualSaveFn();
            const destPath = await api.selectDirectory();
            if (!destPath) return;
            const result = await api.copyProject(currentProjectPath, destPath);
            if (result.success) {
              toast({ title: 'Copy complete', description: `Project copied to ${destPath}` });
            } else {
              toast({ title: 'Copy failed', description: result.error || 'Unknown error', variant: 'destructive' });
            }
          } catch (e) { console.warn('Save as copy failed', e); toast({ title: 'Copy failed', description: String(e), variant: 'destructive' }); }
        },
        onRestart: () => {
          try { (window as unknown as { electronAPI?: { restartApp?: () => void } }).electronAPI?.restartApp?.(); } catch (e) { console.warn(e); }
        },
        onExport: () => { toast({ title: 'Export', description: 'Export is not yet available.' }); },
        onCheckUpdates: () => { toast({ title: 'Updates', description: 'Update checking is not yet available.' }); },
        handleManualSave: handleManualSaveFn,
        isManuallySaving: isManuallySavingValue,
        saveProgress: saveProgressValue,
        isPreparingNewMap: mapConfig.isPreparingNewMap,
      },
      layers: {
        layers: appState.layers,
        activeLayerId: appState.activeLayerId,
        hoveredLayerId: appState.hoveredLayerId,
        layersPanelExpanded: appState.layersPanelExpanded,
        setLayersPanelExpanded: appState.setLayersPanelExpanded,
        setHoveredLayerId: appState.setHoveredLayerId,
        handleSetActiveLayer,
        handleToggleLayerVisibility,
        handleLayerTransparencyChange,
        showTooltipWithDelay,
        hideTooltip,
        uiHelpers,
      }
    };
  }, [
    appState.layers,
    appState.activeLayerId,
    appState.hoveredLayerId,
    appState.layersPanelExpanded,
    appState.setLayersPanelExpanded,
    appState.setHoveredLayerId,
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
    isNpcLayer,
    isEnemyLayer,
    appState.mapObjects,
    appState.draggingNpcId,
    appState.draggingEventId,
    eventScriptEntries,
    handleEditEvent,
    handleDuplicateEvent,
    handleDeleteEvent,
    handleCreateEvent,
    appState.setNpcHoverTooltip,
    handleNpcDragStart,
    handleNpcDragEnd,
    handleReorderActors,
    handleEventDragStart,
    handleEventDragEnd,
    handleReorderEvents,
    isRulesLayer,
    isItemsLayer,
    itemsList,
    expandedItemCategories,
    setExpandedItemCategories,
    editor,
    activeLayer,
    appState.tabTick,
    appState.setTabTick,
    toolbarState.brushTool,
    handleFileUpload,
    handleToggleBrushTool,
    handleDeleteTilesetTab,
    toolbarState.stamps,
    toolbarState.selectedStamp,
    toolbarState.stampMode,
    currentProjectPath,
    mapConfig.handleOpenCreateMapDialog,
    mapConfig.isPreparingNewMap,
    setShowSettings,
    objectEditing,
    presetInstances,
    onEditInstance,
    hiddenInstanceIds,
    onToggleInstanceVisibility,
    onFocusInstance,
    handleOpenItemEdit,
    handleOpenItemDialog,
    handleOpenQuestDialog,
    rulesList,
    projectManagerRecord,
    setShowImportReview,
    setImportReviewData,
    setImportReviewOriginPreset
  ]);
  return sidebarDeps;
}

/** The sidebar dependency bag passed from the main builder into the providers. */
export type AppMainSidebarDeps = ReturnType<typeof useAppMainSidebarDeps>;
