import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ItemRole, ItemResourceSubtype } from '../editor/itemRoles';
import type { RawItem, ItemSummary } from '@/utils/items';
import { canonicalJson, exportLootFile, importLootText, mergeLootText, slugFileName } from '../adapters/flare/flareAdapter.cjs';
import { loadConfigDocument, writeProjectFiles } from '../editor/projectFiles';
import { hydrateItemDraft } from '@/editor/itemFileHydrate';
import { useRegisterDirty, useSaveHealthOptional } from '@/context/SaveHealthContext';

const safeString = (value: unknown) => {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return '';
};

const MULTI_VALUE_ITEM_KEYS = new Set([
  'bonus', 'requires_stat', 'bonus_power_level', 'loot_animation', 'replace_power',
  'dmg', 'dmg_min', 'dmg_max', 'abs', 'abs_min', 'abs_max', 'crafting_items',
]);

const fieldText = (value: unknown) => (
  Array.isArray(value) ? value.map(safeString).filter(Boolean).join('\n') : safeString(value)
);

const normalizePathForJoin = (input: string) => input.replace(/\\/g, '/');

export const serializeLootGroupText = (data: Record<string, unknown>, existingText?: string) => (
  existingText ? mergeLootText(existingText, data) : exportLootFile(data)
);

export const parseLootGroupText = (content: string) => importLootText(content) as Record<string, unknown>;

type PendingDuplicate = {
  name: string;
  targetRole: ItemRole;
  conflictRole: ItemRole;
  kind: 'same-role' | 'other-role';
} | null;

type ItemEdit = {
  id: number;
  name: string;
  role: ItemRole;
  resourceSubtype: string | '';
  category: string;
  filePath: string;
  fileName: string;
  [key: string]: string | number | boolean | undefined;
} | null;

type ToastFn = typeof import('@/hooks/use-toast').toast;

