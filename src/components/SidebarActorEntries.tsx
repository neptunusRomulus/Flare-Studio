import type { DragEvent } from 'react';
import React, { useEffect, useState } from 'react';
import NpcAssetThumb from '@/components/NpcAssetThumb';
import { npcListThumbPath, resolveNpcPreviewPaths } from '@/flare/npcPreviewPaths';
import Tooltip from '@/components/ui/tooltip';
import { Input } from '@/components/ui/input';
import { entityPlacement } from '@/components/entityPlacement';
import { AlertTriangle, Eye, EyeOff, GripVertical, MapPin, Skull, User } from 'lucide-react';
import ListAddButton from '@/components/ListAddButton';
import type { MapObject } from '@/types';
import { propertyRecord, propertyText } from '@/editor/propertyText';
import { ENEMY_ROLE_META_LOOKUP, NPC_ROLE_META_LOOKUP } from '@/editor/actorRoles';
import { checkActorDraftName } from '@/editor/npcDraft';
import { npcFileForActor } from '@/editor/npcInstances';
import { enemyPresetIdentity } from '@/editor/actorPresetIdentity';
import { displayActorName } from '@/editor/actorNaming';
import ElementContextMenu from '@/components/ElementContextMenu';
import ListItemTooltip from '@/components/ListItemTooltip';
import useListReorder from '@/hooks/useListReorder';
import SidebarDraftCard from '@/components/SidebarDraftCard';
import { LIVE_MAP_FILE, presetInstanceDescription, type PresetInstance } from '@/editor/presetUsage';
import { enemyRequiredIssues, enemyRequiredMessage, enemyRequiredSummary, type EnemyRequirementIssue } from '@/editor/enemyReadiness';
import { loadEnemyDefinitionFiles, propertiesFromEnemyFile, resolveEnemyDefinitionText } from '@/utils/enemyFileHydrate';

type ActorEntriesPanelProps = {
  isNpcLayer: boolean;
  isEnemyLayer: boolean;
  actorEntries: MapObject[];
  /** All NPC placements; kept for the live-map instance list. */
  instanceObjects?: MapObject[];
  /** Every npc/enemy placement across the project (live + saved), grouped under its preset. */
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
  onEditObjectPreset: (actorId: number) => void;
  onEditEnemyTemplate: (actorId: number) => void;
  onDuplicateObject: (actorId: number) => void;
  onDeleteObject: (actorId: number) => void;
  onDragStart: (event: DragEvent<HTMLDivElement>, actorId: number) => void;
  onDragEnd: () => void;
  onReorderActors: (fromIndex: number, toIndex: number) => void;
  onAddNpc: () => void;
  onAddEnemy: () => void;
  /** Creates an NPC from the inline draft row and returns its id (null on failure). */
  onCreateActorShell?: (name: string, type?: 'npc' | 'enemy') => Promise<number | null>;
  /** Project root, needed to resolve thumbnails. */
  projectPath?: string | null;
  /** Current map name. */
  mapName?: string;
};

export function NpcListThumb({ actor, projectPath }: { actor: MapObject; projectPath?: string | null }) {
  const [imagePath, setImagePath] = useState<string | null>(null);
  const props = propertyRecord(actor.properties);
  const portraitPath = propertyText(props.portraitPath);

  useEffect(() => {
    let cancelled = false;
    void resolveNpcPreviewPaths({ portraitPath, projectPath }).then((preview) => {
      if (!cancelled) setImagePath(npcListThumbPath(preview));
    });
    return () => { cancelled = true; };
  }, [portraitPath, projectPath]);

  if (!imagePath) {
    return actor.type === 'enemy'
      ? <Skull className="w-5 h-5 text-muted-foreground" aria-hidden="true" />
      : <User className="w-5 h-5 text-muted-foreground" aria-hidden="true" />;
  }
  return <NpcAssetThumb imagePath={imagePath} alt={displayActorName(actor)} className="h-full w-full" />;
}

