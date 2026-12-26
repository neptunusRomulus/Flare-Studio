import type { DragEvent } from 'react';
import React, { useEffect, useState } from 'react';
import NpcAssetThumb from '@/components/NpcAssetThumb';
import { npcListThumbPath, resolveNpcPreviewPaths } from '@/flare/npcPreviewPaths';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Tooltip from '@/components/ui/tooltip';
import { entityPlacement } from '@/components/entityPlacement';
import { AlertTriangle, GripVertical, Skull, User } from 'lucide-react';
import ListAddButton from '@/components/ListAddButton';
import type { MapObject } from '@/types';
import { propertyRecord, propertyText } from '@/editor/propertyText';
import { ENEMY_ROLE_META_LOOKUP, NPC_ROLE_META_LOOKUP, NPC_STATIC_BADGE_CLASS } from '@/editor/actorRoles';
import { checkActorDraftName } from '@/editor/npcDraft';
import { npcFileForActor, npcInstanceCounts, npcInstancesForFile } from '@/editor/npcInstances';
import { displayActorName } from '@/editor/actorNaming';
import ElementContextMenu from '@/components/ElementContextMenu';
import ListItemTooltip from '@/components/ListItemTooltip';
import NpcInstancesDialog from '@/components/NpcInstancesDialog';
import useListReorder from '@/hooks/useListReorder';
import useNpcInstances from '@/hooks/useNpcInstances';
import SidebarDraftCard from '@/components/SidebarDraftCard';
import { enemyRequiredIssues, enemyRequiredMessage, enemyRequiredSummary, type EnemyRequirementIssue } from '@/editor/enemyReadiness';
import { enemyFilePath, propertiesFromEnemyFile } from '@/utils/enemyFileHydrate';

