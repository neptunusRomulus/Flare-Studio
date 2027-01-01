import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { WaypointsField } from '@/components/ui/structured-inputs';
import { Label } from '@/components/ui/label';
import type { ItemSummary } from '@/utils/items';
import { AlertTriangle, MapPin, Save, Trash2, User, X } from 'lucide-react';
import { useDraggableResizable } from '@/hooks/useDraggableResizable';
import NpcEditDialog from '@/components/NpcEditDialog';
import NpcInstanceFields from '@/components/actor/NpcInstanceFields';
import PresetReference from '@/components/actor/PresetReference';
import DirectionPicker from '@/components/actor/DirectionPicker';
import EnemySpawnConditionsSection from '@/components/enemies/EnemySpawnConditionsSection';
import EnemyInstanceGroupFields from '@/components/enemies/EnemyInstanceGroupFields';
import { propertyRecord } from '@/editor/propertyText';
import NpcQuestSettingsDialog from '@/components/NpcQuestSettingsDialog';
import NpcVendorSettingsDialog from '@/components/NpcVendorSettingsDialog';
import NpcRoleCenterDialog, { type RoleCenterTab } from '@/components/NpcRoleCenterDialog';
import type { DialogueTree, MapObject } from '@/types';
import type { TileMapEditor } from '@/editor/TileMapEditor';
import { InlineConfirm } from '@/components/ui/inline-confirm';
import ResizeHandle from '@/components/ResizeHandle';
import { HintLabel } from '@/components/ui/field-hint';
import { useRegisterDirty } from '@/context/SaveHealthContext';

type ObjectManagementDialogProps = {
  showObjectDialog: boolean;
  objectDialogMode: 'instance' | 'preset';
  /** Map this instance lives on, shown as a tag in the header. */
  instanceMapName?: string;
  editingObject: MapObject | null;
  objectValidationErrors: string[];
  setEditingObject: (obj: MapObject | null) => void;
  handleObjectDialogClose: () => void;
  handleObjectDialogSave: (opts?: { keepOpen?: boolean }) => void | Promise<void>;
  handleEditObjectPreset: (id: number) => void | Promise<void>;
  handleEditEnemyTemplate: (id: number) => void | Promise<void>;
  handleMakeUnique: (id: number) => void | Promise<void>;
  handleDeletePreset: () => void | Promise<void>;
  presetDeleteReason?: string;
  updateEditingObjectProperty: (key: string, value: string | null) => void;
  updateEditingObjectBoolean: (key: string, checked: boolean) => void;
  getEditingObjectProperty: (key: string, fallback?: string) => string;
  editor?: TileMapEditor | null;
  syncMapObjects: () => void;
  canUseTilesetDialog: boolean;
  handleEditingTilesetBrowse: () => Promise<void> | void;
  handleEditingPortraitBrowse: () => Promise<void> | void;
  handleOpenVendorStockDialog: () => void;
  itemsList: ItemSummary[];
  handleOpenVendorUnlockDialog: () => void;
  handleOpenVendorRandomDialog: () => void;
  handleCreateVendorStockGroup: (stockType: 'constant' | 'status' | 'random', selectedGroupId: string | null, npcName: string) => Promise<ItemSummary | null>;
  handleOpenVendorSettingsDialog: () => void;
  handleCloseVendorSettingsDialog: () => void;
  showVendorSettingsDialog: boolean;
  handleOpenQuestSettingsDialog: () => void;
  handleCloseQuestSettingsDialog: () => void;
  showQuestSettingsDialog: boolean;
  dialogueTrees: DialogueTree[];
  setDialogueTrees: (trees: DialogueTree[]) => void;
  setActiveDialogueTab: (idx: number) => void;
  activeDialogueTab?: number;
  dialogueTabToDelete?: number | null;
  setDialogueTabToDelete?: (index: number | null) => void;
  setShowDialogueTreeDialog: (v: boolean) => void;
  showDeleteNpcConfirm: boolean;
  setShowDeleteNpcConfirm: (v: boolean) => void;
  showDeleteEnemyConfirm: boolean;
  setShowDeleteEnemyConfirm: (v: boolean) => void;
};

