import React from 'react';
import SidebarActorEntries from '@/components/SidebarActorEntries';
import type { MapObject } from '@/types';
import type { PresetInstance } from '@/editor/presetUsage';

type Props = {
  isNpcLayer: boolean;
  isEnemyLayer: boolean;
  actorEntries: MapObject[];
  /** Every NPC placement on the live map, including duplicates of one preset. */
  instanceObjects?: MapObject[];
  /** Every npc/enemy placement across the project (live + saved). */
  instances: PresetInstance[];
  /** Open an instance's edit window (switching maps when needed). */
  onEditInstance: (instance: PresetInstance) => void;
  /** Live map enemy instance ids hidden from the grid. */
  hiddenInstanceIds?: Set<number>;
  /** Hide or show a live enemy instance on the grid. */
  onToggleInstanceVisibility?: (instance: PresetInstance) => void;
  /** Center the camera on an instance (opening its map when needed). */
  onFocusInstance?: (instance: PresetInstance) => void;
  draggingNpcId: number | null;
  handleEditObjectPreset: (id: number) => void;
  handleEditEnemyTemplate: (id: number) => void;
  handleDuplicateObject: (id: number) => void;
  handleDeleteObject: (id: number) => void;
  handleNpcDragStart: (e: React.DragEvent, actorId: number) => void;
  handleNpcDragEnd: () => void;
  handleReorderActors: (fromIndex: number, toIndex: number) => void;
  handleOpenActorDialog: (type: 'npc' | 'enemy') => void;
  handleCreateActorShell?: (name: string, type?: 'npc' | 'enemy') => Promise<number | null>;
  projectPath?: string | null;
  mapName?: string;
};

const SidebarActorArea: React.FC<Props> = ({
  isNpcLayer,
  isEnemyLayer,
  actorEntries,
  instanceObjects,
  instances,
  onEditInstance,
  hiddenInstanceIds,
  onToggleInstanceVisibility,
  onFocusInstance,
  draggingNpcId,
  handleEditObjectPreset,
  handleEditEnemyTemplate,
  handleDuplicateObject,
  handleDeleteObject,
  handleNpcDragStart,
  handleNpcDragEnd,
  handleReorderActors,
  handleOpenActorDialog,
  handleCreateActorShell,
  projectPath,
  mapName,
}) => {
  return (
    <SidebarActorEntries
      isNpcLayer={isNpcLayer}
      isEnemyLayer={isEnemyLayer}
      actorEntries={actorEntries}
      instanceObjects={instanceObjects}
      instances={instances}
      onEditInstance={onEditInstance}
      hiddenInstanceIds={hiddenInstanceIds}
      onToggleInstanceVisibility={onToggleInstanceVisibility}
      onFocusInstance={onFocusInstance}
      draggingNpcId={draggingNpcId}
      onEditObjectPreset={handleEditObjectPreset}
      onEditEnemyTemplate={handleEditEnemyTemplate}
      onDuplicateObject={handleDuplicateObject}
      onDeleteObject={handleDeleteObject}
      onDragStart={handleNpcDragStart}
      onDragEnd={handleNpcDragEnd}
      onReorderActors={handleReorderActors}
      onAddNpc={() => handleOpenActorDialog('npc')}
      onAddEnemy={() => handleOpenActorDialog('enemy')}
      onCreateActorShell={handleCreateActorShell}
      projectPath={projectPath}
      mapName={mapName}
    />
  );
};

export default SidebarActorArea;
