import React from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import Tooltip from '@/components/ui/tooltip';
import { Apple, Book, Folder, Key, Layers, Settings, Sheet, Sword } from 'lucide-react';
import { ITEM_ROLE_META, ITEM_ROLE_SELECTIONS } from '@/editor/itemRoles';
import type { ItemRole, ItemResourceSubtype } from '@/editor/itemRoles';
import ElementContextMenu from '@/components/ElementContextMenu';
import ListAddButton from '@/components/ListAddButton';
import ListItemTooltip from '@/components/ListItemTooltip';
import { openEngineStudio } from '@/components/studio/engineStudio';
import { usePowerIconAtlas } from '@/context/PowerIconAtlasContext';

type ItemEntry = {
  id: number;
  name: string;
  category: string;
  filePath: string;
  fileName: string;
  role: ItemRole;
  resourceSubtype?: ItemResourceSubtype;
  icon?: string;
};

const CategoryIcon = ({ roleId, className }: { roleId: ItemRole; className?: string }) => {
  switch (roleId) {
    case 'equipment': return <Sword className={className} />;
    case 'consumable': return <Apple className={className} />;
    case 'quest': return <Key className={className} />;
    case 'resource': return <Layers className={className} />;
    case 'book': return <Book className={className} />;
    case 'loot_groups': return <Sheet className={className} />;
    default: return <Folder className={className} />;
  }
};

const getCategoryColor = (roleId: ItemRole) => {
  switch (roleId) {
    case 'equipment': return 'text-orange-500';
    case 'consumable': return 'text-emerald-600 dark:text-emerald-400';
    case 'quest': return 'text-amber-600 dark:text-amber-400';
    case 'resource': return 'text-purple-600 dark:text-purple-400';
    case 'book': return 'text-blue-600 dark:text-blue-400';
    default: return 'text-muted-foreground';
  }
};

const orderedRoles: ItemRole[] = [
  ...ITEM_ROLE_SELECTIONS.map(r => r.id).filter((id) => id !== 'loot_groups'),
  'loot_groups',
  'unspecified'
];

type SidebarItemsPanelProps = {
  itemsList: ItemEntry[];
  onOpenItemEdit: (item: ItemEntry) => void;
  onDuplicateItem: (item: ItemEntry) => void;
  onDeleteItem: (item: ItemEntry) => void;
  onAddItem: () => void;
};

const SidebarItemsPanel = ({
  itemsList,
  onOpenItemEdit,
  onDuplicateItem,
  onDeleteItem,
  onAddItem
}: SidebarItemsPanelProps) => {
  const { previewIcon } = usePowerIconAtlas();
  const [query, setQuery] = React.useState('');
  const q = query.trim().toLowerCase();
  const visibleItems = q
    ? itemsList.filter((item) => item.name.toLowerCase().includes(q))
    : itemsList;

  return (
    <div className="flex flex-col flex-1">
      <div className="flex items-center justify-between gap-2 px-1 py-1.5">
        <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Items</div>
      </div>
      <div className="flex items-center gap-1.5 px-1 pb-1.5">
        <Input
          width="full"
          className="h-7 text-xs flex-1 min-w-0"
          placeholder="Search..."
          aria-label="Search items"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Tooltip content="Item Settings" side="bottom">
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Item Settings"
            className="h-7 w-7 shrink-0 text-muted-foreground"
            onClick={() => openEngineStudio('items')}
          >
            <Settings className="w-3.5 h-3.5" />
          </Button>
        </Tooltip>
        <ListAddButton label="Add Item" onClick={onAddItem} />
      </div>
      <div className="flex-1 min-h-0 flex flex-col gap-3">
        {itemsList.length === 0 ? (
          <div className="h-full border border-dashed border-border rounded-md flex items-center justify-center text-sm text-muted-foreground px-4 text-center">
            No items yet. Use the Add control to create your first item.
          </div>
        ) : visibleItems.length === 0 ? (
          <div className="px-2 py-4 text-center text-xs text-muted-foreground">No matching items.</div>
        ) : (
          <div className="flex flex-col gap-0.5 overflow-y-auto pr-1">
            {orderedRoles.map((roleId) => {
              const items = visibleItems.filter((item) => item.role === roleId);
              if (items.length === 0) return null;
              const meta = ITEM_ROLE_META[roleId] ?? ITEM_ROLE_META.unspecified;
              return (
                <React.Fragment key={roleId}>
                  <div className="px-1.5 pt-2 pb-0.5 first:pt-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    {meta.label}
                  </div>
                  {items.map((item) => {
                    const iconPreview = previewIcon(item.icon);
                    return (
                      <ElementContextMenu
                        key={item.id}
                        elementType="item"
                        onEdit={() => onOpenItemEdit(item)}
                        onDuplicate={() => onDuplicateItem(item)}
                        onDelete={() => onDeleteItem(item)}
                      >
                        <ListItemTooltip item={{ id: item.id, name: item.name }}>
                          <button
                            type="button"
                            className="group w-full box-border rounded px-1.5 py-1 hover:bg-background transition-colors cursor-pointer select-none flex items-center gap-1.5 text-xs text-left"
                            onClick={() => onOpenItemEdit(item)}
                          >
                            {iconPreview ? (
                              <span
                                role="img"
                                aria-label={`${item.name} icon`}
                                className="h-3.5 w-3.5 flex-shrink-0 bg-contain bg-center bg-no-repeat"
                                style={{ backgroundImage: `url("${iconPreview}")`, imageRendering: 'pixelated' }}
                              />
                            ) : (
                              <CategoryIcon roleId={roleId} className={`w-3.5 h-3.5 flex-shrink-0 ${getCategoryColor(roleId)}`} />
                            )}
                            <span className="flex-1 min-w-0 truncate text-foreground">{item.name}</span>
                          </button>
                        </ListItemTooltip>
                      </ElementContextMenu>
                    );
                  })}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default SidebarItemsPanel;
