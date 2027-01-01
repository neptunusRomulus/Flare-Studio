import type { DragEvent } from 'react';
import React, { useState } from 'react';
import Tooltip from '@/components/ui/tooltip';
import { Input } from '@/components/ui/input';
import { FieldHint } from '@/components/ui/field-hint';
import { entityPlacement } from '@/components/entityPlacement';
import { FileText, GripVertical, MapPin } from 'lucide-react';
import ListAddButton from '@/components/ListAddButton';
import ElementContextMenu from '@/components/ElementContextMenu';
import ListItemTooltip from '@/components/ListItemTooltip';
import SidebarDraftCard, { type DraftHeadsUp } from '@/components/SidebarDraftCard';
import { eventScriptRelPath, normalizeEventScriptPath, type EventScriptEntry } from '@/editor/eventScripts';
import { presetInstanceDescription, type PresetInstance } from '@/editor/presetUsage';

type EventEntriesPanelProps = {
  isEventLayer: boolean;
  eventEntries: EventScriptEntry[];
  /** Every event placement across the project (live + saved), grouped under its script. */
  instances: PresetInstance[];
  /** Open an instance's edit window (switching maps when needed). */
  onEditInstance: (instance: PresetInstance) => void;
  draggingEventId: string | null;
  onEditEvent: (scriptPath: string) => void;
  onDuplicateEvent: (scriptPath: string) => void;
  onDeleteEvent: (scriptPath: string) => void;
  onHover: (position: { x: number; y: number }) => void;
  onHoverEnd: () => void;
  onDragStart: (event: DragEvent<HTMLDivElement>, scriptPath: string) => void;
  onDragEnd: () => void;
  /** Creates the scripts/*.txt file; resolves false when it could not be written. */
  onCreateEvent: (name: string) => Promise<boolean>;
};

