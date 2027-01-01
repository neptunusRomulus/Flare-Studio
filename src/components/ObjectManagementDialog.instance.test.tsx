// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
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

function renderDialog(
  mode: 'instance' | 'preset',
  object: MapObject = npc,
  updateEditingObjectProperty = vi.fn(),
) {
  return render(
    <ObjectManagementDialog
      showObjectDialog
      objectDialogMode={mode}
      editingObject={object}
      objectValidationErrors={[]}
      setEditingObject={vi.fn()}
      handleObjectDialogClose={vi.fn()}
      handleObjectDialogSave={vi.fn()}
      handleEditObjectPreset={vi.fn()}
      handleEditEnemyTemplate={vi.fn()}
      handleMakeUnique={vi.fn()}
      handleDeletePreset={vi.fn()}
      updateEditingObjectProperty={updateEditingObjectProperty}
      updateEditingObjectBoolean={vi.fn()}
      getEditingObjectProperty={(key, fallback = '') => {
        const value = object.properties[key];
        return Array.isArray(value) ? value.join('\n') : value ?? fallback;
      }}
      editor={null}
      syncMapObjects={vi.fn()}
      canUseTilesetDialog={false}
      handleEditingTilesetBrowse={vi.fn()}
      handleEditingPortraitBrowse={vi.fn()}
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

describe('ObjectManagementDialog retired event editor', () => {
  it('never opens the generic dialog or three-field editor for an event', () => {
    const event: MapObject = {
      id: 9, name: 'Ambush', type: 'event', x: 2, y: 3, width: 1, height: 1,
      properties: { script: 'scripts/ambush.txt' }, activate: 'on_trigger', hotspot: '0,0,1,1', tooltip: 'Ambush',
    };
    const { container } = renderDialog('instance', event);
    expect(container.textContent).toBe('');
    expect(screen.queryByText('Activate')).toBeNull();
    expect(screen.queryByText('Hotspot')).toBeNull();
    expect(screen.queryByText('Tooltip')).toBeNull();
  });
});

describe('ObjectManagementDialog enemy instances', () => {
  const enemy: MapObject = {
    id: 8,
    name: 'Goblin',
    type: 'enemy',
    x: 2,
    y: 3,
    width: 1,
    height: 1,
    category: 'goblin',
    level: 1,
    number: 1,
    properties: {
      enemyFilename: 'enemies/goblin.txt',
      map_level: '3,7',
      number: '2,4',
      chance: '25',
      category: 'beast',
    },
  };

  it('shows the map-only group fields with their stored values', () => {
    renderDialog('instance', enemy);
    expect(screen.getByLabelText('Enemy instance level Level')).toHaveValue(3);
    expect(screen.getByLabelText('Enemy instance level Max')).toHaveValue(7);
    expect(screen.getByLabelText('Enemy instance group size Count')).toHaveValue(2);
    expect(screen.getByLabelText('Enemy instance group size Max')).toHaveValue(4);
    expect(screen.getByLabelText('Enemy instance spawn chance')).toHaveValue(25);
    expect(screen.getByLabelText('Enemy instance category')).toHaveValue('beast');
  });

  it('sends group edits through the instance property updater', () => {
    const updateProperty = vi.fn();
    renderDialog('instance', enemy, updateProperty);
    fireEvent.change(screen.getByLabelText('Enemy instance group size Max'), { target: { value: '5' } });
    fireEvent.change(screen.getByLabelText('Enemy instance spawn chance'), { target: { value: '40' } });
    expect(updateProperty).toHaveBeenCalledWith('number', '2,5');
    expect(updateProperty).toHaveBeenCalledWith('chance', '40');
  });
});