export default function useItems({ currentProjectPath, toast, normalizeItemsForState }:
  { currentProjectPath: string | null; toast: ToastFn; normalizeItemsForState: (items: RawItem[]) => ItemSummary[] }) {
  const [itemDialogState, setItemDialogState] = useState<{ name: string; role: ItemRole; resourceSubtype: ItemResourceSubtype } | null>(null);
  const [itemDialogError, setItemDialogError] = useState<string | null>(null);
  const [pendingDuplicateItem, setPendingDuplicateItem] = useState<PendingDuplicate>(null);

  const [itemsList, setItemsList] = useState<ItemSummary[]>([]);

  const [showItemEditDialog, setShowItemEditDialog] = useState(false);
  const [editingItem, setEditingItem] = useState<ItemEdit>(null);
  const [itemInheritedFields, setItemInheritedFields] = useState<Record<string, string[]>>({});
  const [itemBaseline, setItemBaseline] = useState('');
  const saveHealth = useSaveHealthOptional();
  const [itemDraftDirty, setItemDraftDirty] = useState(false);
  const itemDraftDirtyRef = useRef(false);
  // Item text fields update the dialog locally; keep the latest draft in a ref so typing
  // does not re-render the whole app through useAppMainState on every keystroke.
  const editingItemRef = useRef<ItemEdit>(null);
  useEffect(() => {
    editingItemRef.current = showItemEditDialog && editingItem ? editingItem : null;
  }, [showItemEditDialog, editingItem]);

  const [showLootGroupEditDialog, setShowLootGroupEditDialog] = useState(false);
  const [lootGroupEditingItem, setLootGroupEditingItem] = useState<ItemSummary | null>(null);
  const [lootGroupEditingData, setLootGroupEditingData] = useState<Record<string, unknown> | null>(null);

  const handleOpenItemDialog = useCallback(async () => {
    setItemDialogState({ name: '', role: 'equipment', resourceSubtype: 'material' });
    setItemDialogError(null);
  }, []);

  const handleCloseItemDialog = useCallback(() => {
    setItemDialogState(null);
    setItemDialogError(null);
  }, []);

  const handleItemFieldChange = useCallback((field: 'name' | 'role' | 'resourceSubtype', value: string) => {
    setItemDialogState((prev) => {
      if (!prev) return prev;
      return { ...prev, [field]: value };
    });
    setItemDialogError(null);
  }, []);

  const updateLootGroupField = useCallback((key: string, value: unknown) => {
    setLootGroupEditingData((prev) => (prev ? { ...prev, [key]: value } : prev));
  }, []);

  const refreshItemsList = useCallback(async (projectPath: string | null) => {
    if (!projectPath || !window.electronAPI?.listItems) {
      setItemsList([]);
      return;
    }

    try {
      if (window.electronAPI.ensureItemsFolders) {
        await window.electronAPI.ensureItemsFolders(projectPath);
      }
      const itemsResult = await window.electronAPI.listItems(projectPath);
      if (itemsResult.success && itemsResult.items) {
        setItemsList(normalizeItemsForState(itemsResult.items));
      } else {
        setItemsList([]);
      }
    } catch (error) {
      console.error('Failed to load items list:', error);
    }
  }, [normalizeItemsForState]);

  useEffect(() => {
    void (async () => {
      await refreshItemsList(currentProjectPath);
    })();
  }, [currentProjectPath, refreshItemsList]);

  const performCreateItem = useCallback(async (skipDuplicateCheck = false) => {
    if (!itemDialogState) return;
    if (!itemDialogState.name.trim()) {
      setItemDialogError('Item name is required.');
      return;
    }
    if (!currentProjectPath) {
      setItemDialogError('No project path available.');
      return;
    }

    try {
      let latestItems = itemsList;
      if (window.electronAPI?.listItems) {
        const itemsResult = await window.electronAPI.listItems(currentProjectPath);
        if (itemsResult.success && itemsResult.items) {
          latestItems = normalizeItemsForState(itemsResult.items);
          setItemsList(latestItems);
        }
      }

      const selectedCategory = 'Default';
      const selectedRole = itemDialogState.role || 'unspecified';
      const normalizedName = itemDialogState.name.trim().toLowerCase();
      if (!skipDuplicateCheck) {
        const sameCategory = latestItems.find(
            (it) => (it.category || 'Default') === selectedCategory && (it.name || '').trim().toLowerCase() === normalizedName && (it.role || 'unspecified') === selectedRole
          );
        if (sameCategory) {
          setItemDialogError(null);
          setPendingDuplicateItem({ name: itemDialogState.name.trim(), targetRole: selectedRole, conflictRole: selectedRole, kind: 'same-role' });
          return;
        }
        const otherRole = latestItems.find(
          (it) => (it.category || 'Default') === selectedCategory && (it.name || '').trim().toLowerCase() === normalizedName && (it.role || 'unspecified') !== selectedRole
        );
        if (otherRole) {
          setPendingDuplicateItem({ name: itemDialogState.name.trim(), targetRole: selectedRole, conflictRole: otherRole.role || 'unspecified', kind: 'other-role' });
          return;
        }
      }

      let itemId = 1;
      if (window.electronAPI?.getNextItemId) {
        const idResult = await window.electronAPI.getNextItemId(currentProjectPath);
        if (idResult.success) {
          itemId = idResult.nextId;
        }
      }

      if (window.electronAPI?.createItemFile) {
        const payload = { 
          name: itemDialogState.name.trim(), 
          id: itemId, 
          category: selectedCategory,
          role: selectedRole === 'loot_groups' ? 'loot_groups' : selectedRole,
          resourceSubtype: itemDialogState.resourceSubtype
        };
        const result = await window.electronAPI.createItemFile(currentProjectPath, payload as unknown as { name: string; id: number; category?: string; role?: string; resourceSubtype?: string });
        if (result.success) {
          console.log('[DEBUG-ItemSubmit] Item file created:', itemDialogState.name, 'ID:', itemId);
          toast({ title: 'Item Created', description: `${itemDialogState.name} (ID: ${itemId}) has been created.` });
          if (window.electronAPI?.listItems) {
            const itemsResult = await window.electronAPI.listItems(currentProjectPath);
            if (itemsResult.success && itemsResult.items) {
              console.log('[DEBUG-ItemSubmit] Refreshed items list, count:', itemsResult.items.length);
              setItemsList(normalizeItemsForState(itemsResult.items));
              console.log('[DEBUG-ItemSubmit] itemsList state updated');
            }
          }
          handleCloseItemDialog();
        } else if (result.error) {
          setItemDialogError(result.error);
        }
      }
    } catch (err) {
      console.error('Error creating item:', err);
      setItemDialogError('Failed to create item file.');
    }
  }, [itemDialogState, currentProjectPath, toast, normalizeItemsForState, itemsList, handleCloseItemDialog]);

  const handleItemSubmit = useCallback(async () => {
    await performCreateItem(false);
  }, [performCreateItem]);

  const handleConfirmDuplicateItem = useCallback(async () => {
    setPendingDuplicateItem(null);
    await performCreateItem(true);
  }, [performCreateItem]);

  const handleOpenItemEdit = useCallback(async (item: ItemSummary) => {
    itemDraftDirtyRef.current = false;
    setItemDraftDirty(false);
    const itemRole = (typeof item.role === 'string' ? item.role : 'unspecified') as ItemRole;
    if (itemRole === 'loot_groups') {
      setLootGroupEditingItem(item);
      setLootGroupEditingData(null);
      setShowLootGroupEditDialog(false);

      if (window.electronAPI?.readFile) {
        try {
          const content = await window.electronAPI.readFile(item.filePath);
          if (content) {
            const parsed = parseLootGroupText(content);
            setLootGroupEditingData({ ...parsed, name: parsed.name ?? item.name, id: parsed.id ?? item.name });
          } else {
            setLootGroupEditingData({ name: item.name });
          }
        } catch (err) {
          console.error('Error reading item group file:', err);
          toast({ title: 'Error', description: 'Failed to read item group file.', variant: 'destructive' });
          setLootGroupEditingData({ name: item.name });
        }
      } else if (window.electronAPI?.readItemFile) {
        try {
          const result = await window.electronAPI.readItemFile(item.filePath);
          if (result.success && result.data) {
            const d = result.data as Record<string, unknown>;
            setLootGroupEditingData({ ...d, name: d.name ?? item.name });
          } else {
            setLootGroupEditingData({ name: item.name });
          }
        } catch (err) {
          console.error('Error reading item group file:', err);
          toast({ title: 'Error', description: 'Failed to read item group file.', variant: 'destructive' });
          setLootGroupEditingData({ name: item.name });
        }
      } else {
        setLootGroupEditingData({ name: item.name });
      }

      setShowLootGroupEditDialog(true);
      return;
    }

    if (window.electronAPI?.readItemFile) {
      try {
        const result = await window.electronAPI.readItemFile(item.filePath);
        if (result.success && result.data) {
          const d = result.data as Record<string, unknown>;
          setItemInheritedFields(result.inherited && typeof result.inherited === 'object'
            ? result.inherited as Record<string, string[]>
            : {});
          const itemRole = (typeof item.role === 'string' ? item.role : 'unspecified') as ItemRole;
          const explicitRole = typeof d._role === 'string' ? d._role.trim().toLowerCase() : '';
          const isQuestRole = itemRole === 'quest';
          const roleDefaultMaxQuantity = (() => {
            if (itemRole === 'consumable') return 10;
            if (itemRole === 'resource') return 99;
            return 1;
          })();
          setEditingItem(hydrateItemDraft(d, {
            id: (typeof d.id === 'number' ? d.id : item.id),
            name: (typeof d.name === 'string' ? d.name : item.name),
            role: itemRole,
            _role: explicitRole,
            _initialRole: itemRole,
            resourceSubtype: (typeof d._resourceSubtype === 'string'
              ? d._resourceSubtype
              : (typeof item.resourceSubtype === 'string' ? item.resourceSubtype : '')) as ItemResourceSubtype,
            flavor: fieldText(d.flavor),
            level: (typeof d.level === 'number' ? d.level : 1),
            icon: fieldText(d.icon),
            quality: fieldText(d.quality),
            price: fieldText(d.price) || '0',
            price_per_level: fieldText(d.price_per_level),
            price_sell: fieldText(d.price_sell) || '0',
            max_quantity: (typeof d.max_quantity === 'number' ? d.max_quantity : roleDefaultMaxQuantity),
            quest_item: isQuestRole ? true : (d.quest_item === 'true' || d.quest_item === true),
            no_stash: fieldText(d.no_stash) || 'ignore',
            item_type: fieldText(d.item_type),
            equip_flags: fieldText(d.equip_flags),
            requires_level: fieldText(d.requires_level),
            requires_stat: fieldText(d.requires_stat),
            requires_class: fieldText(d.requires_class),
            disable_slots: fieldText(d.disable_slots),
            gfx: fieldText(d.gfx),
            bonus: fieldText(d.bonus),
            bonus_power_level: fieldText(d.bonus_power_level),
            dmg: fieldText(d.dmg),
            abs: fieldText(d.abs),
            power: fieldText(d.power),
            power_desc: fieldText(d.power_desc),
            replace_power: fieldText(d.replace_power),
            script: fieldText(d.script),
            book: fieldText(d.book),
            book_is_readable: d.book_is_readable === 'true' || d.book_is_readable === true,
            soundfx: fieldText(d.soundfx),
            stepfx: fieldText(d.stepfx),
            loot_animation: fieldText(d.loot_animation),
            randomizer_def: fieldText(d.randomizer_def),
            loot_drops_max: (typeof d.loot_drops_max === 'number' ? d.loot_drops_max : ''),
            category: item.category,
            filePath: item.filePath,
            fileName: item.fileName,
          }) as ItemEdit);
          setShowItemEditDialog(true);
        } else {
          const fallbackRole = (typeof item.role === 'string' ? item.role : 'unspecified') as ItemRole;
          const fallbackMaxQuantity = (() => {
            if (fallbackRole === 'consumable') return 10;
            if (fallbackRole === 'resource') return 99;
            return 1;
          })();
          setItemInheritedFields({});
          setEditingItem({
            id: item.id,
            name: item.name,
            role: fallbackRole,
            _role: '',
            _initialRole: fallbackRole,
            resourceSubtype: (typeof item.resourceSubtype === 'string' ? item.resourceSubtype : '') as ItemResourceSubtype,
            flavor: '',
            level: 1,
            icon: '',
            quality: '',
            price: '0',
            price_sell: '0',
            max_quantity: fallbackMaxQuantity,
            quest_item: item.role === 'quest',
            no_stash: 'ignore',
            item_type: '',
            equip_flags: '',
            requires_level: '',
            requires_stat: '',
            requires_class: '',
            disable_slots: '',
            gfx: '',
            bonus: '',
            bonus_power_level: '',
            dmg: '',
            abs: '',
            power: '',
            power_desc: '',
            replace_power: '',
            script: '',
            book: '',
            book_is_readable: false,
            soundfx: '',
            stepfx: '',
            loot_animation: '',
            randomizer_def: '',
            loot_drops_max: '',
            pickup_status: '',
            category: item.category,
            filePath: item.filePath,
            fileName: item.fileName,
          } as ItemEdit);
          setShowItemEditDialog(true);
        }
      } catch (err) {
        console.error('Error reading item file:', err);
        toast({ title: 'Error', description: 'Failed to read item file.', variant: 'destructive' });
      }
    }
  }, [toast]);

  const handleCreateVendorStockGroup = useCallback(async (
    stockType: 'constant' | 'status' | 'random',
    selectedGroupId: string | null,
    npcName: string,
  ) => {
    if (!currentProjectPath) {
      toast({ title: 'Error', description: 'Unable to create item group: no project path available.', variant: 'destructive' });
      return null;
    }

    const groupLabel = stockType === 'constant' ? 'Constant Stock' : stockType === 'status' ? 'Status Stock' : 'Random Stock';
    const itemName = `${npcName || 'Vendor'} ${groupLabel}`.trim();
    const selectedGroup = selectedGroupId ? itemsList.find((item) => String(item.id) === selectedGroupId) : undefined;
    const category = selectedGroup?.category || 'Default';

    let itemId = 1;
    if (window.electronAPI?.getNextItemId) {
      const idResult = await window.electronAPI.getNextItemId(currentProjectPath);
      if (idResult.success) {
        itemId = idResult.nextId;
      }
    }

    try {
      if (!window.electronAPI?.createItemFile) {
        toast({ title: 'Error', description: 'Filesystem API is unavailable.', variant: 'destructive' });
        return null;
      }

      const payload = {
        name: itemName,
        id: itemId,
        category,
        role: 'loot_groups',
        resourceSubtype: ''
      };
      const result = await window.electronAPI.createItemFile(currentProjectPath, payload as unknown as { name: string; id: number; category?: string; role?: string; resourceSubtype?: string });
      if (!result.success) {
        toast({ title: 'Error', description: result.error || `Failed to create ${groupLabel}.`, variant: 'destructive' });
        return null;
      }

      if (window.electronAPI?.listItems) {
        const itemsResult = await window.electronAPI.listItems(currentProjectPath);
        if (itemsResult.success && itemsResult.items) {
          const normalized = normalizeItemsForState(itemsResult.items);
          setItemsList(normalized);
          const createdItem = normalized.find((item) => item.id === itemId);
          if (createdItem) {
            await handleOpenItemEdit(createdItem);
            return createdItem;
          }
        }
      }

      return null;
    } catch (err) {
      console.error('Error creating vendor stock item group:', err);
      toast({ title: 'Error', description: `Failed to create ${groupLabel}.`, variant: 'destructive' });
      return null;
    }
  }, [currentProjectPath, itemsList, normalizeItemsForState, toast, handleOpenItemEdit]);

  const handleCloseItemEdit = useCallback(() => {
    setShowItemEditDialog(false);
    setEditingItem(null);
    setItemInheritedFields({});
    itemDraftDirtyRef.current = false;
    setItemDraftDirty(false);
  }, []);

  const handleCloseLootGroupEdit = useCallback(() => {
    setShowLootGroupEditDialog(false);
    setLootGroupEditingItem(null);
    setLootGroupEditingData(null);
  }, []);

  const handleSaveLootGroupEdit = useCallback(async () => {
    if (!lootGroupEditingItem || !lootGroupEditingData) return;
    try {
      const id = safeString(lootGroupEditingData.id ?? lootGroupEditingData.name);
      if (!id) {
        toast({ title: 'Error', description: 'Item group must have an ID or name before saving.', variant: 'destructive' });
        return;
      }

      const normalizedProjectPath = currentProjectPath ? normalizePathForJoin(currentProjectPath) : null;
      const normalizedId = slugFileName(id);
      if (!normalizedProjectPath) {
        toast({ title: 'Error', description: 'Unable to save item group: missing project path.', variant: 'destructive' });
        return;
      }

      const payload = {
        ...lootGroupEditingData,
        id: normalizedId,
        name: safeString(lootGroupEditingData.name ?? lootGroupEditingItem.name),
      };
      const existing = await loadConfigDocument(normalizedProjectPath, `loot/${normalizedId}.txt`);
      const content = serializeLootGroupText(payload, existing);
      const saved = await writeProjectFiles(normalizedProjectPath, [
        { path: `loot/${normalizedId}.txt`, content },
        { path: `content/loot/${normalizedId}.json`, content: canonicalJson('loot', payload) },
      ]);
      if (saved) {
        toast({ title: 'Item Group Saved', description: `${lootGroupEditingItem.name} has been updated.` });
        handleCloseLootGroupEdit();
      } else {
        toast({ title: 'Error', description: 'Failed to save item group file.', variant: 'destructive' });
      }
    } catch (err) {
      console.error('Error saving item group:', err);
      toast({ title: 'Error', description: 'Failed to save item group file.', variant: 'destructive' });
    }
  }, [lootGroupEditingItem, lootGroupEditingData, currentProjectPath, toast, handleCloseLootGroupEdit]);

  const handleSaveItemEdit = useCallback(async () => {
    const currentItem = editingItemRef.current;
    if (!currentItem || !window.electronAPI?.writeItemFile) return;
    const { role, _role, _initialRole, ...rest } = currentItem;
    let baseline: Record<string, unknown> | null = null;
    try {
      baseline = itemBaseline ? JSON.parse(itemBaseline) as Record<string, unknown> : null;
    } catch {
      baseline = null;
    }
    const payload: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rest)) {
      if (key === 'category' || key === 'filePath' || key === 'fileName') continue;
      if (baseline && JSON.stringify(value) === JSON.stringify(baseline[key])) continue;
      if (MULTI_VALUE_ITEM_KEYS.has(key) && typeof value === 'string') {
        const inheritedCounts = new Map<string, number>();
        for (const line of itemInheritedFields[key] || []) {
          inheritedCounts.set(line, (inheritedCounts.get(line) || 0) + 1);
        }
        const localLines: string[] = [];
        for (const line of value.split('\n').map((part) => part.trim()).filter(Boolean)) {
          const left = inheritedCounts.get(line) || 0;
          if (left > 0) inheritedCounts.set(line, left - 1);
          else localLines.push(line);
        }
        payload[key] = localLines;
      } else {
        payload[key] = value;
      }
    }
    if (rest.id != null) payload.id = rest.id;
    if (role !== _initialRole) payload._role = role;
    else if (typeof _role === 'string' && _role) payload._role = _role;
    try {
      const result = await window.electronAPI.writeItemFile(currentItem.filePath, payload);
      if (result.success) {
        toast({ title: 'Item Saved', description: `${currentItem.name} has been updated.` });
        if (window.electronAPI?.listItems && currentProjectPath) {
          const itemsResult = await window.electronAPI.listItems(currentProjectPath);
          if (itemsResult.success && itemsResult.items) {
            setItemsList(normalizeItemsForState(itemsResult.items));
          }
        }
        handleCloseItemEdit();
      } else {
        toast({ title: 'Error', description: result.error || 'Failed to save item.', variant: 'destructive' });
      }
    } catch (err) {
      console.error('Error saving item:', err);
      toast({ title: 'Error', description: 'Failed to save item file.', variant: 'destructive' });
    }
  }, [itemBaseline, itemInheritedFields, currentProjectPath, toast, handleCloseItemEdit, normalizeItemsForState]);

  const updateEditingItemField = useCallback((key: string, value: unknown) => {
    const prev = editingItemRef.current;
    if (!prev) return;
    const next = { ...prev, [key]: value } as ItemEdit;
    editingItemRef.current = next;
    if (!itemDraftDirtyRef.current) {
      itemDraftDirtyRef.current = true;
      setItemDraftDirty(true);
    }
    // Update the persisted draft without a React state change: the item dialog renders
    // its own local draft, so only the first edit ever touches parent state.
    saveHealth?.setSource('item-template', true, undefined, [
      { path: 'content/documents/studio-item-edit.json', content: JSON.stringify(next) },
    ], true);
  }, [saveHealth]);

  const [lootBaseline, setLootBaseline] = useState('');
  useEffect(() => {
    if (!showItemEditDialog || !editingItem) {
      setItemBaseline('');
      return;
    }
    setItemBaseline((current) => current || JSON.stringify(editingItem));
  }, [showItemEditDialog, editingItem]);
  useEffect(() => {
    if (!showLootGroupEditDialog || !lootGroupEditingData) {
      setLootBaseline('');
      return;
    }
    setLootBaseline((current) => current || JSON.stringify(lootGroupEditingData));
  }, [showLootGroupEditDialog, lootGroupEditingData]);

  const itemDirty = Boolean(showItemEditDialog && editingItem && itemDraftDirty);
  const lootDirty = Boolean(showLootGroupEditDialog && lootGroupEditingData && lootBaseline && JSON.stringify(lootGroupEditingData) !== lootBaseline);
  const itemDrafts = useMemo(
    () => (itemDirty && editingItem ? [{
      path: 'content/documents/studio-item-edit.json',
      content: JSON.stringify(editingItemRef.current ?? editingItem),
    }] : []),
    [itemDirty, editingItem],
  );
  const lootDrafts = useMemo(
    () => (lootDirty && lootGroupEditingData ? [{ path: 'content/documents/studio-loot-edit.json', content: JSON.stringify(lootGroupEditingData) }] : []),
    [lootDirty, lootGroupEditingData],
  );
  useRegisterDirty('item-template', itemDirty, handleSaveItemEdit, itemDrafts, (incoming) => {
    const file = incoming[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(file.content) as ItemEdit;
      if (!parsed) return;
      editingItemRef.current = parsed;
      itemDraftDirtyRef.current = true;
      setItemDraftDirty(true);
      setEditingItem(parsed);
      setShowItemEditDialog(true);
      setItemBaseline('{}');
    } catch { /* ignore unreadable draft */ }
  });
  useRegisterDirty('loot-template', lootDirty, handleSaveLootGroupEdit, lootDrafts, (incoming) => {
    const file = incoming[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(file.content) as Record<string, unknown>;
      setLootGroupEditingData(parsed);
      setShowLootGroupEditDialog(true);
      setLootBaseline('{}');
    } catch { /* ignore unreadable draft */ }
  });

  return {
    itemsList,
    setItemsList,
    itemDialogState,
    setItemDialogState,
    itemDialogError,
    setItemDialogError,
    pendingDuplicateItem,
    setPendingDuplicateItem,
    refreshItemsList,
    handleOpenItemDialog,
    handleCloseItemDialog,
    handleItemFieldChange,
    performCreateItem,
    handleItemSubmit,
    handleConfirmDuplicateItem,
    handleCreateVendorStockGroup,
    showItemEditDialog,
    setShowItemEditDialog,
    editingItem,
    setEditingItem,
    handleOpenItemEdit,
    handleCloseItemEdit,
    handleSaveItemEdit,
    updateEditingItemField,
    showLootGroupEditDialog,
    lootGroupEditingItem,
    lootGroupEditingData,
    updateLootGroupField,
    handleCloseLootGroupEdit,
    handleSaveLootGroupEdit
  };
}
