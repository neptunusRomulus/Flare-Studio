import React from 'react';
import SidebarItemsPanel from '@/components/SidebarItemsPanel';
import type { ItemRole, ItemResourceSubtype } from '@/editor/itemRoles';

type ItemSummary = {
  id: number;
  name: string;
  category: string;
  filePath: string;
  fileName: string;
  role: ItemRole;
  resourceSubtype?: ItemResourceSubtype;
  icon?: string;
};

type Props = {
  itemsList: ItemSummary[];
  handleOpenItemEdit: (item: ItemSummary) => void;
  handleDuplicateItem: (item: ItemSummary) => void;
  handleDeleteItem: (item: ItemSummary) => void;
  handleOpenItemDialog: () => void;
};

const SidebarItemsArea: React.FC<Props> = ({
  itemsList,
  handleOpenItemEdit,
  handleDuplicateItem,
  handleDeleteItem,
  handleOpenItemDialog
}) => {
  return (
    <SidebarItemsPanel
      itemsList={itemsList}
      onOpenItemEdit={handleOpenItemEdit}
      onDuplicateItem={handleDuplicateItem}
      onDeleteItem={handleDeleteItem}
      onAddItem={handleOpenItemDialog}
    />
  );
};

export default SidebarItemsArea;
