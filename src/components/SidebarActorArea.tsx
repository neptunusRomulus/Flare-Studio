import React from 'react';
import SidebarActorEntries from '@/components/SidebarActorEntries';
import type { MapObject } from '@/types';

type Props = {
  isNpcLayer: boolean;
  isEnemyLayer: boolean;
  actorEntries: MapObject[];
  /** Every NPC placement on the live map, including duplicates of one preset. */
  instanceObjects?: MapObject[];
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