type ActorEntriesPanelProps = {
  isNpcLayer: boolean;
  isEnemyLayer: boolean;
  actorEntries: MapObject[];
  /** All NPC placements; used for the instance count when rows are deduped per preset. */
  instanceObjects?: MapObject[];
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
  /** Project root, needed to count this NPC's instances across all maps. */
  projectPath?: string | null;
  /** Current map name; its live objects are used instead of the saved map file. */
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
  instanceObjects,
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
  projectPath = null,
  mapName = '',
}: ActorEntriesPanelProps) => {
  const armed = React.useSyncExternalStore(entityPlacement.subscribe, entityPlacement.get, entityPlacement.get);
  const { getItemDropProps, startReorder, endReorder, reorderClass } = useListReorder(
    actorEntries,
    (a) => a.id,
    onReorderActors,
  );
  const { instances, loading: instancesLoading, refresh: refreshInstances } = useNpcInstances({
    projectPath,
    currentMapName: mapName,
    objects: isNpcLayer ? (instanceObjects ?? actorEntries) : [],
  });
  const instanceCounts = React.useMemo(() => npcInstanceCounts(instances), [instances]);
  const [instancesNpc, setInstancesNpc] = React.useState<MapObject | null>(null);
  const instanceList = React.useMemo(
    () => (instancesNpc ? npcInstancesForFile(instances, npcFileForActor(instancesNpc)) : []),
    [instancesNpc, instances],
  );

  // A placed enemy's map record does not carry its definition's appearance or
  // stats. Read each preset's definition file so a valid shared enemy is not
  // blocked just because its placement has not been hydrated into the editor.
  const [definitionIssues, setDefinitionIssues] = useState<Record<number, EnemyRequirementIssue[]>>({});
  useEffect(() => {
    if (!isEnemyLayer || !projectPath || !window.electronAPI?.readFile) {
      setDefinitionIssues({});
      return;
    }
    const readFile = window.electronAPI.readFile;
    let cancelled = false;
    void (async () => {
      const next: Record<number, EnemyRequirementIssue[]> = {};
      await Promise.all(actorEntries.map(async (actor) => {
        if (actor.type !== 'enemy') return;
        try {
          const text = await readFile(`${projectPath.replace(/\\/g, '/')}/${enemyFilePath('', actor).replace(/\\/g, '/').replace(/^\/+/, '')}`);
          if (text) {
            const fileProps = propertiesFromEnemyFile(text);
            next[actor.id] = enemyRequiredIssues({
              ...actor,
              properties: { ...(actor.properties || {}), ...fileProps },
            });
          }
        } catch {
          /* fall back to the in-memory props below */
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
      <div className="flex items-center justify-between gap-2 px-1 py-1.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">NPCs</div>
        <ListAddButton label="Add NPC" onClick={() => openDraft('npc')} />
      </div>
    )}
    {isEnemyLayer && (
      <div className="flex items-center justify-between gap-2 px-1 py-1.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Enemies</div>
        <ListAddButton label="Add Enemy" onClick={() => openDraft('enemy')} />
      </div>
    )}
    {(isNpcLayer || isEnemyLayer) && (
      <div className="flex-1 min-h-0 flex flex-col gap-3">
        {actorEntries.length === 0 && draftName === null ? (
          <div className="h-full border border-dashed border-border rounded-md flex items-center justify-center text-sm text-muted-foreground px-4 text-center">
            {isNpcLayer ? 'No NPCs added yet. Use the Add control to create your first NPC.' : 'No enemies added yet. Use the Add control to create your first enemy.'}
          </div>
        ) : (
          <div className="flex flex-col gap-2 overflow-y-auto pr-1">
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
            {actorEntries.map((actor, index) => {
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
              const instanceCount = instanceCounts.get(npcFileForActor(actor)) ?? 0;
              const label = displayActorName(actor);
              const enemyIssues = isEnemyLayer ? (definitionIssues[actor.id] ?? enemyRequiredIssues(actor)) : [];
              const missingEnemyRequirements = enemyIssues.length > 0;

              return (
                <ListItemTooltip key={actor.id} item={{ id: actor.id, name: label }}>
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
                  className={`w-full box-border rounded-md px-2 py-2 hover:bg-background transition-colors cursor-grab active:cursor-grabbing select-none border border-dashed border-gray-400 dark:border-gray-600 flex ${
                    isPlacedOnMap ? 'bg-background/50' : 'bg-muted/20'
                  } ${draggingNpcId === actor.id ? 'opacity-50' : ''} ${reorderClass(index)}`}
                  onClick={() => isEnemyLayer ? onEditEnemyTemplate(actor.id) : onEditObjectPreset(actor.id)}
                >
                  <div className="flex items-center gap-2 w-full">
                    <div className={`flex-shrink-0 w-10 h-10 rounded border bg-muted/50 flex items-center justify-center overflow-hidden ${
                      isPlacedOnMap ? 'border-border' : 'border-dashed border-muted-foreground/40'
                    }`}
                    >
                      <div className={`w-full h-full ${!isPlacedOnMap ? 'opacity-50' : ''}`} draggable={false}>
                        <NpcListThumb actor={actor} projectPath={projectPath} />
                      </div>
                    </div>
                    <div className="space-y-1 text-sm flex-1 min-w-0">
                      <div className="font-medium text-foreground truncate flex items-center gap-1">
                        <span>{label}</span>
                        {missingEnemyRequirements && (
                          <Tooltip content={`Cannot place this enemy yet. Missing: ${enemyRequiredSummary(enemyIssues)}. ${enemyRequiredMessage(enemyIssues)}`}>
                            <span className="inline-flex shrink-0 text-amber-500" aria-label="Missing required enemy fields">
                              <AlertTriangle className="w-3.5 h-3.5" />
                            </span>
                          </Tooltip>
                        )}
                      </div>
                      {isNpcLayer && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {isTalker && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${NPC_ROLE_META_LOOKUP.isTalker.badgeClass}`}>
                              {NPC_ROLE_META_LOOKUP.isTalker.label}
                            </span>
                          )}
                          {isVendor && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${NPC_ROLE_META_LOOKUP.isVendor.badgeClass}`}>
                              {NPC_ROLE_META_LOOKUP.isVendor.label}
                            </span>
                          )}
                          {isQuestGiver && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${NPC_ROLE_META_LOOKUP.isQuestGiver.badgeClass}`}>
                              {NPC_ROLE_META_LOOKUP.isQuestGiver.label}
                            </span>
                          )}
                          {!hasNpcRole && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${NPC_STATIC_BADGE_CLASS}`}>
                              Static
                            </span>
                          )}
                        </div>
                      )}
                      {isEnemyLayer && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {enemyRoles.melee && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${ENEMY_ROLE_META_LOOKUP.isMelee.badgeClass}`}>
                              {ENEMY_ROLE_META_LOOKUP.isMelee.label}
                            </span>
                          )}
                          {enemyRoles.ranged && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${ENEMY_ROLE_META_LOOKUP.isRanged.badgeClass}`}>
                              {ENEMY_ROLE_META_LOOKUP.isRanged.label}
                            </span>
                          )}
                          {enemyRoles.caster && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${ENEMY_ROLE_META_LOOKUP.isCaster.badgeClass}`}>
                              {ENEMY_ROLE_META_LOOKUP.isCaster.label}
                            </span>
                          )}
                          {enemyRoles.summoner && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${ENEMY_ROLE_META_LOOKUP.isSummoner.badgeClass}`}>
                              {ENEMY_ROLE_META_LOOKUP.isSummoner.label}
                            </span>
                          )}
                          {enemyRoles.boss && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${ENEMY_ROLE_META_LOOKUP.isBoss.badgeClass}`}>
                              {ENEMY_ROLE_META_LOOKUP.isBoss.label}
                            </span>
                          )}
                          {enemyRoles.passive && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${ENEMY_ROLE_META_LOOKUP.isPassive.badgeClass}`}>
                              {ENEMY_ROLE_META_LOOKUP.isPassive.label}
                            </span>
                          )}
                          {enemyRoles.stationary && (
                            <span className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium border ${ENEMY_ROLE_META_LOOKUP.isStationary.badgeClass}`}>
                              {ENEMY_ROLE_META_LOOKUP.isStationary.label}
                            </span>
                          )}
                          {!hasEnemyRole && (
                            <span className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-gray-500/20 text-gray-600 dark:text-gray-400 border border-gray-500/30">
                              Unassigned
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                    {isNpcLayer && (
                      <Tooltip content="Number of NPC instances total" side="left">
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`${instanceCount} NPC instances total`}
                          className="h-auto w-auto shrink-0 cursor-pointer rounded-full focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          draggable={false}
                          onDragStart={(event) => event.preventDefault()}
                          onMouseDown={(event) => event.stopPropagation()}
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            setInstancesNpc(actor);
                            refreshInstances();
                          }}
                        >
                          <Badge
                            variant="secondary"
                            className={`h-5 min-w-5 justify-center px-1.5 text-[10px] font-semibold ${
                              instanceCount === 0 ? 'text-muted-foreground' : ''
                            }`}
                          >
                            {instanceCount}
                          </Badge>
                        </Button>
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
                          className={`w-8 h-8 flex items-center justify-center cursor-grab active:cursor-grabbing transition-colors flex-shrink-0 rounded ${armed != null && armed.type !== 'event' && armed.id === actor.id ? 'text-primary ring-1 ring-primary' : 'text-muted-foreground hover:text-foreground'}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (missingEnemyRequirements) return;
                            entityPlacement.toggle({ id: actor.id, type: (isNpcLayer ? 'npc' : 'enemy') });
                          }}
                          data-armed={armed != null && armed.type !== 'event' && armed.id === actor.id ? 'true' : undefined}
                        >
                          <GripVertical className="w-5 h-5" />
                        </div>
                      </Tooltip>
                    )}
                  </div>
                </div>
                </ElementContextMenu>
                </ListItemTooltip>
              );
            })}
          </div>
        )}
      </div>
    )}
    <NpcInstancesDialog
      isOpen={instancesNpc !== null}
      onClose={() => setInstancesNpc(null)}
      npcName={instancesNpc?.name || ''}
      instances={instanceList}
      loading={instancesLoading}
    />
  </>
  );
};

export default SidebarActorEntries;
