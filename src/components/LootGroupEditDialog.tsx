
import React, { useContext, useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Sheet, Save, X, Tag, Layers, Shield, Check, Search, ChevronDown, ChevronRight } from 'lucide-react';
import Tooltip from '@/components/ui/tooltip';
import { useDraggableResizable } from '@/hooks/useDraggableResizable';
import type { ItemSummary } from '@/utils/items';
import ResizeHandle from '@/components/ResizeHandle';
import LootChancePicker from '@/components/LootChancePicker';
import LootRowsEditor from '@/components/LootRowsEditor';
import { HintLabel } from '@/components/ui/field-hint';
import { OptionalRangeField } from '@/components/ui/structured-inputs';
import ChoicePopover from '@/components/ui/choice-popover';
import AppContext from '@/context/AppContext';
import { useProjectReferences } from '@/hooks/useProjectReferences';
import {
  formatLootChance,
  formatLootRow,
  parseLootChance,
  parseLootValue,
  type LootRow,
} from '@/editor/lootChance';

type LootGroupEditDialogProps = {
  open: boolean;
  lootGroupItem: ItemSummary | null;
  lootGroupData: Record<string, unknown> | null;
  itemsList?: ItemSummary[];
  updateLootGroupField: (key: string, value: unknown) => void;
  onClose: () => void;
  onSave: () => void;
};

const safeString = (value: unknown) => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
};

const slugify = (value: string) =>
  value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');

const CollapsibleSection = ({
  title,
  icon: Icon,
  children,
  defaultOpen = true,
  className = ''
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) => {
  const [isOpen, setIsOpen] = React.useState(defaultOpen);

  return (
    <div className={`space-y-3 border-b border-border/50 pb-4 ${className}`}>
      <Button
        type="button"
        variant="ghost"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full h-auto flex items-center justify-between group py-2 px-0 hover:bg-transparent"
      >
        <h4 className="text-sm font-semibold flex items-center gap-2">
          <Icon className="w-4 h-4 text-orange-500" />
          {title}
        </h4>
        {isOpen ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        )}
      </Button>
      {isOpen && <div className="animate-in fade-in slide-in-from-top-1 duration-200">{children}</div>}
    </div>
  );
};

