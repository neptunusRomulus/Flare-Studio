import React from 'react';
import SidebarEventEntries from '@/components/SidebarEventEntries';
import type { EventScriptEntry } from '@/editor/eventScripts';
import type { PresetInstance } from '@/editor/presetUsage';

type Props = {
  isEventLayer: boolean;
  eventEntries: EventScriptEntry[];
  /** Every event placement across the project (live + saved). */
  instances: PresetInstance[];
  /** Open an instance's edit window (switching maps when needed). */
  onEditInstance: (instance: PresetInstance) => void;
  draggingEventId: string | null;
  handleEditEvent: (scriptPath: string) => void;
  handleDuplicateEvent: (scriptPath: string) => void;
  handleDeleteEvent: (scriptPath: string) => void;
  setEventHoverTooltip: (p: { x: number; y: number } | null) => void;
  handleEventDragStart: (e: React.DragEvent, scriptPath: string) => void;
  handleEventDragEnd: () => void;
  handleCreateEvent: (name: string) => Promise<boolean>;
};

const SidebarEventArea: React.FC<Props> = ({
  isEventLayer,
  eventEntries,
  instances,
  onEditInstance,
  draggingEventId,
  handleEditEvent,
  handleDuplicateEvent,
  handleDeleteEvent,
  setEventHoverTooltip,
  handleEventDragStart,
  handleEventDragEnd,
  handleCreateEvent
}) => {
  return (
    <SidebarEventEntries
      isEventLayer={isEventLayer}
      eventEntries={eventEntries}
      instances={instances}
      onEditInstance={onEditInstance}
      draggingEventId={draggingEventId}
      onEditEvent={handleEditEvent}
      onDuplicateEvent={handleDuplicateEvent}
      onDeleteEvent={handleDeleteEvent}
      onHover={() => {}}
      onHoverEnd={() => setEventHoverTooltip(null)}
      onDragStart={handleEventDragStart}
      onDragEnd={handleEventDragEnd}
      onCreateEvent={handleCreateEvent}
    />
  );
};

export default SidebarEventArea;