/**
 * Overlay wrapper for spawn requirement fields.
 * When inactive (no value set), shows a dark tint with "+ Add" text.
 * Clicking activates the field for editing.
 */
const ObjectManagementDialog = ({
  showObjectDialog,
  objectDialogMode,
  instanceMapName,
  editingObject,
  objectValidationErrors,
  setEditingObject,
  handleObjectDialogClose,
  handleObjectDialogSave,
  handleEditObjectPreset,
  handleEditEnemyTemplate,
  handleMakeUnique,
  handleDeletePreset,
  presetDeleteReason,
  updateEditingObjectProperty,
  updateEditingObjectBoolean,
  getEditingObjectProperty,
  editor,
  syncMapObjects,
  canUseTilesetDialog,
  handleEditingTilesetBrowse,
  handleEditingPortraitBrowse,
  handleOpenVendorStockDialog,
  handleOpenVendorUnlockDialog,
  handleOpenVendorRandomDialog,
  handleCreateVendorStockGroup,
  itemsList,
  handleOpenVendorSettingsDialog,
  handleCloseVendorSettingsDialog,
  showVendorSettingsDialog,
  handleOpenQuestSettingsDialog,
  handleCloseQuestSettingsDialog,
  showQuestSettingsDialog,
  dialogueTrees,
  setDialogueTrees,
  setActiveDialogueTab,
  activeDialogueTab = 0,
  dialogueTabToDelete = null,
  setDialogueTabToDelete = () => {},
  setShowDialogueTreeDialog,
  showDeleteNpcConfirm,
  setShowDeleteNpcConfirm,
  showDeleteEnemyConfirm,
  setShowDeleteEnemyConfirm
}: ObjectManagementDialogProps) => {
  const isOpen = showObjectDialog && !!editingObject && editingObject.type !== 'event';
  const [roleCenterTab, setRoleCenterTab] = useState<RoleCenterTab | null>(null);
  const [objectBaseline, setObjectBaseline] = useState('');
  const baselineReadyRef = useRef(false);
  const [baselineTick, setBaselineTick] = useState(0);

  useEffect(() => {
    if (!isOpen) {
      setRoleCenterTab(null);
    }
  }, [isOpen, editingObject?.id]);

  useEffect(() => {
    if (isOpen && editingObject && !baselineReadyRef.current) {
      setObjectBaseline(JSON.stringify(editingObject));
      baselineReadyRef.current = true;
    }
    if (!isOpen) {
      baselineReadyRef.current = false;
      setObjectBaseline('');
    }
  }, [isOpen, editingObject, baselineTick]);

  // Role window Save: write the NPC, close only the role window, keep the NPC window open and clean.
  const handleRoleCenterSave = useCallback(async () => {
    await handleObjectDialogSave({ keepOpen: true });
    baselineReadyRef.current = false;
    setBaselineTick((n) => n + 1);
    setRoleCenterTab(null);
  }, [handleObjectDialogSave]);

  const objectDialogDirty = Boolean(
    isOpen && objectBaseline && editingObject && JSON.stringify(editingObject) !== objectBaseline,
  );
  const objectDrafts = useMemo(
    () => (objectDialogDirty && editingObject
      ? [{ path: 'content/documents/studio-object-edit.json', content: JSON.stringify(editingObject) }]
      : []),
    [objectDialogDirty, editingObject],
  );
  useRegisterDirty('npc-template', objectDialogDirty, () => handleObjectDialogSave({ keepOpen: true }), objectDrafts, (incoming) => {
    const file = incoming[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(file.content) as MapObject;
      if (parsed && typeof parsed === 'object') setEditingObject(parsed);
    } catch { /* ignore unreadable draft */ }
  });

  const {
    position,
    size,
    dialogRef,
    handleHeaderMouseDown,
    handleResizeMouseDown,
  } = useDraggableResizable({ id: 'object_management_dialog', initialWidth: 1024, initialHeight: 600 });


  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleObjectDialogClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, handleObjectDialogClose]);

  useEffect(() => {
    if (!showQuestSettingsDialog) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCloseQuestSettingsDialog();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [showQuestSettingsDialog, handleCloseQuestSettingsDialog]);

  if (!isOpen) return null;

  const dialogContent = (
    <>
      <div
      ref={dialogRef}
      className="bg-background border border-border/70 rounded-lg flex flex-col shadow-xl"
      style={{
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: `${size.width}px`,
        height: `${size.height}px`,
        zIndex: 50,
        pointerEvents: 'auto',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="sticky top-0 z-10 border-b border-border/50 bg-background px-6 py-3 flex items-center justify-between cursor-move select-none rounded-t-lg"
        onMouseDown={handleHeaderMouseDown}
      >
        <div className="flex items-center gap-2 min-w-0">
          {editingObject?.type === 'enemy' ? (
            'Enemy Instance'
          ) : editingObject?.type === 'npc' ? (
            <>
              <User className="w-5 h-5 text-orange-500" />
              {objectDialogMode === 'preset' ? 'NPC Preset' : 'NPC Instance'}
            </>
          ) : (
            editingObject ? `Edit ${editingObject.type.toUpperCase()}` : 'Add Object'
          )}
          {objectDialogMode === 'instance' && instanceMapName ? (
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-muted/40 px-2 py-0.5 text-xs text-muted-foreground whitespace-nowrap">
              <MapPin className="w-3 h-3 shrink-0" />
              {instanceMapName}
            </span>
          ) : null}
        </div>
        <Button
          size="icon"
          variant="ghost"
          onClick={handleObjectDialogClose}
          className="h-6 w-6 text-foreground/60 hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>
    {objectValidationErrors.length > 0 && (
          <div className="mx-6 mt-3 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive">
            <p className="font-semibold mb-1">Please fix the following:</p>
            <ul className="ml-4 list-disc space-y-1">
              {objectValidationErrors.map((error, index) => (
                <li key={`${error}-${index}`}>{error}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-6 py-4 minimal-scroll [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/15 [&::-webkit-scrollbar-thumb]:rounded-full">
          {editingObject && (
            <div className="space-y-3 pb-4">
        {editingObject.type === 'enemy' ? (
          <>
            <PresetReference
              kind="Enemy"
              name={editingObject.name || ''}
              onEditPreset={() => void handleEditEnemyTemplate(editingObject.id)}
              onMakeUnique={() => void handleMakeUnique(editingObject.id)}
            />

            <div className="grid grid-cols-2 gap-3 items-end">
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Position</Label>
                <div className="flex items-center gap-1 mt-1">
                  <Input aria-label="Enemy instance X" type="number" value={editingObject.x}
                    onChange={(e) => setEditingObject({ ...editingObject, x: Number(e.target.value) })}
                    className="h-8 w-16 px-1 text-center" />
                  <span className="text-muted-foreground text-xs">,</span>
                  <Input aria-label="Enemy instance Y" type="number" value={editingObject.y}
                    onChange={(e) => setEditingObject({ ...editingObject, y: Number(e.target.value) })}
                    className="h-8 w-16 px-1 text-center" />
                </div>
              </div>
              <div>
                <HintLabel className="text-xs text-muted-foreground font-normal" hint="Radius in tiles this enemy can move from its spawn location.">Wander Radius</HintLabel>
                <Input aria-label="Enemy wander radius" type="number" min={0} value={editingObject.wander_radius ?? 0}
                  onChange={(e) => {
                    const parsed = parseInt(e.target.value, 10);
                    setEditingObject({ ...editingObject, wander_radius: Number.isFinite(parsed) ? parsed : undefined });
                  }}
                  className="h-8 mt-1" />
              </div>
            </div>

            <EnemyInstanceGroupFields
              values={propertyRecord(editingObject.properties as Record<string, string | string[]> | undefined)}
              fallbackLevel={editingObject.level != null ? String(editingObject.level) : ''}
              fallbackNumber={editingObject.number != null ? String(editingObject.number) : '1'}
              presetCategory={editingObject.category || ''}
              onChange={updateEditingObjectProperty}
            />

            <div>
              <HintLabel className="text-xs text-muted-foreground font-normal" hint="Optional patrol path, one x,y pair per line.">Waypoints</HintLabel>
              <WaypointsField ariaLabel="Waypoint" className="mt-1" value={getEditingObjectProperty('waypoints', '')}
                onChange={(value) => updateEditingObjectProperty('waypoints', value)} />
            </div>

            <DirectionPicker
              value={getEditingObjectProperty('direction', '')}
              hint="The facing direction when this enemy spawns on the map."
              onChange={(value) => updateEditingObjectProperty('direction', value)}
            />

            <EnemySpawnConditionsSection
              values={propertyRecord(editingObject.properties as Record<string, string | string[]> | undefined)}
              onChange={(key, value) => updateEditingObjectProperty(key, value)}
              projectPath={editor?.getCurrentProjectPath?.() ?? ''}
            />
          </>
        ) : (
          <>
        {editingObject.type === 'npc' && objectDialogMode === 'preset' && (
          <>
          <div className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-700 dark:text-amber-300">
            <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
            <span>This is the shared NPC preset. Changes here affect every map placement that uses it. Use <strong>Make unique</strong> on a placement to diverge without touching the others.</span>
          </div>
          <NpcEditDialog
            editingObject={editingObject}
            setEditingObject={setEditingObject}
            updateEditingObjectProperty={updateEditingObjectProperty}
            updateEditingObjectBoolean={updateEditingObjectBoolean}
            getEditingObjectProperty={getEditingObjectProperty}
            editor={editor}
            canUseTilesetDialog={canUseTilesetDialog}
            handleEditingTilesetBrowse={handleEditingTilesetBrowse}
            handleEditingPortraitBrowse={handleEditingPortraitBrowse}
            onOpenRoleCenter={(tab) => setRoleCenterTab(tab)}
            itemsList={itemsList}
          />
          </>
        )}

        {editingObject.type === 'npc' && objectDialogMode === 'instance' && (
          <NpcInstanceFields
            editingObject={editingObject}
            setEditingObject={setEditingObject}
            getEditingObjectProperty={getEditingObjectProperty}
            updateEditingObjectProperty={updateEditingObjectProperty}
            projectPath={editor?.getCurrentProjectPath?.() ?? null}
            onEditPreset={() => void handleEditObjectPreset(editingObject.id)}
            onMakeUnique={() => void handleMakeUnique(editingObject.id)}
          />
        )}

        {/* Non-NPC basic info (events etc.) */}
        {editingObject.type !== 'npc' && editingObject.type !== 'enemy' && (
          <div className="flex gap-3 items-end">
            <div className="flex-1">
              <Label className="text-xs text-muted-foreground font-normal">Name</Label>
              <Input
                value={editingObject.name || ''}
                onChange={(e) => setEditingObject({...editingObject, name: e.target.value})}
                placeholder="Object name"
                className="h-8"
              />
            </div>
            <div className="w-24">
              <Label className="text-xs text-muted-foreground font-normal">Position</Label>
              <div className="flex items-center gap-1">
                <Input
                  type="number"
                  value={editingObject.x}
                  onChange={(e) => setEditingObject({...editingObject, x: Number(e.target.value)})}
                  className="h-8 w-11 px-1 text-center"
                />
                <span className="text-muted-foreground text-xs">,</span>
                <Input
                  type="number"
                  value={editingObject.y}
                  onChange={(e) => setEditingObject({...editingObject, y: Number(e.target.value)})}
                  className="h-8 w-11 px-1 text-center"
                />
              </div>
            </div>
          </div>
        )}



        </>
        )}
      </div>
    )}
    </div>

    <div className="sticky bottom-0 border-t border-border/50 bg-background px-6 py-3 flex-shrink-0">
      <div className="flex w-full justify-between items-center">
        {/* Delete buttons */}
        <div className="flex items-center gap-2">
          {editingObject?.type === 'npc' && (
            <>
              <InlineConfirm
                open={showDeleteNpcConfirm}
                onCancel={() => setShowDeleteNpcConfirm(false)}
                onConfirm={() => {
                      if (editingObject) {
                        editor?.removeMapObject(editingObject.id);
                        syncMapObjects();
                        handleObjectDialogClose();
                        setShowDeleteNpcConfirm(false);
                      }
                }}
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => setShowDeleteNpcConfirm(!showDeleteNpcConfirm)}
                  aria-label="Delete NPC"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </InlineConfirm>
            </>
          )}
          {editingObject?.type === 'enemy' && (
            <>
              <InlineConfirm
                open={showDeleteEnemyConfirm}
                onCancel={() => setShowDeleteEnemyConfirm(false)}
                onConfirm={() => {
                      if (editingObject) {
                        editor?.removeMapObject(editingObject.id);
                        syncMapObjects();
                        handleObjectDialogClose();
                        setShowDeleteEnemyConfirm(false);
                      }
                }}
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                  onClick={() => setShowDeleteEnemyConfirm(!showDeleteEnemyConfirm)}
                  aria-label="Delete Enemy"
                >
                  <Trash2 className="w-4 h-4" />
                </Button>
              </InlineConfirm>
            </>
          )}
        </div>
        
        <div className="relative flex gap-2">
          {objectDialogMode === 'preset' && (editingObject.type === 'npc' || editingObject.type === 'enemy') && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
              onClick={() => void handleDeletePreset()}
              disabled={Boolean(presetDeleteReason)}
              aria-label="Delete preset"
              title={presetDeleteReason || 'Delete this preset and its last placement'}
            >
              <Trash2 className="w-4 h-4" />
            </Button>
          )}
          {presetDeleteReason && (
            <span className="max-w-[240px] self-center text-[10px] leading-tight text-muted-foreground">{presetDeleteReason}</span>
          )}
          {objectDialogDirty && (
            <span
              className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-gray-400"
              aria-hidden
              title="Unsaved changes"
            />
          )}
          <Button size="icon" onClick={() => void handleObjectDialogSave()} aria-label="Save">
            <Save className="w-4 h-4" />
          </Button>
        </div>
      </div>
    </div>

    {/* Resize handle */}
    <ResizeHandle onMouseDown={handleResizeMouseDown} />
  </div>

        <NpcVendorSettingsDialog
          isOpen={showVendorSettingsDialog}
          onClose={handleCloseVendorSettingsDialog}
          onOpenStockDialog={handleOpenVendorStockDialog}
          onOpenUnlockDialog={handleOpenVendorUnlockDialog}
          onOpenRandomDialog={handleOpenVendorRandomDialog}
          onCreateVendorStockGroup={handleCreateVendorStockGroup}
          itemsList={itemsList}
          properties={editingObject?.properties as Record<string, unknown> | undefined}
          getEditingObjectProperty={getEditingObjectProperty}
          updateEditingObjectProperty={updateEditingObjectProperty}
        />

        <NpcQuestSettingsDialog
          isOpen={showQuestSettingsDialog}
          onClose={handleCloseQuestSettingsDialog}
          itemsList={itemsList}
          npcName={editingObject?.name || ''}
          projectPath={editor?.getCurrentProjectPath?.() ?? null}
          dialogueTrees={dialogueTrees}
          setDialogueTrees={setDialogueTrees}
          getEditingObjectProperty={getEditingObjectProperty}
          updateEditingObjectProperty={updateEditingObjectProperty}
        />

        <NpcRoleCenterDialog
          tab={roleCenterTab}
          onTabChange={setRoleCenterTab}
          editingObject={editingObject}
          itemsList={itemsList}
          projectPath={editor?.getCurrentProjectPath?.() ?? null}
          dialogueTrees={dialogueTrees}
          setDialogueTrees={setDialogueTrees}
          activeDialogueTab={activeDialogueTab}
          setActiveDialogueTab={setActiveDialogueTab}
          dialogueTabToDelete={dialogueTabToDelete}
          setDialogueTabToDelete={setDialogueTabToDelete}
          onCreateVendorStockGroup={handleCreateVendorStockGroup}
          getEditingObjectProperty={getEditingObjectProperty}
          updateEditingObjectProperty={updateEditingObjectProperty}
          onSave={handleRoleCenterSave}
          dirty={objectDialogDirty}
        />
      </>
  );

  return createPortal(dialogContent, document.body);
};

export default ObjectManagementDialog;
