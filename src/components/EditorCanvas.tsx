import React from 'react';
import { entityPlacement } from '@/components/entityPlacement';
import { normalizeTileRect } from '@/components/targetGroups';
import CanvasMapTabs from '@/components/CanvasMapTabs';
import MapInitOverlay from '@/components/MapInitOverlay';
import MapHoverDisplay from '@/components/MapHoverDisplay';
import MapInstanceContextMenu from '@/components/MapInstanceContextMenu';
import NpcDeletePopup from '@/components/NpcDeletePopup';
import NpcHoverTooltip from '@/components/NpcHoverTooltip';
import SelectionInfo from '@/components/SelectionInfo';
import BottomToolbar from '@/components/BottomToolbar';
import {
  CellContextMenu,
  CellContextMenuContent,
  CellContextMenuItem,
  useContextMenu,
} from '@/components/contextMenu';
import { clientToCanvas } from '@/editor/canvasCoords';
import { acceptEventDrop } from '@/hooks/useEventDrag';
import type { TileMapEditor } from '@/editor/TileMapEditor';

type BottomToolbarProps = React.ComponentProps<typeof BottomToolbar>;

type EditorContext = {
  editor: TileMapEditor | null;
  canvasRef: React.RefObject<HTMLCanvasElement>;
  draggingNpcId: number | null;
  setDraggingNpcId: (id: number | null) => void;
  draggingEventId: string | null;
  setDraggingEventId: (id: string | null) => void;
  isEnemyTabActive: boolean;
  mapWidth: number;
  mapHeight: number;
  handlePlaceActorOnMap: (objectId: number, x?: number, y?: number) => void;
  handlePlaceEventOnMap: (scriptPath: string, x: number, y: number, width?: number, height?: number) => void;
  mapInitialized: boolean;
  handleOpenCreateMapDialog: () => void;
  isPreparingNewMap: boolean;
  hoverCoords: { x: number; y: number } | null;
  showActiveGid: boolean;
  debugMode: boolean;
  activeGidValue: string;
  hoverGidValue: string;
  npcDeletePopup: { npcId: number; screenX: number; screenY: number } | null;
  setNpcDeletePopup: (v: { npcId: number; screenX: number; screenY: number } | null) => void;
  handleUnplaceActorFromMap: (objectId: number) => void;
  handleDeleteMapNpcInstance: (objectId: number) => void;
  handleDuplicateMapNpcInstance: (objectId: number) => void;
  projectMaps: string[];
  currentMapName: string;
  handleEditMapInstance: (objectId: number) => void;
  handleDeleteMapInstance: (objectId: number) => void;
  handleCloneMapInstance: (objectId: number) => void;
  handleCloneMapInstanceToMap: (objectId: number, mapFile: string) => void;
  npcHoverTooltip: { x: number; y: number } | null;
  uiHelpers?: {
    showTooltipWithDelay: (text: React.ReactNode, target: HTMLElement) => void;
    hideTooltip: () => void;
    toolbarRef: React.RefObject<HTMLDivElement>;
    canvasRef: React.RefObject<HTMLCanvasElement>;
    tooltip?: unknown;
  };
  stampsState?: unknown;
  hasSelection: boolean;
  selectionCount: number;
  handleFillSelection: () => void;
  handleDeleteSelection: () => void;
  handleClearSelection: () => void;
  isDarkMode: boolean;
  mapTabs?: {
    tabs: Array<{ id: string; name: string; tabType?: 'map' | 'enemy' }>;
    activeTabId: string | null;
    onSwitchTab: (tabId: string) => void;
    onOpenMapSettings: () => void;
    onCloseTab: (tabId: string) => void;
    onCreateNewMap: () => void;
    switchingTabId?: string | null;
    onPrefetchTab?: (tabId: string) => void;
  };
};

type Props = {
  ctx: EditorContext;
  bottomToolbarProps: BottomToolbarProps;
  isDarkMode: boolean;
  /** Floating logo menu; sits at the far left inside the map-tab strip when the strip is showing. */
  appMenu?: React.ReactNode;
  /** Green play control; sits inside the map-tab strip beside the create-map button when tabs show. */
  play?: React.ReactNode;
};

