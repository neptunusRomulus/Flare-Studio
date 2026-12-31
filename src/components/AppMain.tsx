import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import EntityDock from '@/components/EntityDock';
import { groupOfType, ENTITY_GROUP, CONTENT_GROUP } from '@/components/targetGroups';
import ContentDock from '@/components/ContentDock';
import LoadingOverlay from '@/components/LoadingOverlay';
import { useAppContext } from '../context/AppContext';
import WelcomeScreen from '../components/WelcomeScreen';
import WindowControlBar from '@/components/WindowControlBar';
import DockFooter from '@/components/DockFooter';
import AppControls from '@/components/AppControls';
import SidebarGameSettingsArea from '@/components/SidebarGameSettingsArea';
import SidebarWorldSettingsArea from '@/components/SidebarWorldSettingsArea';
import SidebarStringsArea from '@/components/SidebarStringsArea';
import SidebarTitlesArea from '@/components/SidebarTitlesArea';
import SidebarStatsArea from '@/components/SidebarStatsArea';
import SidebarPowerTreeArea from '@/components/SidebarPowerTreeArea';
import PaletteDock from '@/components/PaletteDock';
import { shouldShowPanels, shouldShowRightSidebar } from '@/hooks/preMapEditor';
import EngineSettingsDialog from '@/components/EngineSettingsDialog';
import EngineStudioWindows from '@/components/engine/EngineStudioWindows';
import MapSettingsDialog from '@/components/MapSettingsDialog';
import EventDialog from '@/components/EventDialog';
import { AnchoredConfirm } from '@/components/ui/inline-confirm';
import HelpDialog from '@/components/HelpDialog';
import { subscribeHelpTopic } from '@/help/helpRequest';
import ConflictDialog from '@/components/ConflictDialog';
import EditorArea from '@/components/EditorArea';
import QuestMapContainer from '@/components/QuestMapContainer';
import BookEditorView from '@/components/BookEditorView';
import MenuEditorView from '@/components/MenuEditorView';
import { Toaster } from '@/components/ui/toaster';
import DialogsContainer from '@/components/DialogsContainer';
import StatusEditDialog from '@/components/StatusEditDialog';
import EventScriptDatalist from '@/components/events/EventScriptDatalist';
import XpScalingDatalist from '@/components/engine/XpScalingDatalist';
import StepSoundDatalist from '@/components/engine/StepSoundDatalist';
import ItemRandomizerDatalist from '@/components/engine/ItemRandomizerDatalist';
import ProcgenRulesDatalist from '@/components/engine/ProcgenRulesDatalist';
import StoryFlagDatalist from '@/components/powers/StoryFlagDatalist';
import SessionRecoveryDialog from '@/components/SessionRecoveryDialog';
import useCrashRecovery from '@/hooks/useCrashRecovery';
import useCloseGuard from '@/hooks/useCloseGuard';
import { useProjectBackup } from '@/hooks/useProjectBackup';
import { takeProjectToReopen, useProjectSession, type ProjectSessionTab } from '@/hooks/useProjectSession';
import useManualSaveSetup from '@/hooks/useManualSaveSetup';
import { useSaveHealth } from '@/context/SaveHealthContext';
import { useProjectRecovery } from '@/hooks/useProjectRecovery';
import { anythingDirty, isMapDirty } from '@/editor/saveHealth';
import { normalizeProjectBackup } from '@/editor/projectSession';
import useFlareEngine from '@/hooks/useFlareEngine';
import usePreMapSetup from '@/hooks/usePreMapSetup';
import useHelpNavigation from '@/hooks/useHelpNavigation';
import { toast } from '@/hooks/use-toast';
import type { HelpTarget } from '@/help/helpTopics';
import type { MapObject } from '@/types';
import { enemyRequiredIssues, enemyRequiredMessage, enemyRequiredSummary } from '@/editor/enemyReadiness';
import { displayActorName } from '@/editor/actorNaming';
import { enemyFilePath, loadEnemyDefinitionFiles, propertiesFromEnemyFile, resolveEnemyDefinitionText } from '@/utils/enemyFileHydrate';

