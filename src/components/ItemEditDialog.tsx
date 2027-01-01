import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import * as SliderPrimitive from '@radix-ui/react-slider';
import { Button } from '@/components/ui/button';
import useEventScripts from '@/hooks/useEventScripts';
import EventScriptPicker from '@/components/events/EventScriptPicker';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import Tooltip from '@/components/ui/tooltip';
import EditorPropertyList from '@/components/EditorPropertyList';
import { extraItemPropertyKeys } from '@/editor/itemFileHydrate';
import { useDraggableResizable } from '@/hooks/useDraggableResizable';
import { Apple, Book, Check, ChevronDown, ChevronRight, Coins, Folder, Gift, Hammer, Key, Layers, Save, Search, Shield, Sparkles, Sword, Tag, Trash2, Volume2, X, Zap } from 'lucide-react';
import { ITEM_ROLE_META, ITEM_ROLE_SELECTIONS, RESOURCE_SUBTYPE_META } from '@/editor/itemRoles'
import { bookRelPath, DEFAULT_BOOK_TEMPLATE } from '@/editor/bookFile'
import { OPEN_BOOK_EVENT } from '@/components/BookEditorView';
import type { ItemResourceSubtype } from '@/editor/itemRoles'
import { useAppContext } from '@/context/AppContext';
import { ITEM_RANDOM_DIR } from '@/editor/itemRandomizer';
import { openEngineStudio } from '@/components/studio/engineStudio';
import { askConfirm } from '@/components/ui/inline-confirm';
import ResizeHandle from '@/components/ResizeHandle';
import { FieldHint, HintIcon } from '@/components/ui/field-hint';
import ChoicePopover from '@/components/ui/choice-popover';
import { ReferenceField, ReferenceListField } from '@/components/ui/reference-field';
import { useProjectReferences } from '@/hooks/useProjectReferences';
import { usePowerIconAtlas } from '@/context/PowerIconAtlasContext';
import { DEFAULT_ITEM_QUALITIES, loadItemQualities, type ItemQuality } from '@/editor/itemQualities';
import ItemGamePreview from '@/components/ItemGamePreview';
import IconLibraryDialog from '@/components/ui/icon-library-dialog';

const EMPTY_POWER = '__empty__';

type StatPair = { stat: string; value: string };

const parseStatPairs = (raw: string): StatPair[] => raw
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    const comma = line.indexOf(',');
    if (comma < 0) return { stat: line, value: '' };
    return { stat: line.slice(0, comma).trim(), value: line.slice(comma + 1).trim() };
  });

const serializeStatPairs = (rows: StatPair[]): string => rows
  .filter((row) => row.stat.trim() || row.value.trim())
  .map((row) => (row.value.trim() ? `${row.stat.trim()},${row.value.trim()}` : row.stat.trim()))
  .join('\n');

const useEditableRows = <T,>(value: string, parse: (raw: string) => T[]) => {
  const parsed = parse(value);
  const [draftRows, setDraftRows] = useState<T[] | null>(null);
  useEffect(() => {
    setDraftRows(null);
  }, [value]);
  return [draftRows ?? parsed, setDraftRows] as const;
};


type RowColumn = {
  kind: 'reference' | 'number' | 'text';
  options?: { value: string; label: string; hint?: string }[];
  ariaLabel: string;
  placeholder?: string;
  searchLabel?: string;
  optional?: boolean;
  className?: string;
};

const parseCommaRows = (raw: string, columns: number): string[][] => raw
  .split(/\r?\n/)
  .map((line) => line.trim())
  .filter(Boolean)
  .map((line) => {
    const parts = line.split(',');
    return Array.from({ length: columns }, (_, index) => (parts[index] ?? '').trim());
  });

const serializeCommaRows = (rows: string[][], columns: number): string => rows
  .map((cells) => {
    const next = Array.from({ length: columns }, (_, index) => (cells[index] ?? '').trim());
    while (next.length > 1 && next[next.length - 1] === '') next.pop();
    return next.join(',');
  })
  .filter((line) => line.replace(/,/g, '').trim() !== '')
  .join('\n');

const AbsorbField = ({ value, onChange }: { value: string; onChange: (value: string) => void }) => {
  const [min = '', max = ''] = parseCommaRows(value, 2)[0] || ['', ''];
  const update = (nextMin: string, nextMax: string) => {
    const a = nextMin.trim();
    const b = nextMax.trim();
    onChange(a || b ? (b ? `${a},${b}` : a) : '');
  };
  return (
    <div className="flex items-center gap-1.5">
      <Input
        type="text"
        inputMode="decimal"
        aria-label="Absorb minimum"
        value={min}
        onChange={(e) => update(e.target.value, max)}
        placeholder="Minimum"
        className="h-8 min-w-0 flex-1"
      />
      <Input
        type="text"
        inputMode="decimal"
        aria-label="Absorb maximum"
        value={max}
        onChange={(e) => update(min, e.target.value)}
        placeholder="Maximum"
        className="h-8 min-w-0 flex-1"
      />
    </div>
  );
};

