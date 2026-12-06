// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import ObjectManagementDialog from '@/components/ObjectManagementDialog';
import type { MapObject } from '@/types';

vi.mock('@/context/SaveHealthContext', () => ({ useRegisterDirty: () => {} }));
vi.mock('@/hooks/useProjectReferences', () => ({ useProjectReferences: () => [] }));

const npc: MapObject = {
  id: 7,
  name: 'Guard',
  type: 'npc',
  x: 4,
  y: 5,
  width: 1,
  height: 1,
  properties: { npcFilename: 'npcs/guard.txt', map_direction: '2' },
};

function renderDialog(mode: 'instance' | 'preset') {
  return render(
    <ObjectManagementDialog
      showObjectDialog
      objectDialogMode={mode}
      editingObject={npc}
      objectValidationErrors={[]}
      setEditingObject={vi.fn()}
      handleObjectDialogClose={vi.fn()}
      handleObjectDialogSave={vi.fn()}
      handleEditObjectPreset={vi.fn()}
      handleEditEnemyTemplate={vi.fn()}
      handleMakeUnique={vi.fn()}
      handleDeletePreset={vi.fn()}
      updateEditingObjectProperty={vi.fn()}
      updateEditingObjectBoolean={vi.fn()}
      getEditingObjectProperty={(key, fallback = '') => {
        const value = npc.properties[key];
        return Array.isArray(value) ? value.join('\n') : value ?? fallback;
      }}
      editor={null}
      syncMapObjects={vi.fn()}
      canUseTilesetDialog={false}
      handleEditingTilesetBrowse={vi.fn()}
      handleEditingPortraitBrowse={vi.fn()}
      handleAutoDetectAnim={vi.fn()}
      handleOpenVendorStockDialog={vi.fn()}
      itemsList={[]}
      handleOpenVendorUnlockDialog={vi.fn()}
      handleOpenVendorRandomDialog={vi.fn()}
      handleCreateVendorStockGroup={vi.fn()}
      handleOpenVendorSettingsDialog={vi.fn()}
      handleCloseVendorSettingsDialog={vi.fn()}
      showVendorSettingsDialog={false}
      handleOpenQuestSettingsDialog={vi.fn()}
      handleCloseQuestSettingsDialog={vi.fn()}
      showQuestSettingsDialog={false}
      dialogueTrees={[]}
      setDialogueTrees={vi.fn()}
      setActiveDialogueTab={vi.fn()}
      setShowDialogueTreeDialog={vi.fn()}
      showDeleteNpcConfirm={false}
      setShowDeleteNpcConfirm={vi.fn()}
      showDeleteEnemyConfirm={false}
      setShowDeleteEnemyConfirm={vi.fn()}
    />,
  );
}

describe('ObjectManagementDialog NPC modes', () => {
  it('opens a placement-only inspector for a map instance', () => {
    renderDialog('instance');
    expect(screen.getByText('NPC Instance')).toBeTruthy();
    expect(screen.getByLabelText('NPC preset name')).toHaveValue('Guard');
    expect(screen.getByText('Make unique')).toBeTruthy();
    expect(screen.queryByLabelText('Delete preset')).toBeNull();
    expect(screen.queryByText('NPC Preset')).toBeNull();
  });

  it('opens the full preset editor from the sidebar', () => {
    renderDialog('preset');
    expect(screen.getByText('NPC Preset')).toBeTruthy();
    expect(screen.getByLabelText('Delete preset')).toBeTruthy();
    expect(screen.queryByText('NPC Instance')).toBeNull();
  });
});
