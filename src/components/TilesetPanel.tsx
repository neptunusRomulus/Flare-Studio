import React from 'react';
import type { LayerVisibilityControls } from '@/components/MapTargetSwitch';
import TilesetPalette from '@/components/TilesetPalette';
import BrushToolbar from '@/components/BrushToolbar';
import MapLayersControl from '@/components/MapLayersControl';
import type { TileLayer } from '@/types';
import type { TileMapEditor } from '@/editor/TileMapEditor';

import useTileset from '@/hooks/useTileset';

type Props = {
  editor: TileMapEditor | null;
  activeLayer: TileLayer | null;
  tabTick: number;
  setTabTick: React.Dispatch<React.SetStateAction<number>>;
  brushTool: 'none' | 'move' | 'merge' | 'separate' | 'remove';
  isCollisionLayer: boolean;
  fitToWidth?: boolean;
  mapLayers?: TileLayer[];
  layerVisibility?: LayerVisibilityControls;
  onSelectLayer?: (id: number) => void;
  onAddLayer?: (type: string) => boolean | void;
  onDeleteLayer?: (id: number) => boolean | void;
  onRenameLayer?: (id: number, newType: string) => boolean | void;
  onMoveLayer?: (id: number, direction: -1 | 1) => boolean | void;
  _brushToolbarExpanded?: boolean;
  _showBrushToolbarTemporarily?: () => void;
  _setBrushToolbarNode?: (n: HTMLDivElement | null) => void;
  handleFileUpload?: (event: React.ChangeEvent<HTMLInputElement>, type: 'tileset' | 'layerTileset') => void;
  handleToggleBrushTool: (tool: 'move' | 'merge' | 'separate' | 'remove') => void;
  handleDeleteActiveTab?: () => void;
  toast: typeof import('@/hooks/use-toast').toast;
  handleOpenActorDialog: (type: 'npc' | 'enemy') => void;
  stampsState?: unknown;
  currentProjectPath?: string | null;
  onShowImportReview?: (data: {
    tilesetFileName: string;
    detectedAssets: Array<{
      gid: number;
      sourceX: number;
      sourceY: number;
      width: number;
      height: number;
      confidence?: number;
    }>;
  }) => void;
};

const TilesetPanel: React.FC<Props> = ({
  editor,
  activeLayer,
  tabTick,
  setTabTick,
  brushTool,
  isCollisionLayer,
  fitToWidth,
  mapLayers,
  layerVisibility,
  onSelectLayer,
  onAddLayer,
  onDeleteLayer,
  onRenameLayer,
  onMoveLayer,
  _brushToolbarExpanded,
  _showBrushToolbarTemporarily,
  _setBrushToolbarNode,
  handleFileUpload: propHandleFileUpload,
  handleToggleBrushTool,
  handleDeleteActiveTab: propHandleDeleteActiveTab,
  toast,
  handleOpenActorDialog,
  stampsState,
  currentProjectPath,
  onShowImportReview
}) => {
  const tileset = useTileset(editor, activeLayer, setTabTick);

  const handleFileUpload = propHandleFileUpload ?? tileset.handleFileUpload;
  const handleDeleteActiveTab = propHandleDeleteActiveTab ?? (() => { void tileset.deleteActiveTab(); });

  return (
    <>
      <MapLayersControl
        layers={mapLayers ?? []}
        activeLayerId={activeLayer?.id ?? null}
        onSelectLayer={onSelectLayer}
        onAddLayer={onAddLayer}
        onDeleteLayer={onDeleteLayer}
        onRenameLayer={onRenameLayer}
        onMoveLayer={onMoveLayer}
        onToggleVisibility={layerVisibility?.onToggleVisibility}
      />

      <TilesetPalette editor={editor} activeLayer={activeLayer} tabTick={tabTick} setTabTick={setTabTick} brushTool={brushTool} stampsState={stampsState} fitToWidth={fitToWidth} />

      <BrushToolbar
        editor={editor}
        activeLayer={activeLayer}
        isCollisionLayer={isCollisionLayer}
        brushTool={brushTool}
        setTabTick={setTabTick}
        onOpenActorDialog={handleOpenActorDialog}
        onFileUpload={handleFileUpload}
        onToggleBrushTool={handleToggleBrushTool}
        onDeleteActiveTab={handleDeleteActiveTab}
        toast={toast}
        currentProjectPath={currentProjectPath}
        onShowImportReview={onShowImportReview}
      />
    </>
  );
};

export default TilesetPanel;