const CommaRowsField = ({
  value,
  onChange,
  columns,
  addLabel,
  removeAriaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  columns: RowColumn[];
  addLabel: string;
  removeAriaLabel: string;
}) => {
  const [rows, setRows] = useEditableRows(value, (raw) => parseCommaRows(raw, columns.length));
  const updateCell = (rowIndex: number, columnIndex: number, next: string) => {
    const nextRows = rows.map((row, index) => (index === rowIndex ? row.map((cell, col) => (col === columnIndex ? next : cell)) : row));
    setRows(nextRows);
    onChange(serializeCommaRows(nextRows, columns.length));
  };
  const addRow = () => setRows([...rows, columns.map(() => '')]);
  const removeRow = (index: number) => {
    const nextRows = rows.filter((_, rowIndex) => rowIndex !== index);
    setRows(nextRows);
    onChange(serializeCommaRows(nextRows, columns.length));
  };
  return (
    <div className="space-y-1.5">
      {rows.map((row, rowIndex) => (
        <div key={rowIndex} className="flex items-start gap-1.5">
          {columns.map((column, columnIndex) => {
            const label = rowIndex === 0 ? column.ariaLabel : `${column.ariaLabel} ${rowIndex + 1}`;
            return column.kind === 'reference' ? (
              <ReferenceField
                key={columnIndex}
                value={row[columnIndex] || ''}
                onChange={(next) => updateCell(rowIndex, columnIndex, next)}
                options={column.options || []}
                searchLabel={column.searchLabel || column.ariaLabel}
                placeholder={column.placeholder || 'Choose…'}
                ariaLabel={label}
                className={`min-w-0 flex-1 ${column.className || ''}`}
              />
            ) : (
              <Input
                key={columnIndex}
                type="text"
                inputMode={column.kind === 'number' ? 'decimal' : undefined}
                aria-label={label}
                value={row[columnIndex] || ''}
                onChange={(e) => updateCell(rowIndex, columnIndex, e.target.value)}
                placeholder={column.placeholder}
                className={`h-8 min-w-0 ${column.className || 'w-16'} shrink-0`}
              />
            );
          })}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label={removeAriaLabel}
            className="h-8 w-8 shrink-0"
            onClick={() => removeRow(rowIndex)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" className="h-7 px-1.5 text-xs text-muted-foreground" onClick={addRow}>
        + {addLabel}
      </Button>
    </div>
  );
};

const parseCraftingRows = (raw: string): Array<{ item: string; quantity: string }> => {
  const text = raw.trim();
  if (!text) return [];
  if (text.includes(':')) {
    return text
      .split(/[\n,]/)
      .map((part) => part.trim())
      .filter(Boolean)
      .map((part) => {
        const colon = part.indexOf(':');
        return colon < 0
          ? { item: part, quantity: '' }
          : { item: part.slice(0, colon).trim(), quantity: part.slice(colon + 1).trim() };
      });
  }
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const comma = line.indexOf(',');
      return comma < 0
        ? { item: line, quantity: '' }
        : { item: line.slice(0, comma).trim(), quantity: line.slice(comma + 1).trim() };
    });
};

const CraftingItemsField = ({
  value,
  onChange,
  options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; hint?: string }[];
}) => {
  const [rows, setRows] = useEditableRows(value, parseCraftingRows);
  const serialize = (nextRows: Array<{ item: string; quantity: string }>) => nextRows
    .filter((row) => row.item.trim() || row.quantity.trim())
    .map((row) => (row.quantity.trim() ? `${row.item.trim()}:${row.quantity.trim()}` : row.item.trim()))
    .join(',');
  const updateRow = (index: number, patch: Partial<{ item: string; quantity: string }>) => {
    const nextRows = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    setRows(nextRows);
    onChange(serialize(nextRows));
  };
  return (
    <div className="space-y-1.5">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <ReferenceField
            value={row.item}
            onChange={(item) => updateRow(index, { item })}
            options={options}
            searchLabel="crafting items"
            placeholder="Choose an item"
            ariaLabel={index === 0 ? 'Required item' : `Required item ${index + 1}`}
            className="min-w-0 flex-1"
          />
          <Input
            type="text"
            inputMode="numeric"
            aria-label={index === 0 ? 'Required items quantity' : `Required items quantity ${index + 1}`}
            value={row.quantity}
            onChange={(e) => updateRow(index, { quantity: e.target.value })}
            placeholder="1"
            className="h-8 w-16 shrink-0"
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Remove required item"
            className="h-8 w-8 shrink-0"
            onClick={() => onChange(serialize(rows.filter((_, rowIndex) => rowIndex !== index)))}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-1.5 text-xs text-muted-foreground"
        onClick={() => setRows([...rows, { item: '', quantity: '' }])}
      >
        + Add required item
      </Button>
    </div>
  );
};

const StatPairListField = ({
  value,
  onChange,
  options,
  searchLabel,
  statPlaceholder,
  statAriaLabel,
  valueAriaLabel,
  addLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string; hint?: string }[];
  searchLabel: string;
  statPlaceholder: string;
  statAriaLabel: string;
  valueAriaLabel: string;
  addLabel: string;
}) => {
  const [rows, setRows] = useEditableRows(value, parseStatPairs);
  const updateRow = (index: number, patch: Partial<StatPair>) => {
    const nextRows = rows.map((row, i) => (i === index ? { ...row, ...patch } : row));
    setRows(nextRows);
    onChange(serializeStatPairs(nextRows));
  };
  const addRow = () => setRows([...rows, { stat: '', value: '' }]);
  const removeRow = (index: number) => {
    const nextRows = rows.filter((_, i) => i !== index);
    setRows(nextRows);
    onChange(serializeStatPairs(nextRows));
  };
  return (
    <div className="space-y-1.5">
      {rows.map((row, index) => (
        <div key={index} className="flex items-center gap-1.5">
          <ReferenceField
            value={row.stat}
            onChange={(stat) => updateRow(index, { stat })}
            options={options}
            searchLabel={searchLabel}
            placeholder={statPlaceholder}
            ariaLabel={statAriaLabel}
            className="flex-1"
          />
          <Input
            type="text"
            inputMode="decimal"
            aria-label={valueAriaLabel}
            value={row.value}
            onChange={(e) => updateRow(index, { value: e.target.value })}
            placeholder="0"
            className="h-8 w-16 shrink-0"
          />
          <Button
            type="button"
            size="icon"
            variant="ghost"
            aria-label="Remove stat requirement"
            className="h-8 w-8 shrink-0"
            onClick={() => removeRow(index)}
          >
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" className="h-7 px-1.5 text-xs text-muted-foreground" onClick={addRow}>
        + {addLabel}
      </Button>
    </div>
  );
};

const ItemQualityPicker = ({
  qualities,
  value,
  onChange,
}: {
  qualities: ItemQuality[];
  value: string;
  onChange: (id: string) => void;
}) => {
  const foundIndex = qualities.findIndex((quality) => quality.id === value);
  const index = foundIndex >= 0 ? foundIndex : 0;
  const selected = qualities[index] ?? qualities[0];
  const max = Math.max(0, qualities.length - 1);
  const color = selected?.color || '#ffffff';
  return (
    <div className="space-y-1.5">
      <SliderPrimitive.Root
        aria-label="Quality (Rarity)"
        value={[index]}
        min={0}
        max={Math.max(1, max)}
        step={1}
        disabled={qualities.length <= 1}
        onValueChange={(values) => {
          const quality = qualities[values[0] ?? 0];
          if (quality) onChange(quality.id);
        }}
        className="relative flex h-6 w-full touch-none select-none items-center"
      >
        <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full border border-border/60 bg-muted">
          <SliderPrimitive.Range
            className="absolute h-full transition-colors"
            style={{ backgroundColor: color }}
          />
        </SliderPrimitive.Track>
        <div className="pointer-events-none absolute inset-x-0 top-1/2 flex -translate-y-1/2 items-center justify-between px-1">
          {qualities.map((quality, stopIndex) => (
            <span
              key={quality.id || 'none'}
              className="h-2 w-2 rounded-full border transition-colors"
              style={{
                backgroundColor: quality.color,
                borderColor: stopIndex === index ? quality.color : 'hsl(var(--background))',
                opacity: stopIndex === index ? 1 : 0.65,
              }}
            />
          ))}
        </div>
        <SliderPrimitive.Thumb
          aria-label={selected?.name || selected?.id || 'Quality'}
          className="block h-4 w-4 rounded-full border-2 bg-background shadow-md transition-transform duration-150 hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
          style={{ borderColor: color, boxShadow: `0 0 0 3px ${color}22` }}
        />
      </SliderPrimitive.Root>
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="font-medium" style={{ color }}>
          {selected?.name || selected?.id || 'None'}
        </span>
        <span className="tabular-nums text-muted-foreground">
          {index + 1} / {qualities.length}
        </span>
      </div>
    </div>
  );
};

const RoleIcon = ({ roleId, className }: { roleId: string; className?: string }) => {
  switch (roleId) {
    case 'equipment': return <Sword className={className} />;
    case 'consumable': return <Apple className={className} />;
    case 'quest': return <Key className={className} />;
    case 'resource': return <Layers className={className} />;
    case 'book': return <Book className={className} />;
    default: return <Folder className={className} />;
  }
};


type EditingItem = {
  id?: number;
  name?: string;
  flavor?: string;
  icon?: string;
  level?: number;
  quality?: string;
  no_stash?: string;
  quest_item?: boolean;
  pickup_status?: string;
  price?: string | number;
  price_per_level?: string | number;
  price_sell?: string | number;
  max_quantity?: number;
  resourceSubtype?: string;
  role?: string;
  item_type?: string;
  equip_flags?: string;
  requires_level?: string;
  requires_stat?: string;
  requires_class?: string;
  disable_slots?: string;
  gfx?: string;
  bonus?: string;
  bonus_power_level?: string;
  dmg?: string;
  abs?: string;
  dmg_min?: string;
  dmg_max?: string;
  abs_min?: string;
  abs_max?: string;
  crafting_items?: string;
  soundfx_craft?: string;
  soundfx_craft_override?: boolean | string;
  power?: string;
  power_desc?: string;
  replace_power?: string;
  script?: string;
  book?: string;
  book_is_readable?: boolean;
  soundfx?: string;
  stepfx?: string;
  loot_animation?: string;
  randomizer_def?: string;
  loot_drops_max?: number | '';
  [key: string]: unknown;
};

type FieldValue = string | number | boolean | Record<string, unknown> | null | undefined;

type ItemEditDialogProps = {
  showItemEditDialog: boolean;
  editingItem: EditingItem | null;
  updateEditingItemField: (key: string, value: FieldValue) => void;
  handleCloseItemEdit: () => void;
  handleSaveItemEdit: () => void;
  onDeleteItem?: (item: { id: number; name: string; filePath: string }, anchor?: { left: number; top: number; width: number; height: number }) => Promise<boolean | void>;
};

const ITEM_SECTION_SEARCH_TEXT: Record<string, string> = {
  'Identity': 'name description icon level quality rarity role custom quality flavor',
  'Trade and Inventory Properties': 'stash private shared buy price sell price max stack size no_stash price_sell max_quantity',
  'Equipment and Requirements': 'item type equipment slot equip flags requires level requires stat requires class disable slots gfx animation item_type equip_flags requires_level requires_stat requires_class disable_slots',
  'Bonuses and Effects': 'bonus stat bonuses bonus power level bonus skill level skill bonus_power_level power',
  'Crafting': 'required items crafting sound override crafting sound crafting_items soundfx_craft soundfx_craft_override recipe',
  'Usage and Power': 'damage absorb minimum damage maximum damage minimum absorb maximum absorb advanced damage scaling item use skill used power description skill description replace power action bar skill swap script dmg abs dmg_min dmg_max abs_min abs_max power power_desc replace_power script',
  'Quest Item Settings': 'quest item pickup status quest_item pickup_status',
  'Book / Lore': 'book lore book file read readable book_is_readable',
  'Visual and Audio': 'loot animation sound fx step fx loot_animation soundfx step_fx',
  'Random Variants and Drop Limit': 'randomization random variants random variant table loot drop limit max copies per loot roll loot_drops_max randomizer_def no limit',
};

const sectionMatchesQuery = (title: string, searchText: string, query: string) => {
  const q = query.trim().toLowerCase();
  return !q || `${title} ${searchText}`.toLowerCase().includes(q);
};

const CollapsibleSection = ({
  title,
  icon: Icon,
  children,
  defaultOpen = false,
  className = "",
  searchQuery = "",
  searchText = ""
}: {
  title: string;
  icon: React.ElementType;
  children: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
  searchQuery?: string;
  searchText?: string;
}) => {
  const [isOpen, setIsOpen] = React.useState(defaultOpen);
  const forceOpen = searchQuery.trim().length > 0;
  const open = forceOpen || isOpen;

  if (!sectionMatchesQuery(title, searchText, searchQuery)) return null;

  return (
    <div className={`space-y-3 border-b border-border/50 pb-4 ${className}`}>
      <Button
        type="button"
        variant="ghost"
        aria-expanded={open}
        onClick={() => {
          if (!forceOpen) setIsOpen(!isOpen);
        }}
        className="w-full h-auto flex items-center justify-between group py-1 px-0 hover:bg-transparent"
      >
        <h4 className="text-sm font-semibold flex items-center gap-2">
          <Icon className="w-4 h-4 text-orange-500" />
          {title}
        </h4>
        {open ? (
          <ChevronDown className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        ) : (
          <ChevronRight className="w-4 h-4 text-muted-foreground group-hover:text-foreground transition-colors" />
        )}
      </Button>
      {open && <div className="animate-in fade-in slide-in-from-top-1 duration-200">{children}</div>}
    </div>
  );
};

const ItemEditDialog = (props: ItemEditDialogProps) => {
  const {
    showItemEditDialog,
    handleCloseItemEdit,
    handleSaveItemEdit,
    onDeleteItem
  } = props;
  const propEditingItem = props.editingItem;
  const updateEditingItemFieldProp = props.updateEditingItemField;
  const [itemQualities, setItemQualities] = useState<ItemQuality[]>(DEFAULT_ITEM_QUALITIES);
  const [searchQuery, setSearchQuery] = useState('');
  const [iconLibraryOpen, setIconLibraryOpen] = useState(false);
  const ctx = useAppContext();
  const { previewIcon } = usePowerIconAtlas();
  const currentProjectPath = typeof ctx.currentProjectPath === 'string' ? ctx.currentProjectPath : null;
  const powerOptions = useProjectReferences(currentProjectPath, 'powers');
  const soundOptions = useProjectReferences(currentProjectPath, 'sounds');
  const itemTypeOptions = useProjectReferences(currentProjectPath, 'itemTypes');
  const equipFlagOptions = useProjectReferences(currentProjectPath, 'equipFlags');
  const classOptions = useProjectReferences(currentProjectPath, 'classes');
  const animationOptions = useProjectReferences(currentProjectPath, 'animations');
  const statusOptions = useProjectReferences(currentProjectPath, 'statuses');
  const bookOptions = useProjectReferences(currentProjectPath, 'books');
  const statOptions = useProjectReferences(currentProjectPath, 'stats');
  const itemOptions = useProjectReferences(currentProjectPath, 'items');
  const damageTypeOptions = useProjectReferences(currentProjectPath, 'damageTypes');
  const randomizerTableOptions = useProjectReferences(currentProjectPath, 'itemRandomizers');
  const { scripts: eventScripts } = useEventScripts(currentProjectPath);
  const itemBaseline = React.useRef('');
  const itemOpen = React.useRef(false);
  const itemDeleteBusy = React.useRef(false);
  const activeItemKey = showItemEditDialog && propEditingItem
    ? `${propEditingItem.id ?? ''}|${propEditingItem.filePath ?? ''}`
    : '';
  // Keep item edits in this dialog. The parent only needs the latest draft when saving,
  // so we avoid lifting every keystroke through App-wide state.
  const [draftState, setDraftState] = useState<{ key: string; item: EditingItem | null }>(() => ({
    key: activeItemKey,
    item: propEditingItem,
  }));
  const displayedItem = showItemEditDialog && propEditingItem
    ? (draftState.key === activeItemKey && draftState.item ? draftState.item : propEditingItem)
    : null;
  const updateEditingItemField = React.useCallback((key: string, value: FieldValue) => {
    setDraftState((prev) => {
      const base = prev.key === activeItemKey && prev.item ? prev.item : propEditingItem;
      if (!base) return prev;
      return { key: activeItemKey, item: { ...base, [key]: value } as EditingItem };
    });
    updateEditingItemFieldProp(key, value);
  }, [activeItemKey, propEditingItem, updateEditingItemFieldProp]);
  useEffect(() => {
    if (!activeItemKey || !propEditingItem) {
      setDraftState((prev) => (prev.key === '' && prev.item === null ? prev : { key: '', item: null }));
      return;
    }
    setDraftState((prev) => (prev.key === activeItemKey ? prev : { key: activeItemKey, item: propEditingItem }));
  }, [activeItemKey, propEditingItem]);
  if (showItemEditDialog && propEditingItem && !itemOpen.current) {
    itemBaseline.current = JSON.stringify(propEditingItem);
    itemOpen.current = true;
  }
  if (!showItemEditDialog && itemOpen.current) itemOpen.current = false;
  const requestCloseItem = async () => {
    if (displayedItem && JSON.stringify(displayedItem) !== itemBaseline.current) {
      if (!(await askConfirm('Discard changes?'))) return;
    }
    handleCloseItemEdit();
  };
  const requestCloseRef = React.useRef(requestCloseItem);
  requestCloseRef.current = requestCloseItem;
  const {
    position,
    size,
    dialogRef,
    handleHeaderMouseDown,
    handleResizeMouseDown,
  } = useDraggableResizable({ id: 'item_edit_dialog', initialWidth: 900, initialHeight: 700 });

  useEffect(() => {
    setSearchQuery('');
  }, [showItemEditDialog, propEditingItem?.id, propEditingItem?.filePath]);

  useEffect(() => {
    if (!showItemEditDialog || !currentProjectPath) {
      setItemQualities(DEFAULT_ITEM_QUALITIES);
      return;
    }
    let cancelled = false;
    void loadItemQualities(currentProjectPath).then((qualities) => {
      if (!cancelled) setItemQualities(qualities);
    });
    return () => {
      cancelled = true;
    };
  }, [showItemEditDialog, currentProjectPath]);

  useEffect(() => {
    if (!showItemEditDialog) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') void requestCloseRef.current();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [showItemEditDialog]);

  if (!showItemEditDialog || !propEditingItem || !displayedItem) return null;
  const editingItem = displayedItem;

  const itemIconPreview = previewIcon(editingItem.icon);
  const qualityValue = editingItem.quality || '';
  const customQuality = qualityValue && !itemQualities.some((quality) => quality.id === qualityValue)
    ? { id: qualityValue, name: qualityValue, color: '#ffffff', overlayIcon: null }
    : null;
  const pickerQualities = customQuality ? [...itemQualities, customQuality] : itemQualities;
  const selectedQuality = pickerQualities.find((quality) => quality.id === qualityValue)
    ?? pickerQualities[0]
    ?? { id: '', name: 'None', color: '#ffffff', overlayIcon: null };
  const customQualityValue = customQuality?.id ?? '';
  const role = editingItem.role || 'unspecified';
  const isUnspecified = role === 'unspecified';
  const isEquipment = role === 'equipment' || isUnspecified;
  const isConsumable = role === 'consumable';
  const isQuest = role === 'quest';
  const isResource = role === 'resource';
  const isBook = role === 'book';
  const hasItemValue = (key: string) => {
    const value = editingItem[key];
    return Array.isArray(value) ? value.length > 0 : value != null && value !== '' && value !== false;
  };
  const hasAnyItemValue = (keys: string[]) => keys.some(hasItemValue);
  const showResource = isResource || hasItemValue('resourceSubtype');
  const showEquipment = isEquipment || hasAnyItemValue([
    'item_type', 'equip_flags', 'requires_level', 'requires_stat', 'requires_class', 'disable_slots', 'gfx',
  ]);
  const showBonuses = isEquipment || hasAnyItemValue(['bonus', 'bonus_power_level']);
  const showCrafting = isEquipment || hasAnyItemValue(['crafting_items', 'soundfx_craft', 'soundfx_craft_override']);
  const showUsage = isEquipment || isConsumable || hasAnyItemValue([
    'dmg', 'abs', 'dmg_min', 'dmg_max', 'abs_min', 'abs_max', 'power', 'power_desc', 'replace_power', 'script',
  ]);
  const showDamage = isEquipment || hasAnyItemValue(['dmg', 'abs']);
  const showDamageScaling = isEquipment || hasAnyItemValue(['dmg_min', 'dmg_max', 'abs_min', 'abs_max']);
  const showQuest = isQuest || hasAnyItemValue(['quest_item', 'pickup_status']);
  const showRandomization = !isQuest || hasItemValue('randomizer_def')
    || (hasItemValue('loot_drops_max') && editingItem.loot_drops_max !== 1);

  const extraItemKeys = extraItemPropertyKeys((editingItem || {}) as Record<string, unknown>);
  const extraItemSearchText = extraItemKeys.join(' ');
  const sectionSearchText = (title: string) => {
    if (title === 'Resource') {
      return `${Object.values(RESOURCE_SUBTYPE_META).map((meta) => `${meta.label} ${meta.hint}`).join(' ')} resource subtype resourceSubtype`;
    }
    if (title === 'Unknown fields') {
      return `${extraItemSearchText} unknown fields extra`;
    }
    return ITEM_SECTION_SEARCH_TEXT[title] ?? '';
  };
  const sectionEntries: Array<[boolean, string]> = [
    [true, 'Identity'],
    [true, 'Trade and Inventory Properties'],
    [showResource, 'Resource'],
    [showEquipment, 'Equipment and Requirements'],
    [showBonuses, 'Bonuses and Effects'],
    [showCrafting, 'Crafting'],
    [showUsage, 'Usage and Power'],
    [showQuest, 'Quest Item Settings'],
    [true, 'Book / Lore'],
    [true, 'Visual and Audio'],
    [showRandomization, 'Random Variants and Drop Limit'],
    [extraItemKeys.length > 0, 'Unknown fields'],
  ];
  const hasVisibleSectionMatch = sectionEntries.some(([visible, title]) => (
    visible && sectionMatchesQuery(title, sectionSearchText(title), searchQuery)
  ));
  const searchMatchesField = (...terms: string[]) => {
    const q = searchQuery.trim().toLowerCase();
    return Boolean(q) && terms.some((term) => term.toLowerCase().includes(q));
  };

  const dialogContent = (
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
        className="sticky top-0 z-10 border-b border-border/50 bg-background px-6 py-3 flex items-center gap-2 cursor-move select-none"
        onMouseDown={handleHeaderMouseDown}
      >
        <RoleIcon roleId={role} className="w-5 h-5 text-orange-500 flex-shrink-0" />
        <h3 className="text-lg font-semibold flex-1">Edit Item: {editingItem.name || 'Unknown'}</h3>
        <Button
          size="icon"
          variant="ghost"
          onClick={requestCloseItem}
          className="h-6 w-6 text-foreground/60 hover:text-foreground"
        >
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="px-6 pt-3">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" aria-hidden="true" />
          <Input
            width="full"
            aria-label="Search item fields"
            placeholder="Search fields..."
            value={searchQuery}
            onChange={(event) => setSearchQuery(event.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
      </div>

      <div className="shrink-0 px-6 pt-3">
        <ItemGamePreview item={editingItem} quality={selectedQuality} />
      </div>

      <div className="flex-1 overflow-y-auto space-y-4 px-6 py-4 [&::-webkit-scrollbar]:w-2 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-white/15 [&::-webkit-scrollbar-thumb]:rounded-full">
        {!hasVisibleSectionMatch && (
          <div className="py-8 text-center text-xs text-muted-foreground">No matching fields.</div>
        )}
        {/* Identity */}
        <CollapsibleSection title="Identity" searchQuery={searchQuery} searchText={sectionSearchText('Identity')} icon={Tag}>
          <div className="grid grid-cols-2 gap-3 items-start">
            <div className="space-y-2">
              <div className="flex flex-col gap-1">
                <Label className="text-xs text-muted-foreground font-normal">Name</Label>
                <Input
                  value={editingItem.name}
                  onChange={(e) => updateEditingItemField('name', e.target.value)}
                  placeholder="Item name"
                  className="h-8"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label className="text-xs text-muted-foreground font-normal">Description</Label>
                <Input
                  value={editingItem.flavor}
                  onChange={(e) => updateEditingItemField('flavor', e.target.value)}
                  placeholder="Item description shown in tooltips"
                  className="h-8"
                />
              </div>
              <div className="flex flex-col gap-1">
                <FieldHint hint="Pick how the item looks in inventories and tooltips.">
                  <Label className="text-xs text-muted-foreground font-normal">Icon</Label>
                </FieldHint>
                <div className="flex items-center gap-2">
                  <div
                    role="img"
                    aria-label="Item icon preview"
                    className="h-8 w-8 shrink-0 rounded-sm border border-border bg-muted/30 bg-contain bg-center bg-no-repeat"
                    style={itemIconPreview ? { backgroundImage: `url("${itemIconPreview}")`, imageRendering: 'pixelated' } : undefined}
                  />
                  <Input
                    value={editingItem.icon ?? ''}
                    onChange={(e) => updateEditingItemField('icon', e.target.value)}
                    placeholder="Choose an icon"
                    aria-label="Item icon ID"
                    className="h-8"
                  />
                  <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 text-xs" onClick={() => setIconLibraryOpen(true)}>
                    Library
                  </Button>
                </div>
              </div>
              <IconLibraryDialog
                open={iconLibraryOpen}
                onOpenChange={setIconLibraryOpen}
                title="Choose Item Icon"
                selectedIndex={/^\d+$/.test(editingItem.icon ?? '') ? Number(editingItem.icon) : null}
                onSelect={(index) => updateEditingItemField('icon', String(index))}
              />
              <div className="pt-2">
                <Label className="text-xs text-muted-foreground block mb-2 font-normal">Role</Label>
                <div className="flex flex-wrap gap-1.5">
                  {ITEM_ROLE_SELECTIONS.filter((roleOpt) => roleOpt.id !== 'loot_groups').map((roleOpt) => {
                    const isActive = (editingItem.role || 'unspecified') === roleOpt.id;
                    // const meta = ITEM_ROLE_META[roleOpt.id];
                    return (
                      <Tooltip key={roleOpt.id} content={roleOpt.description} side="bottom">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          className={`h-8 px-2 text-[11px] flex items-center gap-1.5 border-border bg-card transition-all ${isActive ? 'ring-1 ring-orange-500 border-orange-500 bg-orange-500/5' : 'hover:border-muted-foreground/60'}`}
                          onClick={() => updateEditingItemField('role', roleOpt.id)}
                        >
                          <RoleIcon roleId={roleOpt.id} className={`w-3.5 h-3.5 ${isActive ? 'text-orange-500' : 'text-muted-foreground'}`} />
                          <span className={isActive ? 'font-semibold' : ''}>{roleOpt.label}</span>
                        </Button>
                      </Tooltip>
                    );
                  })}
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className={`h-8 px-2 text-[11px] flex items-center gap-1.5 border-border bg-card transition-all ${(editingItem.role === 'unspecified' || !editingItem.role) ? 'ring-1 ring-orange-500 border-orange-500 bg-orange-500/5' : 'hover:border-muted-foreground/60'}`}
                    onClick={() => updateEditingItemField('role', 'unspecified')}
                  >
                    <Folder className={`w-3.5 h-3.5 ${(editingItem.role === 'unspecified' || !editingItem.role) ? 'text-orange-500' : 'text-muted-foreground'}`} />
                    <span>Unspecified</span>
                  </Button>
                </div>
              </div>
            </div>
            <div className="space-y-2">
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Level</Label>
                <Input
                  type="text"
                  value={editingItem.level}
                  onChange={(e) => updateEditingItemField('level', parseInt(e.target.value, 10) || 1)}
                  className="h-8 w-24"
                />
              </div>
              <div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground font-normal">Quality (Rarity)</Label>
                  <HintIcon hint={"Controls rarity color & overlay; does not affect stats."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <div className="space-y-2">
                  <ItemQualityPicker
                    qualities={pickerQualities}
                    value={qualityValue}
                    onChange={(quality) => updateEditingItemField('quality', quality)}
                  />
                  <details open={searchMatchesField('custom quality', 'quality') ? true : undefined} className="rounded-md border border-border/70 bg-muted/20 px-2 py-1.5">
                    <summary className="cursor-pointer text-[11px] text-muted-foreground">Use a custom quality</summary>
                    <div className="pt-1.5">
                      <Label className="text-xs font-normal">Custom quality</Label>
                      <Input
                        aria-label="Custom quality"
                        width="id"
                        className="h-8"
                        value={customQualityValue}
                        placeholder="e.g. legendary"
                        onChange={(event) => updateEditingItemField('quality', event.target.value)}
                      />
                    </div>
                  </details>
                </div>
              </div>
            </div>
          </div>
        </CollapsibleSection>

        {/* Trade and Inventory Properties */}
        <CollapsibleSection title="Trade and Inventory Properties" searchQuery={searchQuery} searchText={sectionSearchText('Trade and Inventory Properties')} icon={Coins}>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
            <div className="md:col-span-1">
              {(() => {
                const noStash = editingItem.no_stash || 'ignore';
                const allowPrivate = !(noStash === 'private' || noStash === 'all');
                const allowShared = !(noStash === 'shared' || noStash === 'all');
                const updateStash = (nextAllowPrivate: boolean, nextAllowShared: boolean) => {
                  let next: 'ignore' | 'private' | 'shared' | 'all';
                  if (nextAllowPrivate && nextAllowShared) next = 'ignore';
                  else if (!nextAllowPrivate && nextAllowShared) next = 'private';
                  else if (nextAllowPrivate && !nextAllowShared) next = 'shared';
                  else next = 'all';
                  updateEditingItemField('no_stash', next);
                };
                return (
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-medium">Stash</span>
                      <HintIcon hint={"Where this can be stored?"} side="right" className="w-4 h-4 text-muted-foreground" />
                    </div>
                    <div className="flex flex-col gap-1">
                      <Label className="flex items-center gap-2 text-xs font-normal text-foreground">
                        <Checkbox
                          className="h-4 w-4"
                          checked={allowPrivate}
                          onCheckedChange={(checked) => updateStash(checked === true, allowShared)}
                        />
                        <span className="leading-tight">
                          Private stash
                          <span className="block text-muted-foreground text-[11px]">Character-only storage</span>
                        </span>
                      </Label>
                      <Label className="flex items-center gap-2 text-xs font-normal text-foreground">
                        <Checkbox
                          className="h-4 w-4"
                          checked={allowShared}
                          onCheckedChange={(checked) => updateStash(allowPrivate, checked === true)}
                        />
                        <span className="leading-tight">
                          Shared stash
                          <span className="block text-muted-foreground text-[11px]">Account-wide storage</span>
                        </span>
                      </Label>
                    </div>
                    {editingItem.quest_item && (
                      <div className="text-[11px] text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 rounded px-2 py-1">
                        Quest items are not stashable by default. Adjust the checkboxes above if you want to allow stashing this quest item.
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="md:col-span-2">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <div>
                    <div className="flex items-center gap-1">
                      <Label className="text-xs text-muted-foreground font-normal">Buy Price</Label>
                      <HintIcon hint={"0 = vendors won't buy this item (unsellable). Accepts comma-separated per-level values and player_level scaling (for example player_level:10)."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                    </div>
                    <Input
                      type="text"
                      value={editingItem.price ?? ''}
                      onChange={(e) => updateEditingItemField('price', e.target.value)}
                      placeholder="Price"
                      className="h-8 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    />
                  </div>
                  <div>
                    {(() => {
                      const autoSell = editingItem.price_sell === '0' || editingItem.price_sell === '' || editingItem.price_sell === undefined;
                      return (
                        <>
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                              <Label className="text-xs text-muted-foreground font-normal">Sell Price</Label>
                              <HintIcon hint={"0 = use automatic sell price (price * vendor_ratio_sell). Accepts comma-separated per-level values and player_level scaling."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                            </div>
                            <Label className="flex items-center gap-1 text-[11px] font-normal text-muted-foreground">
                              <Checkbox
                                className="h-3.5 w-3.5"
                                checked={autoSell}
                                onCheckedChange={(checked) => {
                                  if (checked === true) {
                                    updateEditingItemField('price_sell', '0');
                                  } else {
                                    const fallbackValue = editingItem.price_sell && editingItem.price_sell !== '0'
                                      ? editingItem.price_sell
                                      : (editingItem.price && Number(editingItem.price) > 0 ? Math.max(1, Number(editingItem.price) / 2) : 1);
                                    updateEditingItemField('price_sell', fallbackValue.toString());
                                  }
                                }}
                              />
                              Use automatic sell price
                            </Label>
                          </div>
                          <Input
                            type="text"
                            value={editingItem.price_sell ?? ''}
                            onChange={(e) => updateEditingItemField('price_sell', e.target.value)}
                            placeholder="5"
                            className="h-8 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                            disabled={autoSell}
                          />
                        </>
                      );
                    })()}
                  </div>
                </div>
                <div>
                  <div className="flex items-center gap-1">
                    <Label className="text-xs text-muted-foreground font-normal">Max stack size</Label>
                    <HintIcon hint={"Maximum items per stack. 1 = no stacking."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                  <Input
                    type="text"
                    value={editingItem.max_quantity}
                    onChange={(e) => updateEditingItemField('max_quantity', parseInt(e.target.value, 10) || 1)}
                    className="h-8 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    inputMode="numeric"
                    pattern="[0-9]*"
                  />
                </div>
              </div>
            </div>
          </div>
        </CollapsibleSection>

        {/* Resource-specific */}
        {showResource && (
          <CollapsibleSection title="Resource" searchQuery={searchQuery} searchText={sectionSearchText('Resource')} icon={Layers}>
            <div className="grid sm:grid-cols-2 gap-2">
              {(Object.keys(RESOURCE_SUBTYPE_META) as Array<Exclude<ItemResourceSubtype, ''>>).map((key) => {
                const meta = RESOURCE_SUBTYPE_META[key];
                const isActive = editingItem.resourceSubtype === key;
                return (
                  <FieldHint key={key} hint={meta.hint}>
                    <Button
                      type="button"
                      variant="outline"
                      aria-pressed={isActive}
                      onClick={() => updateEditingItemField('resourceSubtype', key)}
                      className={`h-auto text-left border rounded-md px-3 py-2 transition-colors ${isActive ? 'border-purple-500 bg-purple-500/10 ring-1 ring-purple-500/30' : 'border-border hover:bg-muted/60'}`}
                    >
                      <div className="flex items-center gap-2">
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}>
                          {meta.label}
                        </span>
                        <Check className={`w-4 h-4 transition-opacity ${isActive ? 'opacity-100 text-purple-500' : 'opacity-0'}`} />
                      </div>
                    </Button>
                  </FieldHint>
                );
              })}
            </div>
          </CollapsibleSection>
        )}

        {/* Equipment and Requirements */}
        {showEquipment && (
          <CollapsibleSection title="Equipment and Requirements" searchQuery={searchQuery} searchText={sectionSearchText('Equipment and Requirements')} icon={Shield}>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Item Type (equipment slot)</Label>
                <ReferenceField
                  value={editingItem.item_type ?? ''}
                  onChange={(value) => updateEditingItemField('item_type', value)}
                  options={itemTypeOptions}
                  searchLabel="item types"
                  placeholder="Choose a type"
                />
              </div>
              <div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground font-normal">Equip Flags</Label>
                  <HintIcon hint={"Choose the weapon or armor categories this item counts as."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <ReferenceListField
                  value={editingItem.equip_flags ?? ''}
                  onChange={(value) => updateEditingItemField('equip_flags', value)}
                  options={equipFlagOptions}
                  searchLabel="equip flags"
                  placeholder="Add flag"
                />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground font-normal">Requires Level</Label>
                  <HintIcon hint={"Minimum character levels required to use this item."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <Input
                  type="text"
                  aria-label="Requires Level"
                  value={editingItem.requires_level ?? ''}
                  onChange={(e) => updateEditingItemField('requires_level', e.target.value)}
                  placeholder="Hero level"
                  className="h-8"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Requires Stat</Label>
                <StatPairListField
                  value={editingItem.requires_stat ?? ''}
                  onChange={(value) => updateEditingItemField('requires_stat', value)}
                  options={statOptions}
                  searchLabel="stats"
                  statPlaceholder="Choose a stat"
                  statAriaLabel="Required stat"
                  valueAriaLabel="Required stat value"
                  addLabel="Add stat requirement"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Requires Class</Label>
                <ReferenceField
                  value={editingItem.requires_class ?? ''}
                  onChange={(value) => updateEditingItemField('requires_class', value)}
                  options={classOptions}
                  searchLabel="classes"
                  placeholder="Choose a class"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground font-normal">Disable Slots</Label>
                  <HintIcon hint={"Equipment slots that cannot be used while this item is equipped."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <ReferenceListField
                  value={editingItem.disable_slots ?? ''}
                  onChange={(value) => updateEditingItemField('disable_slots', value)}
                  options={itemTypeOptions}
                  searchLabel="equipment slots"
                  placeholder="Add slot"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground font-normal">GFX (Animation)</Label>
                <ReferenceField
                  value={editingItem.gfx ?? ''}
                  onChange={(value) => updateEditingItemField('gfx', value)}
                  options={animationOptions}
                  searchLabel="animations"
                  placeholder="Choose an animation"
                />
              </div>
            </div>
          </CollapsibleSection>
        )}

        {/* Bonuses and Effects */}
        {showBonuses && (
          <CollapsibleSection title="Bonuses and Effects" searchQuery={searchQuery} searchText={sectionSearchText('Bonuses and Effects')} icon={Sparkles}>
            <div>
              <Label className="text-xs text-muted-foreground font-normal">Bonus (stat bonuses)</Label>
              <StatPairListField
                value={editingItem.bonus ?? ''}
                onChange={(value) => updateEditingItemField('bonus', value)}
                options={statOptions}
                searchLabel="stats"
                statPlaceholder="Choose a stat"
                statAriaLabel="Bonus stat"
                valueAriaLabel="Bonus stat value"
                addLabel="Add stat bonus"
              />
            </div>
            <div>
              <div className="flex items-center gap-1">
                <Label className="text-xs text-muted-foreground font-normal">Bonus Skill Level</Label>
                <HintIcon hint={"Adds extra levels to a skill while this item is equipped. Pick the skill and the number of bonus levels."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
              <CommaRowsField
                value={editingItem.bonus_power_level ?? ''}
                onChange={(value) => updateEditingItemField('bonus_power_level', value)}
                columns={[
                  { kind: 'reference', options: powerOptions, ariaLabel: 'Bonus skill', searchLabel: 'skills', placeholder: 'Choose a skill', className: 'flex-1' },
                  { kind: 'number', ariaLabel: 'Bonus skill level', placeholder: '0', className: 'w-16' },
                ]}
                addLabel="Add skill bonus"
                removeAriaLabel="Remove skill bonus"
              />
            </div>
          </CollapsibleSection>
        )}

        {showCrafting && (
          <CollapsibleSection title="Crafting" searchQuery={searchQuery} searchText={sectionSearchText('Crafting')} icon={Hammer}>
            <div>
              <Label className="text-xs text-muted-foreground font-normal">Required items</Label>
              <CraftingItemsField
                value={editingItem.crafting_items ?? ''}
                onChange={(value) => updateEditingItemField('crafting_items', value)}
                options={itemOptions}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Crafting sound</Label>
                <ReferenceField
                  value={editingItem.soundfx_craft ?? ''}
                  onChange={(value) => updateEditingItemField('soundfx_craft', value)}
                  options={soundOptions}
                  searchLabel="crafting sounds"
                  placeholder="Default"
                  ariaLabel="Crafting sound"
                />
              </div>
              <Label className="flex items-center gap-2 text-xs font-normal text-foreground mt-6">
                <Checkbox aria-label="Override crafting sound" className="h-4 w-4" checked={editingItem.soundfx_craft_override === true || editingItem.soundfx_craft_override === 'true'} onCheckedChange={(checked) => updateEditingItemField('soundfx_craft_override', checked === true)} />
                Override crafting sound
              </Label>
            </div>
          </CollapsibleSection>
        )}

        {/* Usage and Power */}
        {showUsage && (
          <CollapsibleSection title="Usage and Power" searchQuery={searchQuery} searchText={sectionSearchText('Usage and Power')} icon={Zap}>
            {showDamage && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label className="text-xs text-muted-foreground font-normal">Damage</Label>
                    <HintIcon hint={"Add one row per damage type with its minimum and maximum damage. Add several rows for several damage types."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                  <CommaRowsField
                    value={editingItem.dmg ?? ''}
                    onChange={(value) => updateEditingItemField('dmg', value)}
                    columns={[
                      { kind: 'reference', options: damageTypeOptions, ariaLabel: 'Damage type', searchLabel: 'damage types', placeholder: 'Choose a damage type', className: 'flex-1' },
                      { kind: 'number', ariaLabel: 'Damage minimum', placeholder: 'Min', className: 'w-16' },
                      { kind: 'number', ariaLabel: 'Damage maximum', placeholder: 'Max', className: 'w-16', optional: true },
                    ]}
                    addLabel="Add damage"
                    removeAriaLabel="Remove damage"
                  />
                </div>
                <div className="space-y-2">
                  <div className="flex items-center gap-1">
                    <Label className="text-xs text-muted-foreground font-normal">Absorb</Label>
                    <HintIcon hint={"Damage absorbed, shown as a minimum and maximum. Leave the maximum empty for a single value."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                  </div>
                  <AbsorbField
                    value={editingItem.abs ?? ''}
                    onChange={(value) => updateEditingItemField('abs', value)}
                  />
                </div>
              </div>
            )}
            {showDamageScaling && (
              <details open={searchMatchesField('minimum damage', 'maximum damage', 'minimum absorb', 'maximum absorb', 'dmg_min', 'dmg_max', 'abs_min', 'abs_max', 'advanced damage scaling') ? true : undefined} className="rounded-md border border-border/70 bg-muted/20 px-2 py-1.5">
                <summary className="cursor-pointer text-[11px] text-muted-foreground">Advanced damage scaling</summary>
                <div className="space-y-2 pt-1.5">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <span className="text-xs text-muted-foreground font-normal">Minimum damage</span>
                      <CommaRowsField
                        value={editingItem.dmg_min || ''}
                        onChange={(value) => updateEditingItemField('dmg_min', value)}
                        columns={[
                          { kind: 'reference', options: damageTypeOptions, ariaLabel: 'Minimum damage type', searchLabel: 'damage types', placeholder: 'Damage type', className: 'flex-1' },
                          { kind: 'number', ariaLabel: 'Minimum damage', placeholder: '0', className: 'w-16' },
                        ]}
                        addLabel="Add minimum damage"
                        removeAriaLabel="Remove minimum damage"
                      />
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground font-normal">Maximum damage</span>
                      <CommaRowsField
                        value={editingItem.dmg_max || ''}
                        onChange={(value) => updateEditingItemField('dmg_max', value)}
                        columns={[
                          { kind: 'reference', options: damageTypeOptions, ariaLabel: 'Maximum damage type', searchLabel: 'damage types', placeholder: 'Damage type', className: 'flex-1' },
                          { kind: 'number', ariaLabel: 'Maximum damage', placeholder: '0', className: 'w-16' },
                        ]}
                        addLabel="Add maximum damage"
                        removeAriaLabel="Remove maximum damage"
                      />
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground font-normal">Minimum absorb</span>
                      <Input aria-label="Minimum absorb" value={editingItem.abs_min || ''} onChange={(e) => updateEditingItemField('abs_min', e.target.value)} placeholder="0" className="h-8" />
                    </div>
                    <div>
                      <span className="text-xs text-muted-foreground font-normal">Maximum absorb</span>
                      <Input aria-label="Maximum absorb" value={editingItem.abs_max || ''} onChange={(e) => updateEditingItemField('abs_max', e.target.value)} placeholder="0" className="h-8" />
                    </div>
                  </div>
                </div>
              </details>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Tooltip content="The skill this item uses when activated.">
                  <Label className="text-xs text-muted-foreground font-normal">Skill Used</Label>
                </Tooltip>
                <ReferenceField
                  value={editingItem.power ?? ''}
                  onChange={(value) => updateEditingItemField('power', value)}
                  options={powerOptions}
                  searchLabel="skills"
                  placeholder="Choose a skill"
                  ariaLabel="Skill Used"
                />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Skill Description</Label>
                <Input
                  value={editingItem.power_desc}
                  onChange={(e) => updateEditingItemField('power_desc', e.target.value)}
                  placeholder="Description text"
                  className="h-8"
                />
              </div>
            </div>
            <div>
              <div className="flex items-center gap-1">
                <Label className="text-xs text-muted-foreground font-normal">Action Bar Skill Swap</Label>
                <HintIcon hint={"When this item is equipped, the first skill is swapped for the second in action bar slots. Used for ammo and equipment variants."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
              <CommaRowsField
                value={editingItem.replace_power ?? ''}
                onChange={(value) => updateEditingItemField('replace_power', value)}
                columns={[
                  { kind: 'reference', options: powerOptions, ariaLabel: 'Skill to replace', searchLabel: 'skills', placeholder: 'Replace', className: 'flex-1' },
                  { kind: 'reference', options: powerOptions, ariaLabel: 'Replacement skill', searchLabel: 'skills', placeholder: 'With', className: 'flex-1' },
                ]}
                addLabel="Add skill swap"
                removeAriaLabel="Remove skill swap"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground font-normal">Event</Label>
              <EventScriptPicker
                value={editingItem.script ?? ''}
                scripts={eventScripts}
                onChange={(value) => updateEditingItemField('script', value)}
                ariaLabel="Event"
                placeholder="Choose an event"
              />
            </div>
          </CollapsibleSection>
        )}

        {/* Quest-only */}
        {showQuest && (
          <CollapsibleSection title="Quest Item Settings" searchQuery={searchQuery} searchText={sectionSearchText('Quest Item Settings')} icon={Key}>
            <div className="flex items-center gap-2 text-sm">
              <Checkbox
                id="quest_item_lock"
                checked={!!editingItem.quest_item}
                disabled
                className="h-4 w-4"
              />
              <Label htmlFor="quest_item_lock" className="text-xs font-normal text-muted-foreground">Quest item (always on for this role)</Label>
            </div>
            <div>
              <div className="flex items-center gap-1">
                <Label className="text-xs text-muted-foreground font-normal">Pickup Status</Label>
                <HintIcon hint={"Comma-separated campaign status IDs or names applied when this item is picked up."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
              </div>
              <ReferenceListField
                value={editingItem.pickup_status ?? ''}
                onChange={(value) => updateEditingItemField('pickup_status', value)}
                options={statusOptions}
                searchLabel="statuses"
                placeholder="Add status"
              />
            </div>
          </CollapsibleSection>
        )}

        {/* Book / Lore */}
        <CollapsibleSection title="Book / Lore" searchQuery={searchQuery} searchText={sectionSearchText('Book / Lore')} icon={Book}>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 text-xs"
                onClick={async () => {
                  const rel = editingItem.book || bookRelPath(String(editingItem.name || editingItem.id || 'book'));
                  const root = (currentProjectPath || '').replace(/\\/g, '/');
                  if (root && window.electronAPI?.writeFile && window.electronAPI?.readFile) {
                    const path = `${root}/${rel.replace(/^\//, '')}`;
                    const exists = await window.electronAPI.readFile(path);
                    if (!exists) await window.electronAPI.writeFile(path, DEFAULT_BOOK_TEMPLATE);
                  }
                  updateEditingItemField('book', rel);
                  updateEditingItemField('book_is_readable', true);
                  if (!editingItem.role || editingItem.role === 'unspecified') updateEditingItemField('role', 'book');
                  window.dispatchEvent(new CustomEvent(OPEN_BOOK_EVENT, { detail: rel }));
                }}
              >
                Make readable
              </Button>
              <span className="text-[11px] text-muted-foreground">Marks this item as a readable book and opens its text.</span>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground font-normal">Book File</Label>
                <ReferenceField
                  value={editingItem.book ?? ''}
                  onChange={(value) => updateEditingItemField('book', value)}
                  options={bookOptions}
                  searchLabel="books"
                  placeholder="Choose a book"
                />
              </div>
              <Label className="flex items-center gap-2 text-xs font-normal text-foreground mt-6">
                <Checkbox
                  className="h-4 w-4"
                  checked={!!editingItem.book_is_readable}
                  onCheckedChange={(checked) => updateEditingItemField('book_is_readable', checked === true)}
                />
                Show "Read" instead of "Use"
              </Label>
            </div>
        </CollapsibleSection>

        {/* Visual and Audio */}
        <CollapsibleSection title="Visual and Audio" searchQuery={searchQuery} searchText={sectionSearchText('Visual and Audio')} icon={Volume2}>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label className="text-xs text-muted-foreground font-normal">Sound FX</Label>
              <ReferenceField
                value={editingItem.soundfx ?? ''}
                onChange={(value) => updateEditingItemField('soundfx', value)}
                options={soundOptions}
                searchLabel="item sounds"
                placeholder="Choose a sound"
              />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground font-normal">Step FX (for armor)</Label>
              <ReferenceField
                value={editingItem.stepfx}
                onChange={(value) => updateEditingItemField('stepfx', value)}
                options={soundOptions}
                searchLabel="footstep sounds"
                placeholder="Choose a footstep sound"
                ariaLabel="Step FX"
              />
            </div>
          </div>
          <div>
            <Label className="text-xs text-muted-foreground font-normal">Loot Animation</Label>
            <CommaRowsField
              value={editingItem.loot_animation ?? ''}
              onChange={(value) => updateEditingItemField('loot_animation', value)}
              columns={[
                { kind: 'reference', options: animationOptions, ariaLabel: 'Loot animation', searchLabel: 'animations', placeholder: 'Choose an animation', className: 'flex-1' },
                { kind: 'number', ariaLabel: 'Loot minimum', placeholder: 'Min', className: 'w-16' },
                { kind: 'number', ariaLabel: 'Loot maximum', placeholder: 'Max', className: 'w-16', optional: true },
              ]}
              addLabel="Add loot animation"
              removeAriaLabel="Remove loot animation"
            />
          </div>
        </CollapsibleSection>

        {/* Random Variants and Drop Limit */}
        {showRandomization && (
          <CollapsibleSection title="Random Variants and Drop Limit" searchQuery={searchQuery} searchText={sectionSearchText('Random Variants and Drop Limit')} icon={Gift} className="border-none">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground font-normal">Random variant table</Label>
                  <HintIcon hint={"Each time this item is generated as loot or vendor stock, Flare rolls a random version from this table: quality, item level and bonus count."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <ReferenceField
                  value={editingItem.randomizer_def ?? ''}
                  onChange={(value) => updateEditingItemField('randomizer_def', value)}
                  options={randomizerTableOptions}
                  searchLabel="random variant tables"
                  placeholder="Choose a table"
                  ariaLabel="Random variant table"
                />
              </div>
              <div>
                <div className="flex items-center gap-1">
                  <Label className="text-xs text-muted-foreground font-normal">Max copies per loot roll</Label>
                  <HintIcon hint={"How many copies of this item can drop in one loot event. Leave empty for no limit; 1 makes it unique."} side="right" className="w-3.5 h-3.5 text-muted-foreground" />
                </div>
                <Input
                  type="number"
                  value={editingItem.loot_drops_max ?? ''}
                  onChange={(e) => {
                    const raw = e.target.value.trim();
                    updateEditingItemField('loot_drops_max', raw === '' ? '' : Math.max(1, parseInt(raw, 10) || 1));
                  }}
                  min={1}
                  placeholder="No limit"
                  aria-label="Max copies per loot roll"
                  className="h-8"
                />
              </div>
            </div>
            <div className="flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 text-xs"
                disabled={!currentProjectPath}
                onClick={() => openEngineStudio('items', ITEM_RANDOM_DIR)}
              >
                Edit random tables
              </Button>
            </div>
          </CollapsibleSection>
        )}

        {extraItemKeys.length > 0 && (
          <CollapsibleSection title="Unknown fields" searchQuery={searchQuery} searchText={sectionSearchText('Unknown fields')} icon={Layers} className="border-none">
            <EditorPropertyList
              title=""
              properties={extraItemKeys.map((key) => {
                const raw = editingItem[key];
                return {
                  key,
                  label: key,
                  value: raw == null ? '' : String(raw),
                  tooltip: key,
                };
              })}
              catalog={[]}
              onChange={(key, value) => updateEditingItemField(key, value)}
              onAdd={() => {}}
              onRemove={(key) => updateEditingItemField(key, '')}
            />
          </CollapsibleSection>
        )}
      </div>

      {/* Footer */}
      <div className="sticky bottom-0 border-t border-border/50 bg-background px-6 py-3 flex justify-between items-center">
        <div>
          <Tooltip content="Delete Item" side="top">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Delete Item"
                onClick={async (e) => {
                  if (!onDeleteItem) {
                    console.warn('ItemEditDialog: onDeleteItem is missing; cannot delete.');
                    return;
                  }
                  if (!editingItem || itemDeleteBusy.current) return;
                  itemDeleteBusy.current = true;
                  try {
                    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    const deleted = await onDeleteItem({
                      id: editingItem.id as number,
                      name: editingItem.name as string,
                      filePath: editingItem.filePath as string,
                    }, { left: r.left, top: r.top, width: r.width, height: r.height });
                    if (deleted !== false) handleCloseItemEdit();
                  } catch (err) {
                    console.error('Failed to delete item:', err);
                  } finally {
                    itemDeleteBusy.current = false;
                  }
                }}
                className="h-9 w-9 text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors"
              >
                <Trash2 className="h-5 w-5" />
              </Button>
            </Tooltip>
        </div>
        <Tooltip content="Save Item" side="top">
          <Button
            size="icon"
            aria-label="Save Item"
            onClick={handleSaveItemEdit}
            className="h-9 w-9 bg-orange-500 hover:bg-orange-600 text-white rounded-md shadow-lg transition-all hover:scale-105 active:scale-95"
          >
            <Save className="h-5 w-5" />
          </Button>
        </Tooltip>
      </div>

      {/* Resize handle */}
      <ResizeHandle onMouseDown={handleResizeMouseDown} />
    </div>
  );

  return createPortal(dialogContent, document.body);
};

export default ItemEditDialog;