export default function AppMain() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const c = useAppContext() as any;
  
  const {
    showWelcome,
    handleCreateNewMap,
    handleOpenMap,
    openMapForRecovery,
    isDarkMode,
    titleBarProps,
    actors,
    mapObjects = [],
    statuses = { isStatusesLayer: false, handleOpenStatusDialog: () => {} },
    rules,
    items,
    events,
    gameSettings,
    tileset,
    layersObj,
    exportStatus,
    controls,
    showSettings,
    handleCloseSettings,
    setIsDarkMode,
    editor,
    showActiveGid,
    setShowActiveGid,
    debugMode,
    setDebugMode,
    showMapSettingsOnly,
    handleCloseMapSettings,
    handleDeleteMap,
    mapName,
    setMapName,
    mapWidth,
    setMapWidth,
    mapHeight,
    setMapHeight,
    isStartingMap,
    updateStartingMap,
    handleMapResize,
    showClearLayerDialog,
    handleClearLayerClose,
    handleClearLayerConfirm,
    eventDialogOpen,
    setEventDialogOpen,
    eventDialogLocation,
    editingEventId,
    editingScriptPath,
    eventScriptPaths,
    onEventScriptSaved,
    onEditEventScript,
    confirmDialogProps,
    showHelp,
    handleHelpClose,
    topBarProps,
    canvasCtx,
    bottomToolbarProps,
    dialogsCtx,
    showStatusDialog,
    handleCloseStatusDialog,
    tooltip
  } = c;

  // Remember the open project and map tabs, and reopen the project after a renderer reload (Ctrl+R).
  useProjectSession({
    projectPath: controls?.currentProjectPath ?? null,
    tabs: (canvasCtx?.mapTabs?.tabs ?? []) as ProjectSessionTab[],
    activeTabId: canvasCtx?.mapTabs?.activeTabId ?? null,
  });
  const didRestoreReloadedProject = useRef(false);
  useEffect(() => {
    if (didRestoreReloadedProject.current) return;
    didRestoreReloadedProject.current = true;
    const projectPath = takeProjectToReopen();
    if (projectPath) handleOpenMap(projectPath);
  }, [handleOpenMap]);

  // Crash recovery state
  const saveHealth = useSaveHealth();
  const { editorDirty, saveDirtySources, mapDrafts, clearMapDraft } = saveHealth;
  const {
    showRecoveryDialog,
    hasCrashBackup,
    crashedMapName,
    isRecovering,
    recoveryError,
    getCrashTimeFormatted,
    getTimeSinceCrash,
    handleRecover,
    handleDismiss,
    saveInactiveMapDrafts,
    rememberCurrentMap,
  } = useProjectRecovery({
    editor,
    projectPath: controls?.currentProjectPath ?? null,
    openMapForRecovery,
    saveHealth,
    onMapRestored: ({ name, width, height }) => {
      if (name) setMapName(name);
      if (typeof width === 'number') setMapWidth(width);
      if (typeof height === 'number') setMapHeight(height);
    },
  });

  // Set up manual save (Ctrl+S) support - must be called within SaveQueueProvider
  // After every successful save, refresh spawn.txt if this map is the starting map
  // so hero-position changes are persisted without needing to re-toggle the checkbox.
  const onAfterSave = useCallback(() => {
    if (isStartingMap) updateStartingMap(true);
  }, [isStartingMap, updateStartingMap]);
  const { handleManualSave, isManuallySaving } = useManualSaveSetup(editor, controls?.currentProjectPath, undefined, onAfterSave);

  const mapStatus = titleBarProps?.saveStatus ?? 'saved';
  const sessionDirty = editorDirty || mapDrafts.length > 0;
  const dirty = anythingDirty(mapStatus, sessionDirty ? { session: true } : {});
  const saveAll = useCallback(async () => {
    rememberCurrentMap();
    const projectPath = controls?.currentProjectPath;
    await saveInactiveMapDrafts();
    if (isMapDirty(mapStatus)) await handleManualSave();
    await saveDirtySources(projectPath);
    const currentName = typeof editor?.getMapName === 'function' ? editor.getMapName() : '';
    if (currentName) clearMapDraft(currentName);
  }, [mapStatus, handleManualSave, saveDirtySources, saveInactiveMapDrafts, rememberCurrentMap, controls?.currentProjectPath, editor, mapDrafts, clearMapDraft]);

  useCloseGuard({
    isDirty: () => anythingDirty(titleBarProps?.saveStatus ?? 'saved', (editorDirty || mapDrafts.length > 0) ? { session: true } : {}),
    saveAll,
    onDiscard: () => { handleDismiss(); },
  });

  const enhancedControls = useMemo(() => ({
    ...(controls ?? {}),
    handleManualSave: saveAll,
    isManuallySaving,
    hasUnsavedChanges: dirty,
    onSaveAndQuit: async () => {
      await saveAll();
      if (typeof controls?.onSaveAndQuit === 'function') {
        // onSaveAndQuit also saves the map and shows welcome; map already saved above.
        await controls.onQuit?.();
      }
    },
  }), [controls, saveAll, isManuallySaving, dirty]);

  const hasMap = canvasCtx.mapInitialized;

  // Quest Map replaces the map view while the Quests sub-target is active (choice remembered).
  const [questMapOpen, setQuestMapOpen] = useState<boolean>(() => {
    try { return localStorage.getItem('flare-studio.questMapOpen') !== 'false'; } catch { return true; }
  });
  const toggleQuestMap = useCallback(() => {
    setQuestMapOpen((open) => {
      const next = !open;
      try { localStorage.setItem('flare-studio.questMapOpen', String(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);
  const showQuestMap = questMapOpen && tileset.activeLayer?.type === 'rules' && !!controls?.currentProjectPath;
  const showBookEditor = tileset.activeLayer?.type === 'books';
  const showMenuEditor = tileset.activeLayer?.type === 'gameSettings';

  // Per-layer visibility (rail layer icons) / opacity (wheel) on the Map and Entities rail icons
  const layerVisibility = useMemo(() => layersObj ? {
    onToggleVisibility: layersObj.handleToggleLayerVisibility,
    onTransparencyChange: layersObj.handleLayerTransparencyChange,
  } : undefined, [layersObj]);

  // Flare engine launcher
  const flareEngineSave = useCallback(async () => { await saveAll(); }, [saveAll]);
  const flareEngine = useFlareEngine({
    currentProjectPath: controls?.currentProjectPath ?? null,
    mapName: mapName ?? null,
    onBeforeLaunch: flareEngineSave,
  });

  // Left-side panels are available as soon as a project's editor exists, even before the first map.
  const templateProjectPath: string | null = controls?.currentProjectPath ?? null;
  const showPanels = shouldShowPanels({ hasMap, hasEditor: !!editor, projectPath: templateProjectPath });

  usePreMapSetup({ editor, hasMap, projectPath: templateProjectPath, layersObj, tileset });

  // Help "Go there": switch to a layer tab, or open Engine Settings on a tab.
  const [helpTopic, setHelpTopic] = useState<string | null>(null);
  const setShowHelpRef = useRef(c.topBarProps?.setShowHelp);
  setShowHelpRef.current = c.topBarProps?.setShowHelp;
  useEffect(() => subscribeHelpTopic((topic) => {
    setHelpTopic(topic);
    setShowHelpRef.current?.(true);
  }), []);
  useEffect(() => { if (!showHelp) setHelpTopic(null); }, [showHelp]);
  const closeHelp = useCallback(() => { setHelpTopic(null); handleHelpClose?.(); }, [handleHelpClose]);

  const { settingsTab, closeSettings, canGoHelp, goHelp } = useHelpNavigation({
    controls,
    layersObj,
    hasSettings: typeof controls?.setShowSettings === 'function',
    onHelpClose: handleHelpClose,
    onCloseSettings: handleCloseSettings,
    setQuestMapOpen,
    persistQuestMapOpen: useCallback((open: boolean) => {
      try { localStorage.setItem('flare-studio.questMapOpen', String(open)); } catch { /* ignore */ }
    }, []),
  });

  const [playWarnings, setPlayWarnings] = useState<string[]>([]);
  useEffect(() => {
    const projectPath = controls?.currentProjectPath as string | undefined;
    const enemies = ((mapObjects ?? []) as MapObject[]).filter((object) => object?.type === 'enemy');
    if (!enemies.length || !projectPath || !window.electronAPI?.readDir || !window.electronAPI?.readFile) {
      setPlayWarnings([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      const warnings: string[] = [];
      const seenPaths = new Set<string>();
      const seenWarnings = new Set<string>();
      const definitionFiles = await loadEnemyDefinitionFiles(projectPath);
      for (const object of enemies) {
        const path = enemyFilePath(projectPath, object);
        if (seenPaths.has(path)) continue;
        seenPaths.add(path);
        let source = object;
        const text = resolveEnemyDefinitionText(object, definitionFiles);
        if (text) {
          const fileProps = propertiesFromEnemyFile(text);
          source = { ...object, properties: { ...(object.properties || {}), ...fileProps } };
        }
        const issues = enemyRequiredIssues(source);
        if (!issues.length) continue;
        const name = displayActorName(source);
        const warning = `${name} cannot spawn or display correctly. ${enemyRequiredMessage(issues)}`;
        const key = `${name}:${enemyRequiredSummary(issues)}`;
        if (seenWarnings.has(key)) continue;
        seenWarnings.add(key);
        warnings.push(warning);
      }
      if (!cancelled) setPlayWarnings(warnings);
    })();
    return () => { cancelled = true; };
  }, [mapObjects, controls?.currentProjectPath]);

  const playProps = useMemo(() => ({
    isRunning: flareEngine.isRunning,
    lastError: flareEngine.lastError,
    hasProject: !!controls?.currentProjectPath,
    hasMap,
    warnings: playWarnings,
    onLaunch: flareEngine.launch,
  }), [flareEngine.isRunning, flareEngine.lastError, flareEngine.launch, controls?.currentProjectPath, hasMap, playWarnings]);

  // The old title bar is gone: the logo menu floats next to the map-tab strip (top-left when there is none).
  const appMenu = useMemo(
    () => showPanels && controls
      ? <AppControls
          {...enhancedControls}
          saveStatus={titleBarProps?.saveStatus}
          editorDirty={sessionDirty}
        />
      : undefined,
    [showPanels, controls, enhancedControls, titleBarProps, sessionDirty],
  );


  if (showWelcome) {
    return (
      <WelcomeScreen
        onCreateNewMap={handleCreateNewMap}
        onOpenMap={handleOpenMap}
        isDarkMode={isDarkMode}
      />
    );
  }

  return (
    <div className="relative h-screen bg-background text-foreground flex flex-col overflow-hidden">
      <WindowControlBar
        onMinimize={titleBarProps?.onMinimize ?? (() => {})}
        onMaximize={titleBarProps?.onMaximize ?? (() => {})}
        onClose={titleBarProps?.onClose ?? (() => {})}
      />

      <main className="flex flex-1 min-h-0">
        <PaletteDock
          {...tileset}
          mapLayers={layersObj?.layers}
          onSelectLayer={layersObj?.handleSetActiveLayer}
          open={shouldShowRightSidebar({ hasMap })}
          layerVisibility={layerVisibility}
          footer={<DockFooter exportStatus={exportStatus} />}
          currentProjectPath={controls?.currentProjectPath}
          content={groupOfType(tileset.activeLayer?.type) === ENTITY_GROUP ? (
            <EntityDock
              layers={layersObj?.layers ?? []}
              activeLayer={tileset.activeLayer}
              onSelectLayer={layersObj?.handleSetActiveLayer ?? (() => {})}
              actors={{ ...actors, isNpcLayer: false, isEnemyLayer: false }}
              events={{ ...events, isEventLayer: true }}
              visibility={layerVisibility}
              projectPath={controls?.currentProjectPath}
              mapName={mapName}
            />
          ) : groupOfType(tileset.activeLayer?.type) === CONTENT_GROUP ? (
            <ContentDock
              layers={layersObj?.layers ?? []}
              activeLayer={tileset.activeLayer}
              onSelectLayer={layersObj?.handleSetActiveLayer ?? (() => {})}
              items={items}
              skills={{ projectPath: controls?.currentProjectPath ?? null }}
              statuses={{ handleOpenStatusDialog: statuses?.handleOpenStatusDialog ?? (() => {}), projectPath: controls?.currentProjectPath ?? null }}
              rules={{ rulesList: rules.rulesList, handleAddRule: rules.handleAddRule, handleEditRule: rules.handleEditRule, questMapOpen, onToggleQuestMap: toggleQuestMap }}
              projectPath={controls?.currentProjectPath}
            />
          ) : tileset.activeLayer?.type === 'gameSettings' ? (
            <SidebarGameSettingsArea />
          ) : tileset.activeLayer?.type === 'worldSettings' ? (
            <SidebarWorldSettingsArea />
          ) : tileset.activeLayer?.type === 'strings' ? (
            <SidebarStringsArea />
          ) : tileset.activeLayer?.type === 'titles' ? (
            <SidebarTitlesArea />
          ) : tileset.activeLayer?.type === 'stats' ? (
            <SidebarStatsArea />
          ) : tileset.activeLayer?.type === 'powerTree' ? (
            <SidebarPowerTreeArea />
          ) : !tileset.activeLayer ? null : undefined}
        >
          {(overlay) => (
            <div className="relative flex flex-1 min-w-0 min-h-0">
              <EditorArea topBarProps={topBarProps} canvasCtx={canvasCtx} bottomToolbarProps={bottomToolbarProps} isDarkMode={isDarkMode} overlay={overlay} appMenu={appMenu} play={playProps} />
              {showQuestMap && (
                <QuestMapContainer
                  editor={editor}
                  quests={rules.rulesList ?? []}
                  projectPath={controls?.currentProjectPath}
                  mapName={mapName}
                  onOpenQuest={(id) => rules.handleEditRule?.(id)}
                  onOpenNpc={(id) => actors?.handleEditObjectPreset?.(id)}
                  onClose={toggleQuestMap}
                />
              )}
              {showBookEditor && <BookEditorView projectPath={controls?.currentProjectPath} />}
              {showMenuEditor && <MenuEditorView projectPath={controls?.currentProjectPath} />}
            </div>
          )}
        </PaletteDock>

        <EngineStudioWindows />

        <EngineSettingsDialog
          open={showSettings}
          onClose={closeSettings}
          initialTab={settingsTab}
          isDarkMode={isDarkMode}
          setIsDarkMode={setIsDarkMode}
          editor={editor}
          showActiveGid={showActiveGid}
          setShowActiveGid={setShowActiveGid}
          debugMode={debugMode}
          setDebugMode={setDebugMode}
          flarePath={flareEngine.flarePath}
          flareError={flareEngine.lastError}
          isFlareRunning={flareEngine.isRunning}
          onConfigureFlarePath={flareEngine.configureFlarePath}
          onLaunchFlareMainMenu={() => { void flareEngine.launch('main-menu'); }}
        />

        <MapSettingsDialog
          open={showMapSettingsOnly}
          onClose={handleCloseMapSettings}
          mapName={mapName}
          setMapName={setMapName}
          mapWidth={mapWidth}
          setMapWidth={setMapWidth}
          mapHeight={mapHeight}
          setMapHeight={setMapHeight}
          isStartingMap={isStartingMap}
          updateStartingMap={updateStartingMap}
          handleMapResize={handleMapResize}
          handleDeleteMap={handleDeleteMap}
          editor={editor}
          projectPath={controls?.currentProjectPath}
          currentMapFileId={(canvasCtx?.mapTabs?.tabs ?? []).find((t: { id?: string }) => t.id === canvasCtx?.mapTabs?.activeTabId)?.name || mapName}
        />

        <EventDialog open={eventDialogOpen} onOpenChange={setEventDialogOpen} eventLocation={eventDialogLocation} editingEventId={editingEventId} scriptPath={editingScriptPath} scripts={eventScriptPaths} onScriptSaved={() => { void onEventScriptSaved(); }} onEditScript={onEditEventScript} />

        <AnchoredConfirm open={!!showClearLayerDialog} onCancel={handleClearLayerClose} onConfirm={handleClearLayerConfirm} />

        <AnchoredConfirm open={!!confirmDialogProps.action} onCancel={confirmDialogProps.onCancel} onConfirm={confirmDialogProps.onConfirm} />

        <HelpDialog open={showHelp} onClose={closeHelp} onGo={goHelp} canGo={canGoHelp} topic={helpTopic} />

        <ConflictDialog />
      </main>
      <LoadingOverlay />

      <Toaster />

      <DialogsContainer ctx={c} />

      <StatusEditDialog open={showStatusDialog} onClose={handleCloseStatusDialog} />
      <StoryFlagDatalist projectPath={controls?.currentProjectPath ?? null} />
      <EventScriptDatalist projectPath={controls?.currentProjectPath ?? null} />
      <XpScalingDatalist projectPath={controls?.currentProjectPath ?? null} />
      <StepSoundDatalist projectPath={controls?.currentProjectPath ?? null} />
      <ItemRandomizerDatalist projectPath={controls?.currentProjectPath ?? null} />
      <ProcgenRulesDatalist projectPath={controls?.currentProjectPath ?? null} />

      <SessionRecoveryDialog
        isOpen={showRecoveryDialog && hasCrashBackup}
        mapName={crashedMapName}
        crashTime={getCrashTimeFormatted()}
        timeSinceCrash={getTimeSinceCrash()}
        isRecovering={isRecovering}
        error={recoveryError}
        onRecover={handleRecover}
        onDismiss={handleDismiss}
      />

      {tooltip && (
        <div
          className={`custom-tooltip ${tooltip.visible ? 'visible' : ''} ${tooltip.fadeOut ? 'fade-out' : ''}`}
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          {tooltip.content}
        </div>
      )}
    </div>
  );
}
