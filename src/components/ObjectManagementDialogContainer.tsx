/* eslint-disable @typescript-eslint/no-explicit-any */
import React from 'react';
import ObjectManagementDialog from '@/components/ObjectManagementDialog';
import type { MapObject, DialogueTree } from '@/types';
import type { TileMapEditor } from '@/editor/TileMapEditor';
import type { ItemSummary } from '@/utils/items';

type ObjMgmtCtx = {
  showObjectDialog?: boolean;
  objectDialogMode?: 'instance' | 'preset';
  editingObject?: MapObject | null;
  objectValidationErrors?: string[] | null;
  setEditingObject?: (obj: MapObject | null) => void;
  handleObjectDialogClose?: () => void;
  handleObjectDialogSave?: (opts?: { keepOpen?: boolean }) => void | Promise<void>;
  handleEditObjectPreset?: (id: number) => void | Promise<void>;
  handleEditEnemyTemplate?: (id: number) => void | Promise<void>;
  handleMakeUnique?: (id: number) => void | Promise<void>;
  handleDeletePreset?: () => void | Promise<void>;
  presetDeleteReason?: string;
  updateEditingObjectProperty?: (key: string, value: string | null) => void;
  updateEditingObjectBoolean?: (key: string, value: boolean) => void;
  getEditingObjectProperty?: (key: string, fallback?: string) => string;
  editor?: TileMapEditor | null;
  syncMapObjects?: () => void;
  itemsList?: ItemSummary[];
  canUseTilesetDialog?: boolean;
  handleEditingTilesetBrowse?: () => Promise<void> | void;
  handleEditingPortraitBrowse?: () => Promise<void> | void;
  handleAutoDetectAnim?: () => Promise<void> | void;
  handleOpenVendorStockDialog?: () => void;
  handleOpenVendorUnlockDialog?: () => void;
  handleOpenVendorRandomDialog?: () => void;
  handleCreateVendorStockGroup?: (stockType: 'constant' | 'status' | 'random', selectedGroupId: string | null, npcName: string) => Promise<ItemSummary | null>;
  handleOpenVendorSettingsDialog?: () => void;
  handleCloseVendorSettingsDialog?: () => void;
  showVendorSettingsDialog?: boolean;
  handleOpenQuestSettingsDialog?: () => void;
  handleCloseQuestSettingsDialog?: () => void;
  showQuestSettingsDialog?: boolean;
  dialogueTrees?: DialogueTree[];
  setDialogueTrees?: (t: DialogueTree[]) => void;
  setActiveDialogueTab?: (id: number) => void;
  activeDialogueTab?: number;
  dialogueTabToDelete?: number | null;
  setDialogueTabToDelete?: (index: number | null) => void;
  setShowDialogueTreeDialog?: (v: boolean) => void;
  showDeleteNpcConfirm?: boolean;
  setShowDeleteNpcConfirm?: (v: boolean) => void;
  showDeleteEnemyConfirm?: boolean;
  setShowDeleteEnemyConfirm?: (v: boolean) => void;
};

export default function ObjectManagementDialogContainer({ ctx }: { ctx: unknown }) {
  const c = ctx as ObjMgmtCtx;
  return (
    <ObjectManagementDialog
      showObjectDialog={!!c.showObjectDialog}
      objectDialogMode={c.objectDialogMode ?? 'instance'}
      editingObject={c.editingObject ?? null}
      objectValidationErrors={c.objectValidationErrors ?? []}
      setEditingObject={(obj) => (c.setEditingObject ? c.setEditingObject(obj) : undefined)}
      handleObjectDialogClose={c.handleObjectDialogClose ?? (() => {})}
      handleObjectDialogSave={c.handleObjectDialogSave ?? (() => {})}
      handleEditObjectPreset={c.handleEditObjectPreset ?? (() => {})}
      handleEditEnemyTemplate={c.handleEditEnemyTemplate ?? (() => {})}
      handleMakeUnique={c.handleMakeUnique ?? (() => {})}
      handleDeletePreset={c.handleDeletePreset ?? (() => {})}
      presetDeleteReason={c.presetDeleteReason}
      updateEditingObjectProperty={(k, v) => (c.updateEditingObjectProperty ? c.updateEditingObjectProperty(k, v) : undefined)}
      updateEditingObjectBoolean={(k, v) => (c.updateEditingObjectBoolean ? c.updateEditingObjectBoolean(k, v) : undefined)}
      getEditingObjectProperty={(k, fallback) => (c.getEditingObjectProperty ? c.getEditingObjectProperty(k, fallback) : (fallback ?? ''))}
      editor={c.editor ?? null}
      syncMapObjects={c.syncMapObjects ?? (() => {})}
      canUseTilesetDialog={!!c.canUseTilesetDialog}
      handleEditingTilesetBrowse={c.handleEditingTilesetBrowse ?? (() => {})}
      handleEditingPortraitBrowse={c.handleEditingPortraitBrowse ?? (() => {})}
      itemsList={c.itemsList ?? []}
      handleAutoDetectAnim={c.handleAutoDetectAnim ?? (() => {})}
      handleOpenVendorStockDialog={c.handleOpenVendorStockDialog ?? (() => {})}
      handleOpenVendorUnlockDialog={c.handleOpenVendorUnlockDialog ?? (() => {})}
      handleOpenVendorRandomDialog={c.handleOpenVendorRandomDialog ?? (() => {})}
      handleCreateVendorStockGroup={c.handleCreateVendorStockGroup ?? (async () => null)}
      handleOpenVendorSettingsDialog={c.handleOpenVendorSettingsDialog ?? (() => {})}
      handleCloseVendorSettingsDialog={c.handleCloseVendorSettingsDialog ?? (() => {})}
      showVendorSettingsDialog={!!c.showVendorSettingsDialog}
      handleOpenQuestSettingsDialog={c.handleOpenQuestSettingsDialog ?? (() => {})}
      handleCloseQuestSettingsDialog={c.handleCloseQuestSettingsDialog ?? (() => {})}
      showQuestSettingsDialog={!!c.showQuestSettingsDialog}
      dialogueTrees={c.dialogueTrees ?? []}
      setDialogueTrees={(trees) => (c.setDialogueTrees ? c.setDialogueTrees(trees) : undefined)}
      setActiveDialogueTab={(idx) => (c.setActiveDialogueTab ? c.setActiveDialogueTab(idx) : undefined)}
      activeDialogueTab={c.activeDialogueTab ?? 0}
      dialogueTabToDelete={c.dialogueTabToDelete ?? null}
      setDialogueTabToDelete={(index) => (c.setDialogueTabToDelete ? c.setDialogueTabToDelete(index) : undefined)}
      setShowDialogueTreeDialog={(v) => (c.setShowDialogueTreeDialog ? c.setShowDialogueTreeDialog(v) : undefined)}
      showDeleteNpcConfirm={!!c.showDeleteNpcConfirm}
      setShowDeleteNpcConfirm={(v) => (c.setShowDeleteNpcConfirm ? c.setShowDeleteNpcConfirm(v) : undefined)}
      showDeleteEnemyConfirm={!!c.showDeleteEnemyConfirm}
      setShowDeleteEnemyConfirm={(v) => (c.setShowDeleteEnemyConfirm ? c.setShowDeleteEnemyConfirm(v) : undefined)}
    />
  );
}