export default function EditorCanvas(props: Props) {
  const { ctx, bottomToolbarProps, isDarkMode, appMenu, play } = props;
  const canvasAreaRef = React.useRef<HTMLDivElement | null>(null);
  const [instanceMenu, setInstanceMenu] = React.useState<{ objectId: number; screenX: number; screenY: number } | null>(null);

  const {
    editor,
    canvasRef,
    draggingNpcId,
    setDraggingNpcId,
    draggingEventId,
    setDraggingEventId,
    isEnemyTabActive,
    mapWidth,
    mapHeight,
    handlePlaceActorOnMap,
    handlePlaceEventOnMap,
    mapInitialized,
    handleOpenCreateMapDialog,
    isPreparingNewMap,
    hoverCoords,
    showActiveGid,
    debugMode,
    activeGidValue,
    hoverGidValue,
    npcDeletePopup,
    setNpcDeletePopup,
    handleUnplaceActorFromMap,
    handleDeleteMapNpcInstance,
    handleDuplicateMapNpcInstance,
    projectMaps,
    currentMapName,
    handleEditMapInstance,
    handleDeleteMapInstance,
    handleCloneMapInstance,
    handleCloneMapInstanceToMap,
    npcHoverTooltip,
    hasSelection,
    selectionCount,
    handleFillSelection,
    handleDeleteSelection,
    handleClearSelection,
    mapTabs,
  } = ctx;

  React.useEffect(() => {
    if (!editor) return;
    editor.setObjectContextMenuCallback((objectId, screenX, screenY) => {
      setInstanceMenu({ objectId, screenX, screenY });
    });
    return () => editor.setObjectContextMenuCallback(null);
  }, [editor]);

  const [cursorScreenPos, setCursorScreenPos] = React.useState<{x: number, y: number} | null>(null);
  const [ctrlCursorTileCoords, setCtrlCursorTileCoords] = React.useState<{x: number, y: number} | null>(null);
  const [isCtrlHeld, setIsCtrlHeld] = React.useState(false);
  const [minimapHoverCoords, setMinimapHoverCoords] = React.useState<{x: number, y: number} | null>(null);
  const [minimapTooltipFadeOut, setMinimapTooltipFadeOut] = React.useState(false);
  const minimapFadeTimeoutRef = React.useRef<number | null>(null);
  const [isSpaceHeld, setIsSpaceHeld] = React.useState(false);
  const [isMinimapPanning, setIsMinimapPanning] = React.useState(false);
  const minimapPanStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const isSpaceHeldRef = React.useRef(false); // Track current Space state in ref to avoid stale closures
  const isMouseDownRef = React.useRef(false); // Track if left mouse button is currently pressed
  const lastCursorPosRef = React.useRef<{ x: number; y: number }>({ x: 0, y: 0 }); // Track last cursor position
  const lastCursorScreenRef = React.useRef<{ x: number; y: number } | null>(null);
  const lastCtrlTileRef = React.useRef<{ x: number; y: number } | null>(null);
  const lastMinimapHoverRef = React.useRef<{ x: number; y: number } | null>(null);
  const editorRef = React.useRef<TileMapEditor | null>(null); // Keep editor ref for key handlers

  React.useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  React.useEffect(() => {
    const handleActiveEventPreview = (e: any) => {
      if (editorRef.current) {
        editorRef.current.setActiveEventPreview(e.detail);
      }
    };
    window.addEventListener('activeEventPreview', handleActiveEventPreview);
    return () => window.removeEventListener('activeEventPreview', handleActiveEventPreview);
  }, []);

  React.useEffect(() => {
    const handleActiveHotspotPreview = (e: any) => {
      if (editorRef.current) {
        editorRef.current.setActiveHotspotPreview(e.detail);
      }
    };
    window.addEventListener('activeHotspotPreview', handleActiveHotspotPreview);
    return () => window.removeEventListener('activeHotspotPreview', handleActiveHotspotPreview);
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey) {
        setIsCtrlHeld(true);
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpaceHeld(true);
        isSpaceHeldRef.current = true;
        
        // If mouse is already being held down, start panning
        if (isMouseDownRef.current && editorRef.current && canvasRef.current) {
          setIsMinimapPanning(true);
          minimapPanStartRef.current = lastCursorPosRef.current;
        }
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'ControlLeft' || e.code === 'ControlRight' || e.code === 'MetaLeft' || e.code === 'MetaRight') {
        setIsCtrlHeld(false);
      }
      if (e.code === 'Space') {
        e.preventDefault();
        setIsSpaceHeld(false);
        isSpaceHeldRef.current = false;
        setIsMinimapPanning(false);
        minimapPanStartRef.current = null;
      }
    };
    const handleBlur = () => {
      setIsCtrlHeld(false);
      setIsSpaceHeld(false);
      setIsMinimapPanning(false);
      minimapPanStartRef.current = null;
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Cleanup minimap fade timeout on unmount
  React.useEffect(() => {
    return () => {
      if (minimapFadeTimeoutRef.current !== null) {
        window.clearTimeout(minimapFadeTimeoutRef.current);
      }
    };
  }, []);

  // Debug state changes
  React.useEffect(() => {
    if (isMinimapPanning) {
    } else if (isSpaceHeld) {
    }
  }, [isSpaceHeld, isMinimapPanning]);

  // Context menu state
  const contextMenu = useContextMenu();

  // Ensure the editor is bound to the current canvas element. React may replace the canvas
  // node during re-renders; call `editorRef.current.updateCanvas` when the DOM node is present so the
  // editor rebinds its mouse events to the live canvas.
  React.useEffect(() => {
    // eslint-disable-next-line react-hooks/exhaustive-deps
    if (!editorRef.current || !canvasRef?.current) return;
    try {
      editorRef.current.updateCanvas(canvasRef.current);
    } catch (e) {
      console.warn('EditorCanvas: failed to update editor canvas reference', e);
    }
  }, [editor, (canvasRef as any)?.current]);

  // Set up cell right-click context menu callback
  React.useEffect(() => {
    const canvasEditor = editorRef.current;
    if (!canvasEditor) {
      return;
    }

    const handleCellRightClick = (cellX: number, cellY: number, screenX: number, screenY: number) => {
      contextMenu.setCellCoords({ x: cellX, y: cellY });
      contextMenu.openAtPosition(screenX, screenY);
    };

    canvasEditor.setCellRightClickCallback(handleCellRightClick);

    return () => {
      canvasEditor.setCellRightClickCallback(null);
    };
  }, [editorRef, contextMenu]);

  const armedEntity = React.useSyncExternalStore(entityPlacement.subscribe, entityPlacement.get, entityPlacement.get);
  const eventAreaStartRef = React.useRef<{ x: number; y: number } | null>(null);
  const tileAtClient = (clientX: number, clientY: number): { x: number; y: number } | null => {
    const canvas = canvasRef.current;
    if (!canvas || !editorRef.current) return null;
    const { x, y } = clientToCanvas(clientX, clientY, canvas);
    const t = editorRef.current.screenToTile(x, y);
    if (!t || t.x < 0 || t.y < 0 || t.x >= mapWidth || t.y >= mapHeight) return null;
    return t;
  };
  React.useEffect(() => {
    if (!armedEntity) return;
    const onKey = (ev: KeyboardEvent) => { if (ev.key === 'Escape') entityPlacement.clear(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [armedEntity]);

  return (
    <div
      ref={canvasAreaRef}
      className="bg-gray-100 flex-1 min-h-0 flex overflow-hidden relative"
      style={armedEntity ? { cursor: 'crosshair' } : undefined}
      onMouseDownCapture={(e) => {
        // Click-to-place from the Entities dock (runs before the editor's own canvas handlers)
        const armed = entityPlacement.get();
        if (!armed || e.button !== 0 || !editorRef.current || !canvasRef.current) return;
        if (e.target !== canvasRef.current) return;
        const tile = tileAtClient(e.clientX, e.clientY);
        e.stopPropagation();
        e.preventDefault();
        if (!tile) return;
        if (armed.type === 'event') {
          eventAreaStartRef.current = tile;
          return;
        }
        handlePlaceActorOnMap(armed.id, tile.x, tile.y);
        entityPlacement.clear();
      }}
      onMouseUpCapture={(e) => {
        const armed = entityPlacement.get();
        const start = eventAreaStartRef.current;
        if (!armed || armed.type !== 'event' || !start || !editorRef.current) return;
        eventAreaStartRef.current = null;
        e.stopPropagation();
        const end = tileAtClient(e.clientX, e.clientY) ?? start;
        const rect = normalizeTileRect(start, end, mapWidth, mapHeight);
        if (armed.type !== 'event') return;
        handlePlaceEventOnMap(armed.script, rect.x, rect.y, rect.width, rect.height);
        entityPlacement.clear();
      }}
      onMouseMove={(e) => {
        lastCursorPosRef.current = { x: e.clientX, y: e.clientY };

        // Tooltip and minimap hover are the only consumer of cursor React state.
        // Avoid a full React render on every pan/paint mousemove.
        if (editorRef.current && canvasRef.current) {
          const { x: canvasX, y: canvasY } = clientToCanvas(e.clientX, e.clientY, canvasRef.current);

          let minimapCellX = -1;
          let minimapCellY = -1;

          const minimapBounds = editorRef.current.getLastMiniMapBounds();
          if (minimapBounds) {
            if (canvasX >= minimapBounds.x && canvasX <= minimapBounds.x + minimapBounds.w &&
                canvasY >= minimapBounds.y && canvasY <= minimapBounds.y + minimapBounds.h) {
              const relX = canvasX - minimapBounds.x;
              const relY = canvasY - minimapBounds.y;
              const minimapZoom = editorRef.current.getMinimapZoom();
              const minimapMode = editorRef.current.getMinimapMode();
              const minimapPan = typeof editorRef.current.getMinimapPan === 'function'
                ? editorRef.current.getMinimapPan()
                : { x: 0, y: 0 };

              let tilePixel = 1;
              let offsetX = 0;
              let offsetY = 0;

              if (minimapMode === 'isometric') {
                const maxTileWidth = Math.floor(minimapBounds.w * 2 / (mapWidth + mapHeight)) || 1;
                const maxTileHeight = Math.floor(minimapBounds.h * 4 / (mapWidth + mapHeight)) || 1;
                tilePixel = Math.max(1, Math.min(maxTileWidth, maxTileHeight)) * minimapZoom;
                offsetX = minimapBounds.w / 2 - (mapWidth - mapHeight) * (tilePixel / 4) + minimapPan.x;
                offsetY = minimapBounds.h / 2 - (mapWidth + mapHeight) * (tilePixel / 8) + minimapPan.y;
              } else {
                const maxTileWidth = Math.floor(minimapBounds.w / mapWidth) || 1;
                const maxTileHeight = Math.floor(minimapBounds.h / mapHeight) || 1;
                tilePixel = Math.max(1, Math.min(maxTileWidth, maxTileHeight)) * minimapZoom;
                const mapPixelWidth = mapWidth * tilePixel;
                const mapPixelHeight = mapHeight * tilePixel;
                offsetX = Math.floor((minimapBounds.w - mapPixelWidth) / 2) + minimapPan.x;
                offsetY = Math.floor((minimapBounds.h - mapPixelHeight) / 2) + minimapPan.y;
              }

              const contentX = relX - offsetX;
              const contentY = relY - offsetY;
              if (minimapMode === 'isometric') {
                minimapCellX = Math.floor((contentX / (tilePixel / 2) + contentY / (tilePixel / 4)) / 2);
                minimapCellY = Math.floor((contentY / (tilePixel / 4) - contentX / (tilePixel / 2)) / 2);
              } else {
                minimapCellX = Math.floor(contentX / tilePixel);
                minimapCellY = Math.floor(contentY / tilePixel);
              }
            }
          }

          // Handle minimap panning when Left Click drag over minimap
          if (isMinimapPanning && !isSpaceHeldRef.current && minimapCellX !== -1 && minimapCellY !== -1) {
             const safeX = Math.max(0, Math.min(mapWidth - 1, minimapCellX));
             const safeY = Math.max(0, Math.min(mapHeight - 1, minimapCellY));
             editorRef.current.panToTile(safeX, safeY);
             return;
          }

          const overMinimapCell = minimapCellX >= 0 && minimapCellX < mapWidth && minimapCellY >= 0 && minimapCellY < mapHeight;
          const showCtrlTooltip = e.ctrlKey === true;

          if (showCtrlTooltip) {
            const tileCoords = editorRef.current.screenToTile(canvasX, canvasY);
            const prev = lastCtrlTileRef.current;
            const changed = !tileCoords ? prev !== null : (!prev || prev.x !== tileCoords.x || prev.y !== tileCoords.y);
            if (changed) {
              lastCtrlTileRef.current = tileCoords;
              setCtrlCursorTileCoords(tileCoords);
            }
          } else if (lastCtrlTileRef.current !== null) {
            lastCtrlTileRef.current = null;
            setCtrlCursorTileCoords(null);
          }

          // Skip minimap hover updates when Space is held (panning mode)
          if (isSpaceHeldRef.current) {
            if (lastMinimapHoverRef.current !== null) {
              lastMinimapHoverRef.current = null;
              setMinimapHoverCoords(null);
              editorRef.current.setMinimapHoverCoords(null);
            }
            return;
          }

          if (overMinimapCell) {
            const prevHover = lastMinimapHoverRef.current;
            if (!prevHover || prevHover.x !== minimapCellX || prevHover.y !== minimapCellY) {
              const newCoords = { x: minimapCellX, y: minimapCellY };
              lastMinimapHoverRef.current = newCoords;
              setMinimapHoverCoords(newCoords);
              setMinimapTooltipFadeOut(false);
              editorRef.current.setMinimapHoverCoords(newCoords);
            }
            if (minimapFadeTimeoutRef.current !== null) {
              window.clearTimeout(minimapFadeTimeoutRef.current);
              minimapFadeTimeoutRef.current = null;
            }
          } else if (lastMinimapHoverRef.current !== null) {
            lastMinimapHoverRef.current = null;
            setMinimapHoverCoords(null);
            editorRef.current.setMinimapHoverCoords(null);
          }

          // Cursor state is only used by the Ctrl tooltip and minimap tooltip.
          if (showCtrlTooltip || overMinimapCell) {
            const prevPos = lastCursorScreenRef.current;
            if (!prevPos || prevPos.x !== e.clientX || prevPos.y !== e.clientY) {
              const next = { x: e.clientX, y: e.clientY };
              lastCursorScreenRef.current = next;
              setCursorScreenPos(next);
            }
          }
        }
      }}
      onMouseDown={(e) => {
        if (e.button === 0) {
          isMouseDownRef.current = true;
          lastCursorPosRef.current = { x: e.clientX, y: e.clientY };
          
          // Try to start panning if clicking on minimap
          if (editorRef.current && canvasRef.current) {
            const { x: canvasX, y: canvasY } = clientToCanvas(e.clientX, e.clientY, canvasRef.current);
            const minimapBounds = editorRef.current.getLastMiniMapBounds();
            
            if (minimapBounds && 
                canvasX >= minimapBounds.x && canvasX <= minimapBounds.x + minimapBounds.w &&
                canvasY >= minimapBounds.y && canvasY <= minimapBounds.y + minimapBounds.h) {
              if (isSpaceHeldRef.current) {
                // If space is held, let TileMapEditor handle the minimap internals panning
                return;
              }
              // If we clicked on the top-left resize handle, let `TileMapEditor` handle it
              if (editorRef.current.getIsResizingMinimap && editorRef.current.getIsResizingMinimap()) {
                return;
              }
              
              setIsMinimapPanning(true);
              minimapPanStartRef.current = { x: e.clientX, y: e.clientY };
              
              // We also want to PAN immediately to where the user clicked!
              // Since minimapHoverCoords are kept up to date by onMouseMove before click, 
              // we can just use the currently hovered cell to pan there immediately.
              const hoverCoords = editorRef.current.getMinimapHoverCoords();
              if (hoverCoords) {
                editorRef.current.panToTile(hoverCoords.x, hoverCoords.y);
              }
              
              e.preventDefault();
              e.stopPropagation();
            }
          }
        }
      }}
      onMouseUp={(e) => {
        if (e.button === 0) {
          isMouseDownRef.current = false;
          if (isMinimapPanning) {
            setIsMinimapPanning(false);
            minimapPanStartRef.current = null;
          }
        }
      }}
      onDragOver={(e) => {
        if (editor && canvasRef.current) {
          const { x: canvasX, y: canvasY } = clientToCanvas(e.clientX, e.clientY, canvasRef.current);

          const canvasEditor = editorRef.current;
          if (draggingNpcId) {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            canvasEditor?.setNpcDragHover(canvasX, canvasY);
          } else if (draggingEventId) {
            e.preventDefault();
            acceptEventDrop(e.dataTransfer);
            canvasEditor?.setEventDragHover(canvasX, canvasY);
          }
        }
      }}
      onMouseLeave={() => {
        lastCursorScreenRef.current = null;
        lastCtrlTileRef.current = null;
        setCursorScreenPos(null);
        setCtrlCursorTileCoords(null);
        
        // Fade out minimap tooltip
        setMinimapTooltipFadeOut(true);
        if (minimapFadeTimeoutRef.current !== null) {
          window.clearTimeout(minimapFadeTimeoutRef.current);
        }
        minimapFadeTimeoutRef.current = window.setTimeout(() => {
          lastMinimapHoverRef.current = null;
          setMinimapHoverCoords(null);
          if (editorRef.current) {
            editorRef.current.setMinimapHoverCoords(null);
          }
          setMinimapTooltipFadeOut(false);
          minimapFadeTimeoutRef.current = null;
        }, 300); // Match fade animation duration
      }}
      onDragLeave={() => {
        lastCursorScreenRef.current = null;
        lastCtrlTileRef.current = null;
        setCursorScreenPos(null);
        setCtrlCursorTileCoords(null);
        if (draggingNpcId && editorRef.current) editorRef.current.clearNpcDragHover();
        if (draggingEventId && editorRef.current) editorRef.current.clearEventDragHover();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const canvas = canvasRef.current;
        if (!canvas || !editorRef.current) return;

        // Handle NPC drop
        const npcIdStr = e.dataTransfer.getData('npc-id');
        if (npcIdStr) {
          const npcId = parseInt(npcIdStr, 10);
          if (!isNaN(npcId)) {
            const { x: canvasX, y: canvasY } = clientToCanvas(e.clientX, e.clientY, canvas);
            const mapCoords = editorRef.current.screenToTile(canvasX, canvasY);
            if (mapCoords && mapCoords.x >= 0 && mapCoords.x < mapWidth && mapCoords.y >= 0 && mapCoords.y < mapHeight) {
              handlePlaceActorOnMap(npcId, mapCoords.x, mapCoords.y);
            }
          }
          editorRef.current.clearNpcDragHover();
          setDraggingNpcId(null);
          return;
        }

        // Handle Event drop: catalog script path becomes a new map instance
        const eventScript = e.dataTransfer.getData('event-script') || e.dataTransfer.getData('event-id');
        if (eventScript && eventScript.includes('/')) {
          const { x: canvasX, y: canvasY } = clientToCanvas(e.clientX, e.clientY, canvas);
          const mapCoords = editorRef.current.screenToTile(canvasX, canvasY);
          if (mapCoords && mapCoords.x >= 0 && mapCoords.x < mapWidth && mapCoords.y >= 0 && mapCoords.y < mapHeight) {
            handlePlaceEventOnMap(eventScript, mapCoords.x, mapCoords.y);
          }
          editorRef.current.clearEventDragHover();
          setDraggingEventId(null);
        }
      }}
    >
      {mapInitialized && mapTabs ? (
        <CanvasMapTabs
          tabs={mapTabs.tabs}
          activeTabId={mapTabs.activeTabId}
          onSwitchTab={mapTabs.onSwitchTab}
          onOpenMapSettings={mapTabs.onOpenMapSettings}
          onCloseTab={mapTabs.onCloseTab}
          onCreateNewMap={mapTabs.onCreateNewMap}
          switchingTabId={mapTabs.switchingTabId}
          onPrefetchTab={mapTabs.onPrefetchTab}
          appMenu={appMenu}
          play={play}
        />
      ) : null}


      {mapTabs?.switchingTabId ? (() => {
        const switching = mapTabs.tabs.find((tab) => tab.id === mapTabs.switchingTabId);
        return (
          <div className="pointer-events-auto absolute inset-0 z-10 flex cursor-wait items-center justify-center bg-background/10" aria-busy="true">
            <div className="flex items-center gap-2 rounded-md bg-background/85 px-3 py-1.5 text-xs text-foreground shadow-sm">
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
              Loading {switching?.name ?? 'map'}…
            </div>
          </div>
        );
      })() : null}

      <canvas
        ref={canvasRef}
        id="mapCanvas"
        className="tile-canvas flex-1 canvas-fade"
      />

      {/* Inner stroke as a separate overlay: the canvas is resized and composited on every
          dock resize, and an outline on it drops out or fades on the left edge. */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 z-[5] ring-inset ${draggingNpcId || draggingEventId || armedEntity ? 'ring-2 ring-orange-500' : 'ring-1 ring-orange-600 dark:ring-orange-400'}`}
      />

      <MapInitOverlay mapInitialized={mapInitialized} handleOpenCreateMapDialog={handleOpenCreateMapDialog} isPreparingNewMap={isPreparingNewMap} />

      <MapHoverDisplay hoverCoords={hoverCoords} showActiveGid={showActiveGid} activeGidValue={activeGidValue} hoverGidValue={hoverGidValue} isEnemyTabActive={isEnemyTabActive}
        debugMode={debugMode}
        left={16} />

      <NpcDeletePopup npcDeletePopup={npcDeletePopup} onConfirm={handleDeleteMapNpcInstance} onDuplicate={handleDuplicateMapNpcInstance} onCancel={() => setNpcDeletePopup(null)} />

      <NpcHoverTooltip npcHoverTooltip={npcHoverTooltip} />

      <SelectionInfo
        editor={editor}
        canvasRef={canvasRef}
        containerRef={canvasAreaRef}
        hasSelection={hasSelection}
        selectionCount={selectionCount}
        handleFillSelection={handleFillSelection}
        handleDeleteSelection={handleDeleteSelection}
        handleClearSelection={handleClearSelection}
      />

      {contextMenu.isOpen && contextMenu.cellCoords && contextMenu.position ? (
        <div
          className="fixed z-[100] px-2 py-1 bg-black/90 text-white text-xs rounded shadow-lg pointer-events-none flex items-center gap-1.5"
          style={{ left: contextMenu.position.x + 12, top: contextMenu.position.y - 30 }}
        >
          <span>{contextMenu.cellCoords.x}, {contextMenu.cellCoords.y}</span>
        </div>
      ) : isCtrlHeld && cursorScreenPos && ctrlCursorTileCoords ? (
         <div
           className="fixed z-[100] px-2 py-1 bg-black/90 text-white text-xs rounded shadow-lg pointer-events-none flex items-center gap-1.5"
           style={{ left: cursorScreenPos.x + 12, top: cursorScreenPos.y - 30 }}
         >
           <span>{`${ctrlCursorTileCoords.x}, ${ctrlCursorTileCoords.y}`}</span>
         </div>
      ) : null}

      {minimapHoverCoords ? (
        <div
          className={`fixed z-[100] px-2 py-1 bg-black/90 text-white text-xs rounded shadow-lg pointer-events-none flex items-center gap-1.5 transition-opacity duration-300 ${minimapTooltipFadeOut ? 'opacity-0' : 'opacity-100'}`}
          style={{ 
            left: (cursorScreenPos?.x ?? 0) + 12, 
            top: (cursorScreenPos?.y ?? 0) - 30 
          }}
        >
          <span>{`${minimapHoverCoords.x}, ${minimapHoverCoords.y}`}</span>
        </div>
      ) : null}

      <MapInstanceContextMenu
        open={instanceMenu != null}
        x={instanceMenu?.screenX ?? 0}
        y={instanceMenu?.screenY ?? 0}
        object={instanceMenu ? (editor?.getMapObjects().find((obj) => obj.id === instanceMenu.objectId) ?? null) : null}
        maps={projectMaps}
        currentMapName={currentMapName}
        onClose={() => setInstanceMenu(null)}
        onEdit={handleEditMapInstance}
        onCloneHere={handleCloneMapInstance}
        onCloneToMap={handleCloneMapInstanceToMap}
        onDelete={handleDeleteMapInstance}
      />

      <CellContextMenu
        isOpen={contextMenu.isOpen}
        position={contextMenu.position}
        onClose={contextMenu.close}
        isDarkMode={isDarkMode}
      >
        <CellContextMenuContent>
          <CellContextMenuItem
            label="Item 1"
            onClick={() => {
              console.log('Context menu item 1 clicked at', contextMenu.cellCoords);
              contextMenu.close();
            }}
          />
          <CellContextMenuItem
            label="Item 2"
            onClick={() => {
              console.log('Context menu item 2 clicked at', contextMenu.cellCoords);
              contextMenu.close();
            }}
          />
        </CellContextMenuContent>
      </CellContextMenu>

          <BottomToolbar {...bottomToolbarProps} />
    </div>
  );
}