const SidebarActorEntries = ({
  isNpcLayer,
  isEnemyLayer,
  actorEntries,
  instances,
  onEditInstance,
  hiddenInstanceIds,
  onToggleInstanceVisibility,
  onFocusInstance,
  draggingNpcId,
  onEditObjectPreset,
  onEditEnemyTemplate,
  onDuplicateObject,
  onDeleteObject,
  onDragStart,
  onDragEnd,
  onReorderActors,
  onAddNpc,
  onAddEnemy,
  onCreateActorShell,
  projectPath,
}: ActorEntriesPanelProps) => {
  const armed = React.useSyncExternalStore(entityPlacement.subscribe, entityPlacement.get, entityPlacement.get);
  const { getItemDropProps, startReorder, endReorder, reorderClass } = useListReorder(
    actorEntries,
    (a) => a.id,
    onReorderActors,
  );

  const activeKind: 'npc' | 'enemy' = isEnemyLayer ? 'enemy' : 'npc';
  const instancesByFile = React.useMemo(() => {
    const byFile = new Map<string, PresetInstance[]>();
    for (const instance of instances) {
      if (instance.kind !== activeKind) continue;
      const list = byFile.get(instance.file);
      if (list) list.push(instance);
      else byFile.set(instance.file, [instance]);
    }
    return byFile;
  }, [instances, activeKind]);

  const actorKey = (actor: MapObject) =>
    activeKind === 'enemy' ? enemyPresetIdentity(actor) : npcFileForActor(actor);

  // A placed enemy's map record does not carry its definition's appearance or
  // stats. Read each preset's definition file so a valid shared enemy is not
  // blocked just because its placement has not been hydrated into the editor.
  const [definitionIssues, setDefinitionIssues] = useState<Record<number, EnemyRequirementIssue[]>>({});
  useEffect(() => {
    if (!isEnemyLayer || !projectPath || !window.electronAPI?.readDir || !window.electronAPI?.readFile) {
      setDefinitionIssues({});
      return;
    }
    let cancelled = false;
    void (async () => {
      const next: Record<number, EnemyRequirementIssue[]> = {};
      const definitionFiles = await loadEnemyDefinitionFiles(projectPath);
      await Promise.all(actorEntries.map(async (actor) => {
        if (actor.type !== 'enemy') return;
        const text = resolveEnemyDefinitionText(actor, definitionFiles);
        if (text) {
          const fileProps = propertiesFromEnemyFile(text);
          next[actor.id] = enemyRequiredIssues({
            ...actor,
            properties: { ...(actor.properties || {}), ...fileProps },
          });
        }
      }));
      if (!cancelled) setDefinitionIssues(next);
    })();
    return () => { cancelled = true; };
  }, [actorEntries, isEnemyLayer, projectPath]);

  // "+" opens a draft row instead of a dialog: name first, roles later in the editor.
  const [draftName, setDraftName] = React.useState<string | null>(null);
  const [draftBusy, setDraftBusy] = React.useState(false);
  const [draftHeadsUp, setDraftHeadsUp] = React.useState<null | { message: string; confirmLabel?: string }>(null);
  const [query, setQuery] = React.useState('');

  const q = query.trim().toLowerCase();
  const visibleActors = actorEntries
    .map((actor, index) => ({ actor, index }))
    .filter(({ actor }) => !q || displayActorName(actor).toLowerCase().includes(q));

  const openDraft = (type: 'npc' | 'enemy') => {
    // No shell creator wired (e.g. another host): keep the old add dialog.
    if (!onCreateActorShell) {
      if (type === 'enemy') onAddEnemy();
      else onAddNpc();
      return;
    }
    setDraftName('');
    setDraftHeadsUp(null);
  };

  const closeDraft = () => {
    setDraftName(null);
    setDraftHeadsUp(null);
    setDraftBusy(false);
  };

  // Leaving the NPC or enemy rail discards a half-typed draft.
  React.useEffect(() => {
    setDraftName(null);
    setDraftHeadsUp(null);
    setDraftBusy(false);
    setQuery('');
  }, [isNpcLayer, isEnemyLayer]);

  const draftType: 'npc' | 'enemy' = isEnemyLayer ? 'enemy' : 'npc';
  const draftLabel = draftType === 'enemy' ? 'enemy' : 'NPC';

  const submitDraft = async (force = false) => {
    if (draftName === null || draftBusy) return;
    const check = checkActorDraftName(draftName, actorEntries.map((actor) => actor.name || ''), force, draftLabel);
    if (!check.ok) {
      setDraftHeadsUp({ message: check.message, confirmLabel: check.needsConfirm ? 'Create anyway' : undefined });
      return;
    }
    if (!onCreateActorShell) {
      setDraftHeadsUp({ message: `${draftType === 'enemy' ? 'Enemy' : 'NPC'} could not be created here.` });
      return;
    }
    setDraftBusy(true);
    const id = await onCreateActorShell(check.name, draftType);
    setDraftBusy(false);
    if (id === null) {
      setDraftHeadsUp({ message: `${draftType === 'enemy' ? 'Enemy' : 'NPC'} could not be created. Place a map first.` });
      return;
    }
    closeDraft();
  };

  return (
  <>
    {isNpcLayer && (
      <>
        <div className="flex items-center justify-between gap-2 px-1 py-1.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">NPCs</div>
        </div>
        <div className="flex items-center gap-1.5 px-1 pb-1.5">
          <Input
            width="full"
            className="h-7 text-xs flex-1 min-w-0"
            placeholder="Search..."
            aria-label="Search NPCs"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ListAddButton label="Add NPC" onClick={() => openDraft('npc')} />
        </div>
      </>
    )}
    {isEnemyLayer && (
      <>
        <div className="flex items-center justify-between gap-2 px-1 py-1.5">
          <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Enemies</div>
        </div>
        <div className="flex items-center gap-1.5 px-1 pb-1.5">
          <Input
            width="full"
            className="h-7 text-xs flex-1 min-w-0"
            placeholder="Search..."
            aria-label="Search enemies"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
          <ListAddButton label="Add Enemy" onClick={() => openDraft('enemy')} />
        </div>
      </>
    )}
    {(isNpcLayer || isEnemyLayer) && (
      <div className="flex-1 min-h-0 flex flex-col gap-3">
        {actorEntries.length === 0 && draftName === null ? (
          <div className="h-full border border-dashed border-border rounded-md flex items-center justify-center text-sm text-muted-foreground px-4 text-center">
            {isNpcLayer ? 'No NPCs added yet. Use the Add control to create your first NPC.' : 'No enemies added yet. Use the Add control to create your first enemy.'}
          </div>
        ) : (
          <div className="flex flex-col gap-0.5 overflow-y-auto pr-1">
            {draftName !== null && (
              <SidebarDraftCard
                icon={draftType === 'enemy'
                  ? <Skull className="w-5 h-5 text-muted-foreground" />
                  : <User className="w-5 h-5 text-muted-foreground" />}
                value={draftName}
                onValueChange={(value) => { setDraftName(value); setDraftHeadsUp(null); }}
                placeholder={`${draftType === 'enemy' ? 'Enemy' : 'NPC'} name`}
                inputAriaLabel={`New ${draftLabel} name`}
                cancelAriaLabel={`Cancel ${draftLabel}`}
                createAriaLabel={`Create ${draftLabel}`}
                busy={draftBusy}
                headsUp={draftHeadsUp}
                onCancel={closeDraft}
                onCreate={() => void submitDraft()}
                onDismissHeadsUp={() => setDraftHeadsUp(null)}
                onConfirmHeadsUp={() => { setDraftHeadsUp(null); void submitDraft(true); }}
              />
            )}
            {visibleActors.length === 0 && draftName === null && (
              <div className="px-2 py-4 text-center text-xs text-muted-foreground">
                No matching {isNpcLayer ? 'NPCs' : 'enemies'}.
              </div>
            )}
            {visibleActors.map(({ actor, index }) => {
              const isTalker = actor.properties?.talker === 'true' || actor.properties?.talker === '1';
              const isVendor = actor.properties?.vendor === 'true' || actor.properties?.vendor === '1';
              const isQuestGiver = actor.properties?.questGiver === 'true' || actor.properties?.questGiver === '1';
              const hasNpcRole = isTalker || isVendor || isQuestGiver;
              const enemyRoles = {
                melee: actor.properties?.melee === 'true' || actor.properties?.melee === '1',
                ranged: actor.properties?.ranged === 'true' || actor.properties?.ranged === '1',
                caster: actor.properties?.caster === 'true' || actor.properties?.caster === '1',
                summoner: actor.properties?.summoner === 'true' || actor.properties?.summoner === '1',
                boss: actor.properties?.boss === 'true' || actor.properties?.boss === '1',
                passive: actor.properties?.passive === 'true' || actor.properties?.passive === '1',
                stationary: actor.properties?.stationary === 'true' || actor.properties?.stationary === '1'
              };
              const hasEnemyRole = Object.values(enemyRoles).some(Boolean);
              const isPlacedOnMap = actor.x >= 0 && actor.y >= 0;
              const label = displayActorName(actor);
              const childInstances = instancesByFile.get(actorKey(actor)) ?? [];
              const armedHere = armed != null && armed.type !== 'event' && armed.id === actor.id;
              const enemyIssues = isEnemyLayer ? (definitionIssues[actor.id] ?? enemyRequiredIssues(actor)) : [];
              const missingEnemyRequirements = enemyIssues.length > 0;
              const roleSummary = isEnemyLayer
                ? (hasEnemyRole
                    ? [
                        enemyRoles.melee && ENEMY_ROLE_META_LOOKUP.isMelee.label,
                        enemyRoles.ranged && ENEMY_ROLE_META_LOOKUP.isRanged.label,
                        enemyRoles.caster && ENEMY_ROLE_META_LOOKUP.isCaster.label,
                        enemyRoles.summoner && ENEMY_ROLE_META_LOOKUP.isSummoner.label,
                        enemyRoles.boss && ENEMY_ROLE_META_LOOKUP.isBoss.label,
                        enemyRoles.passive && ENEMY_ROLE_META_LOOKUP.isPassive.label,
                        enemyRoles.stationary && ENEMY_ROLE_META_LOOKUP.isStationary.label,
                      ].filter(Boolean).join(' · ')
                    : 'Unassigned')
                : (hasNpcRole
                    ? [
                        isTalker && NPC_ROLE_META_LOOKUP.isTalker.label,
                        isVendor && NPC_ROLE_META_LOOKUP.isVendor.label,
                        isQuestGiver && NPC_ROLE_META_LOOKUP.isQuestGiver.label,
                      ].filter(Boolean).join(' · ')
                    : 'Static');

              return (
                <React.Fragment key={actor.id}>
                <ListItemTooltip item={{ id: actor.id, name: label, description: roleSummary }}>
                <ElementContextMenu
                  elementType={isNpcLayer ? 'npc' : 'enemy'}
                  onEdit={() => isEnemyLayer ? onEditEnemyTemplate(actor.id) : onEditObjectPreset(actor.id)}
                  onDuplicate={() => onDuplicateObject(actor.id)}
                  onDelete={() => onDeleteObject(actor.id)}
                >
                <div
                  draggable={!missingEnemyRequirements}
                  onDragStart={(event: React.DragEvent<HTMLDivElement>) => {
                    if (missingEnemyRequirements) {
                      event.preventDefault();
                      return;
                    }
                    event.dataTransfer.effectAllowed = 'move';
                    onDragStart(event, actor.id);
                  }}
                  onDragEnd={onDragEnd}
                  {...getItemDropProps(index)}
                  className={`group w-full box-border rounded px-1.5 py-1 hover:bg-background transition-colors cursor-grab active:cursor-grabbing select-none flex items-center gap-1.5 text-xs ${
                    isPlacedOnMap ? 'text-foreground' : 'text-muted-foreground'
                  } ${draggingNpcId === actor.id ? 'opacity-50' : ''} ${reorderClass(index)}`}
                  onClick={() => isEnemyLayer ? onEditEnemyTemplate(actor.id) : onEditObjectPreset(actor.id)}
                >
                  <span className="flex-1 min-w-0 truncate">{label}</span>
                  {missingEnemyRequirements && (
                    <Tooltip content={`Cannot place this enemy yet. Missing: ${enemyRequiredSummary(enemyIssues)}. ${enemyRequiredMessage(enemyIssues)}`}>
                      <span className="inline-flex shrink-0 text-amber-500" aria-label="Missing required enemy fields">
                        <AlertTriangle className="w-3.5 h-3.5" />
                      </span>
                    </Tooltip>
                  )}
                  {(isNpcLayer || isEnemyLayer) && (
                    <Tooltip content={missingEnemyRequirements ? `Fill in ${enemyRequiredSummary(enemyIssues)} before placing this enemy. Drag to reorder.` : 'Drag to reorder. Click to arm placement, then click the map.'}>
                      <div
                        draggable
                        onDragStart={(event) => {
                          // Reorder only: keep this drag away from the row's map-placement drag.
                          event.stopPropagation();
                          startReorder(event, index);
                        }}
                        onDragEnd={(event) => {
                          event.stopPropagation();
                          endReorder();
                        }}
                        className={`w-5 h-5 flex items-center justify-center cursor-grab active:cursor-grabbing transition-opacity flex-shrink-0 rounded ${
                          armedHere
                            ? 'opacity-100 text-primary ring-1 ring-primary'
                            : 'opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 text-muted-foreground hover:text-foreground'
                        }`}
                        onClick={(event) => {
                          event.stopPropagation();
                          if (missingEnemyRequirements) return;
                          entityPlacement.toggle({ id: actor.id, type: (isNpcLayer ? 'npc' : 'enemy') });
                        }}
                        data-armed={armedHere ? 'true' : undefined}
                      >
                        <GripVertical className="w-3.5 h-3.5" />
                      </div>
                    </Tooltip>
                  )}
                </div>
                </ElementContextMenu>
                </ListItemTooltip>
                {childInstances.length > 0 && (
                  <div className="ml-4 pl-2 border-l border-dashed border-border flex flex-col gap-0.5">
                    {childInstances.map((instance) => {
                      const isLiveEnemy = instance.kind === 'enemy' && instance.mapFile === LIVE_MAP_FILE && instance.objectId != null;
                      const isHidden = isLiveEnemy && hiddenInstanceIds?.has(instance.objectId as number);
                      return (
                        <Tooltip key={`${instance.mapFile}:${instance.x},${instance.y}:${instance.name ?? ''}`} content={presetInstanceDescription(instance)}>
                          <div className="flex items-center gap-0.5 rounded px-1 py-0.5 text-[11px] text-muted-foreground hover:bg-background min-w-0 w-full">
                            {isLiveEnemy && (
                              <button
                                type="button"
                                className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                                title={isHidden ? 'Show enemy' : 'Hide enemy'}
                                aria-label={isHidden ? 'Show enemy' : 'Hide enemy'}
                                onClick={(event) => {
                                  event.stopPropagation();
                                  onToggleInstanceVisibility?.(instance);
                                }}
                              >
                                {isHidden ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                              </button>
                            )}
                            <button
                              type="button"
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                              title="Focus on map"
                              aria-label="Focus on map"
                              onClick={(event) => {
                                event.stopPropagation();
                                onFocusInstance?.(instance);
                              }}
                            >
                              <MapPin className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              className="truncate rounded px-0.5 text-left text-foreground/90 hover:text-foreground cursor-pointer min-w-0"
                              onClick={() => onEditInstance(instance)}
                            >
                              {instance.name || instance.mapTitle}
                            </button>
                            {instance.name && <span className="truncate">{instance.mapTitle}</span>}
                            {instance.detail && <span className="shrink-0 text-[10px] opacity-70">{instance.detail}</span>}
                            {instance.objectId != null && (
                              <span className="shrink-0 text-[10px] opacity-70">Instance {instance.objectId}</span>
                            )}
                            <span className="ml-auto font-mono text-[10px] shrink-0">{instance.x}, {instance.y}</span>
                          </div>
                        </Tooltip>
                      );
                    })}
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

export default SidebarActorEntries;