const SidebarEventEntries = ({
  isEventLayer,
  eventEntries,
  instances,
  onEditInstance,
  draggingEventId,
  onEditEvent,
  onDuplicateEvent,
  onDeleteEvent,
  onHover,
  onHoverEnd,
  onDragStart,
  onDragEnd,
  onCreateEvent,
}: EventEntriesPanelProps) => {
  const armed = React.useSyncExternalStore(entityPlacement.subscribe, entityPlacement.get, entityPlacement.get);
  const [draftName, setDraftName] = useState<string | null>(null);
  const [draftBusy, setDraftBusy] = useState(false);
  const [draftHeadsUp, setDraftHeadsUp] = useState<DraftHeadsUp | null>(null);
  const [query, setQuery] = useState('');

  React.useEffect(() => {
    if (!isEventLayer) setQuery('');
  }, [isEventLayer]);

  const q = query.trim().toLowerCase();
  const visibleEvents = q
    ? eventEntries.filter((event) => event.name.toLowerCase().includes(q))
    : eventEntries;

  const instancesByFile = React.useMemo(() => {
    const byFile = new Map<string, PresetInstance[]>();
    for (const instance of instances) {
      if (instance.kind !== 'event') continue;
      const list = byFile.get(instance.file);
      if (list) list.push(instance);
      else byFile.set(instance.file, [instance]);
    }
    return byFile;
  }, [instances]);

  const openDraft = () => {
    setDraftName('');
    setDraftHeadsUp(null);
  };

  const closeDraft = () => {
    setDraftName(null);
    setDraftHeadsUp(null);
    setDraftBusy(false);
  };

  const submitDraft = async () => {
    if (draftName === null || draftBusy) return;
    const name = draftName.trim();
    if (!name) {
      setDraftHeadsUp({ message: 'Name is required.' });
      return;
    }
    // Compare the path this would write, not just the typed label: two names can
    // normalize to the same scripts/*.txt file.
    const rel = eventScriptRelPath(name).toLowerCase();
    const clash = eventEntries.some(
      (entry) => entry.path.toLowerCase() === rel || entry.name.trim().toLowerCase() === name.toLowerCase(),
    );
    if (clash) {
      setDraftHeadsUp({ message: `An event named "${name}" already exists.` });
      return;
    }
    setDraftBusy(true);
    const created = await onCreateEvent(name);
    setDraftBusy(false);
    if (!created) {
      setDraftHeadsUp({ message: 'Event could not be created. Open a project first.' });
      return;
    }
    closeDraft();
  };

  return (
    <>
      {isEventLayer && (
        <>
          <div className="flex items-center justify-between gap-2 px-1 py-1.5">
            <FieldHint hint="An event is a sequence of steps: what happens. Drag it onto the map, or click the handle and drag an area, to place an instance. Where and when are set on that instance. The same event can also be called from a book, NPC dialogue, or power.">
              <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Events</div>
            </FieldHint>
          </div>
          <div className="flex items-center gap-1.5 px-1 pb-1.5">
            <Input
              width="full"
              className="h-7 text-xs flex-1 min-w-0"
              placeholder="Search..."
              aria-label="Search events"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <ListAddButton label="Add Event" onClick={openDraft} />
          </div>
        </>
      )}
      {isEventLayer && (
        <div className="flex-1 min-h-0 flex flex-col gap-3">
          {eventEntries.length === 0 && draftName === null ? (
            <div className="h-full border border-dashed border-border rounded-md flex items-center justify-center text-sm text-muted-foreground px-4 text-center">
              No events yet. Add one, then drag it onto the map or connect it from a book, dialogue, or power.
            </div>
          ) : (
            <div className="flex flex-col gap-0.5 overflow-y-auto pr-1">
              {draftName !== null && (
                <SidebarDraftCard
                  icon={<FileText className="w-5 h-5 text-muted-foreground" />}
                  value={draftName}
                  onValueChange={(value) => { setDraftName(value); setDraftHeadsUp(null); }}
                  placeholder="Event name"
                  inputAriaLabel="New event name"
                  cancelAriaLabel="Cancel event"
                  createAriaLabel="Create event"
                  busy={draftBusy}
                  headsUp={draftHeadsUp}
                  onCancel={closeDraft}
                  onCreate={() => void submitDraft()}
                  onDismissHeadsUp={() => setDraftHeadsUp(null)}
                />
              )}
              {visibleEvents.length === 0 && draftName === null && (
                <div className="px-2 py-4 text-center text-xs text-muted-foreground">No matching events.</div>
              )}
              {visibleEvents.map((event) => {
                const armedHere = armed?.type === 'event' && armed.script === event.path;
                const eventKey = normalizeEventScriptPath(event.path);
                const childInstances = instancesByFile.get(eventKey) ?? [];
                return (
                  <React.Fragment key={event.path}>
                  <ListItemTooltip item={{ id: event.path, name: event.name }}>
                    <ElementContextMenu
                      elementType="event"
                      onEdit={() => onEditEvent(event.path)}
                      onDuplicate={() => onDuplicateEvent(event.path)}
                      onDelete={() => onDeleteEvent(event.path)}
                    >
                      <div
                        draggable
                        onDragStart={(dragEvent) => onDragStart(dragEvent, event.path)}
                        onDragEnd={onDragEnd}
                        className={`group w-full box-border rounded px-1.5 py-1 hover:bg-background transition-colors cursor-grab active:cursor-grabbing select-none flex items-center gap-1.5 text-xs ${
                          draggingEventId === event.path ? 'opacity-50' : ''
                        }`}
                        onClick={() => onEditEvent(event.path)}
                        onMouseMove={(eventElem) => onHover({ x: eventElem.clientX, y: eventElem.clientY })}
                        onMouseLeave={onHoverEnd}
                      >
                        <span className="flex-1 min-w-0 truncate text-foreground">{event.name}</span>
                        <Tooltip content="Drag to the map, or click then drag an area on the map to place an instance">
                          <div
                            draggable
                            onDragStart={(dragEvent) => {
                              // Keep the handle drag from also starting the row's drag.
                              dragEvent.stopPropagation();
                              onDragStart(dragEvent, event.path);
                            }}
                            onDragEnd={(dragEvent) => {
                              dragEvent.stopPropagation();
                              onDragEnd();
                            }}
                            className={`w-5 h-5 flex items-center justify-center cursor-grab active:cursor-grabbing transition-opacity flex-shrink-0 rounded ${
                              armedHere
                                ? 'opacity-100 text-primary ring-1 ring-primary'
                                : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 text-muted-foreground hover:text-foreground'
                            }`}
                            onClick={(clickEvent) => { clickEvent.stopPropagation(); entityPlacement.toggle({ type: 'event', script: event.path }); }}
                            data-armed={armedHere ? 'true' : undefined}
                          >
                            <GripVertical className="w-3.5 h-3.5" />
                          </div>
                        </Tooltip>
                      </div>
                    </ElementContextMenu>
                  </ListItemTooltip>
                  {childInstances.length > 0 && (
                    <div className="ml-4 pl-2 border-l border-dashed border-border flex flex-col gap-0.5">
                      {childInstances.map((instance) => (
                        <Tooltip key={`${instance.mapFile}:${instance.x},${instance.y}:${instance.name ?? ''}`} content={presetInstanceDescription(instance)}>
                          <button
                            type="button"
                            className="flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-muted-foreground hover:bg-background hover:text-foreground cursor-pointer text-left min-w-0 w-full"
                            onClick={() => onEditInstance(instance)}
                          >
                            <MapPin className="w-3 h-3 shrink-0" />
                            {instance.name && <span className="truncate text-foreground/90">{instance.name}</span>}
                            <span className="truncate">{instance.mapTitle}</span>
                            {instance.detail && <span className="shrink-0 text-[10px] opacity-70">{instance.detail}</span>}
                            {instance.objectId != null && (
                              <span className="shrink-0 text-[10px] opacity-70">Instance {instance.objectId}</span>
                            )}
                            <span className="ml-auto font-mono text-[10px] shrink-0">{instance.x}, {instance.y}</span>
                          </button>
                        </Tooltip>
                      ))}
                    </div>
                  )}
                  </React.Fragment>
                );
              })}
            </div>
          )}
        </div>
      )}
    </>
  );
};

export default SidebarEventEntries;