function LootGroupEditDialog(props: LootGroupEditDialogProps) {
  const { open, lootGroupItem, lootGroupData, itemsList = [], updateLootGroupField, onClose, onSave } = props;
  const appContext = useContext(AppContext);
  const projectPath = typeof appContext?.currentProjectPath === 'string' ? appContext.currentProjectPath : null;
  const statusOptions = useProjectReferences(projectPath, 'statuses');
  const appendStatus = (current: string, next: string) => current.trim() ? `${current.trim()}, ${next}` : next;
  const { position, size, dialogRef, handleHeaderMouseDown, handleResizeMouseDown } = useDraggableResizable({ id: 'loot_group_edit_dialog', initialWidth: 700, initialHeight: 500 });
  const [searchQuery, setSearchQuery] = useState('');

  const name = safeString(lootGroupData?.name ?? lootGroupItem?.name ?? '');
  const generatedId = safeString(lootGroupData?.id) || slugify(name || 'loot_group');
  const description = safeString(lootGroupData?.description ?? '');
  const selectedContents = (lootGroupData?.loot_contents as Record<string, number>) ?? {};
  const selectedContentIds = useMemo(() => new Set(Object.keys(selectedContents)), [selectedContents]);

  const availableItems = useMemo(() => {
    const filterValue = searchQuery.trim().toLowerCase();
    return itemsList
      .filter((item) => item.role !== 'loot_groups')
      .filter((item) => {
        if (!filterValue) return true;
        return [String(item.id), item.name, item.category]
          .join(' ')
          .toLowerCase()
          .includes(filterValue);
      });
  }, [itemsList, searchQuery]);

  const handleToggleContentItem = (itemId: number) => {
    const nextContents = { ...selectedContents };
    const key = String(itemId);
    if (nextContents[key] !== undefined) {
      delete nextContents[key];
    } else {
      nextContents[key] = 1;
    }
    updateLootGroupField('loot_contents', nextContents);
  };

  const handleContentQuantity = (itemId: number, value: string) => {
    const nextContents = { ...selectedContents };
    const key = String(itemId);
    const quantity = Number(value);
    if (!value || Number.isNaN(quantity) || quantity <= 0) {
      delete nextContents[key];
    } else {
      nextContents[key] = quantity;
    }
    updateLootGroupField('loot_contents', nextContents);
  };

  const requiresStatus = safeString(lootGroupData?.requires_status);
  const requiresLevel = safeString(lootGroupData?.requires_level);
  const quantityPerLevel = safeString(lootGroupData?.quantity_per_level);
  const lootChanceValue = safeString(lootGroupData?.loot_chance_value);
  const lootChanceFixed = lootGroupData?.loot_chance_fixed === true;
  const defaultChance = parseLootChance(lootChanceFixed ? 'fixed' : lootChanceValue);

  const handleDefaultChance = (value: ReturnType<typeof parseLootChance>) => {
    const stored = formatLootChance(value);
    updateLootGroupField('loot_chance_fixed', stored === 'fixed');
    updateLootGroupField('loot_chance_value', stored === 'fixed' ? '' : stored);
  };

  useEffect(() => {
    if (name && !lootGroupData?.id) {
      updateLootGroupField('id', generatedId);
    }
  }, [name, generatedId, lootGroupData?.id, updateLootGroupField]);

  // Helper: get loot entries as array
  const lootEntries: any[] = Array.isArray(lootGroupData?.loot)
    ? lootGroupData.loot as any[]
    : lootGroupData?.loot ? [lootGroupData.loot] : [];

  // Add new loot entry
  const handleAddLootEntry = () => {
    const newEntry = {
      'loot.id': '',
      'loot.chance': '',
      'loot.quantity': '',
      'loot.requires_status': '',
      'loot.requires_level': '',
      'loot.quantity_per_level': '',
      'status_loot': ''
    };
    updateLootGroupField('loot', [...lootEntries, newEntry]);
  };

  // Remove loot entry
  const handleRemoveLootEntry = (idx: number) => {
    const updated = lootEntries.filter((_, i) => i !== idx);
    updateLootGroupField('loot', updated);
  };

  // Update loot entry field
  const handleLootEntryField = (idx: number, key: string, value: string) => {
    const updated = lootEntries.map((entry, i) => i === idx ? { ...entry, [key]: value } : entry);
    updateLootGroupField('loot', updated);
  };

  const rowsFromData = (): LootRow[] => {
    if (lootEntries.length) {
      const rows: LootRow[] = [];
      for (const entry of lootEntries) {
        if (entry.status_loot) {
          const parsed = parseLootValue(String(entry.status_loot).split(',').slice(1).join(','));
          rows.push(...parsed);
          continue;
        }
        if (entry.loot) {
          rows.push(...parseLootValue(String(entry.loot)));
          continue;
        }
        const qty = String(entry['loot.quantity'] || '1').split(',').map((part: string) => part.trim());
        const min = Math.max(1, Number(qty[0]) || 1);
        rows.push({
          id: String(entry['loot.id'] || ''),
          chance: parseLootChance(entry['loot.chance'] || (lootChanceFixed ? 'fixed' : lootChanceValue) || '20'),
          quantityMin: min,
          quantityMax: qty[1] ? Math.max(min, Number(qty[1]) || min) : min,
          isTable: String(entry['loot.id'] || '').includes('/') || String(entry['loot.id'] || '').endsWith('.txt'),
        });
      }
      return rows;
    }
    return Object.entries(selectedContents).map(([id, qty]) => {
      const min = Math.max(1, Number(qty) || 1);
      return {
        id,
        chance: defaultChance,
        quantityMin: min,
        quantityMax: min,
        isTable: false,
      } as LootRow;
    });
  };

  const handleRowsChange = (rows: LootRow[]) => {
    const entries = rows.filter((row) => row.id.trim()).map((row) => (
      row.isTable
        ? { loot: row.id }
        : { loot: formatLootRow(row) }
    ));
    updateLootGroupField('loot', entries);
    const contents: Record<string, number> = {};
    for (const row of rows) {
      if (!row.isTable && row.id && row.id !== 'currency') contents[row.id] = row.quantityMax || row.quantityMin || 1;
    }
    updateLootGroupField('loot_contents', contents);
  };

  // ESC key closes dialog
  React.useEffect(() => {
    if (!open) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      style={{ zIndex: 100 }}
      className="fixed inset-0 flex items-center justify-center select-none pointer-events-none"
    >
      {/* No black tint background */}
      {/* Draggable, resizable dialog */}
      <div
        ref={dialogRef}
        className="bg-background border border-border rounded-lg flex flex-col shadow-xl pointer-events-auto"
        style={{
          position: 'fixed',
          left: `${position.x}px`,
          top: `${position.y}px`,
          width: `${size.width}px`,
          height: `${size.height}px`,
          zIndex: 101,
        }}
        onClick={e => e.stopPropagation()}
      >
        {/* Header: draggable area, title, close icon */}
        <div
          className="sticky top-0 z-10 border-b border-border/50 bg-background px-6 py-3 flex items-center gap-2 cursor-move select-none"
          onMouseDown={handleHeaderMouseDown}
        >
          <Sheet className="w-5 h-5 text-slate-700 dark:text-slate-200" />
          <span className="text-lg font-semibold flex-1">Edit Item Group</span>
          <Tooltip content="Close">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="ml-2 h-auto w-auto p-1 rounded hover:bg-muted/40 focus:outline-none focus:ring-2 focus:ring-orange-400"
              onClick={onClose}
              aria-label="Close"
              tabIndex={0}
            >
              <X className="w-5 h-5 text-muted-foreground" />
            </Button>
          </Tooltip>
        </div>


        {/* Content */}
        <div className="flex-1 overflow-y-auto space-y-4 px-6 py-4">
          <CollapsibleSection title="Identity" icon={Tag}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <HintLabel className="text-xs font-medium text-muted-foreground" hint={"Set the display name for this item group. This name helps generate the loot group ID and file name."}>Name</HintLabel>
                </div>
                <Input
                  value={name}
                  onChange={(event) => updateLootGroupField('name', event.target.value)}
                  placeholder="Item group name"
                  className="h-10"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <HintLabel className="text-xs font-medium text-muted-foreground" hint={"Optional notes or author-facing description for this loot group."}>Description (optional)</HintLabel>
                </div>
                <Input
                  value={description}
                  onChange={(event) => updateLootGroupField('description', event.target.value)}
                  placeholder="Describe this loot group"
                  className="h-10"
                />
              </div>
            </div>
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <HintLabel className="text-xs font-medium text-muted-foreground" hint={"This ID is automatically generated from the group name and cannot be edited directly."}>Loot Group ID</HintLabel>
              </div>
              <Input value={generatedId} readOnly className="h-10 bg-muted/10 text-muted-foreground" />
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Contents" icon={Layers}>
            <div className="grid gap-3 md:grid-cols-2">
              <div className="space-y-2 md:col-span-2">
                <div className="flex items-center gap-2">
                  <HintLabel className="text-xs font-medium text-muted-foreground" hint={"Filter the user-created items list by ID, name, or category."}>Search items</HintLabel>
                </div>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    value={searchQuery}
                    onChange={(event) => setSearchQuery(event.target.value)}
                    width="full" placeholder="Search by name or category"
                    className="h-10 pl-10"
                  />
                </div>
              </div>
            </div>
            <div className="overflow-auto rounded border border-border bg-background">
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-border/70 bg-muted/30">
                  <tr>
                    <th className="p-2 w-10" />
                    <th className="p-2 w-16">Icon</th>
                    <th className="p-2">ID</th>
                    <th className="p-2">Name</th>
                    <th className="p-2">Category</th>
                    <th className="p-2 w-28">Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {availableItems.map((item) => {
                    const selected = selectedContentIds.has(String(item.id));
                    return (
                      <tr key={item.filePath} className={`border-b border-border/50 ${selected ? 'bg-orange-50' : ''}`}>
                        <td className="p-2">
                          <Checkbox
                            checked={selected}
                            onCheckedChange={() => handleToggleContentItem(item.id)}
                            className="h-4 w-4 rounded border-border text-orange-500"
                          />
                        </td>
                        <td className="p-2">
                          <div className="w-8 h-8 rounded bg-muted/60 flex items-center justify-center text-[10px] uppercase text-muted-foreground">
                            {item.name.charAt(0) || '#'}
                          </div>
                        </td>
                        <td className="p-2 text-xs font-medium text-slate-700">{item.id}</td>
                        <td className="p-2 text-xs text-slate-700">{item.name}</td>
                        <td className="p-2 text-xs text-muted-foreground">{item.category || 'Unknown'}</td>
                        <td className="p-2">
                          <Input
                            value={safeString(selectedContents[String(item.id)])}
                            onChange={(event) => handleContentQuantity(item.id, event.target.value)}
                            placeholder="1"
                            className="h-9 text-xs"
                            disabled={!selected}
                          />
                        </td>
                      </tr>
                    );
                  })}
                  {availableItems.length === 0 && (
                    <tr>
                      <td colSpan={6} className="p-4 text-xs text-muted-foreground">
                        No items found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="pt-3">
              <Label className="mb-2 block text-xs font-medium text-muted-foreground">Drop chances</Label>
              <LootRowsEditor
                rows={rowsFromData()}
                onChange={handleRowsChange}
                items={availableItems}
              />
            </div>
          </CollapsibleSection>

          <CollapsibleSection title="Conditions" icon={Shield}>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <HintLabel className="text-xs font-medium text-muted-foreground" hint={"Enter a campaign status ID that must be active for this loot to drop."}>Required status</HintLabel>
                </div>
                <div className="flex items-center gap-1">
                  <Input
                    value={requiresStatus}
                    onChange={(event) => updateLootGroupField('requires_status', event.target.value)}
                    placeholder="Choose a status"
                    className="h-10"
                  />
                  {statusOptions.length > 0 && (
                    <ChoicePopover
                      options={statusOptions}
                      value=""
                      searchLabel="statuses"
                      align="right"
                      trigger={(open, toggle) => (
                        <Button type="button" variant="outline" size="icon" aria-label="Choose loot requires status" aria-expanded={open} onClick={toggle}>
                          <Search className="h-4 w-4" />
                        </Button>
                      )}
                      onSelect={(value) => updateLootGroupField('requires_status', appendStatus(requiresStatus, value))}
                    />
                  )}
                </div>
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <HintLabel className="text-xs font-medium text-muted-foreground" hint={"Specify a player level range in the form min,max for this loot to be eligible."}>Required level</HintLabel>
                </div>
                <OptionalRangeField
                  value={requiresLevel}
                  onChange={(value) => updateLootGroupField('requires_level', value)}
                  ariaLabel="Required level"
                  firstLabel="Minimum"
                  secondLabel="Maximum"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <HintLabel className="text-xs font-medium text-muted-foreground" hint={"Enter a min,max pair to add scaled quantity based on player level."}>Quantity per level</HintLabel>
                </div>
                <OptionalRangeField
                  value={quantityPerLevel}
                  onChange={(value) => updateLootGroupField('quantity_per_level', value)}
                  ariaLabel="Quantity per level"
                  firstLabel="Minimum"
                  secondLabel="Maximum"
                />
              </div>
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <HintLabel className="text-xs font-medium text-muted-foreground" hint={"loot chance used when a row has no chance of its own. Always is fixed."}>Default chance</HintLabel>
                </div>
                <LootChancePicker value={defaultChance} onChange={handleDefaultChance} />
              </div>
            </div>
          </CollapsibleSection>

        </div>

        {/* Resize handle */}
        <ResizeHandle onMouseDown={handleResizeMouseDown} />

        {/* Footer: Save icon-only button with tooltip */}
        <div className="flex justify-end px-6 pb-4">
          <Tooltip content="Save Item Group">
            <Button
              type="button"
              className="h-auto p-2 rounded bg-orange-500 hover:bg-orange-600 text-white shadow focus:outline-none focus:ring-2 focus:ring-orange-400"
              onClick={onSave}
              aria-label="Save Item Group"
            >
              <Save className="w-5 h-5" />
            </Button>
          </Tooltip>
        </div>
      </div>
    </div>
  );
}

export default LootGroupEditDialog;
