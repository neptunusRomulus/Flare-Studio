import React, { useContext, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Input } from '@/components/ui/input';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { useDraggableResizable } from '@/hooks/useDraggableResizable';
import { parseRandomStockCount } from '@/utils/parsers';
import { Gift, HandCoins, Hammer, Package, Save, Search, Sparkles, ChevronDown, X } from 'lucide-react';
import type { ItemSummary } from '@/utils/items';
import { parseVendorTabs, formatVendorTabs, type VendorTab } from '@/utils/npcFileUpdate';
import NpcVendorShelves from '@/components/NpcVendorShelves';
import ResizeHandle from '@/components/ResizeHandle';
import { HintIcon } from '@/components/ui/field-hint';
import ChoicePopover from '@/components/ui/choice-popover';
import AppContext from '@/context/AppContext';
import { useProjectReferences } from '@/hooks/useProjectReferences';

/** Flare 1.15 NPC.cpp craft keys; repeatable ones take one value per line. */
const CRAFT_FIELDS = [
  { key: 'craft_constant_stock', label: 'Craft Stock', placeholder: '1001,1002', multiline: false, tooltip: 'craft_constant_stock — Item IDs this vendor can craft.' },
  { key: 'craft_status_stock', label: 'Craft Status Stock', placeholder: 'status,1001,1002 (one per line)', multiline: true, tooltip: 'craft_status_stock — Status, then item IDs craftable once the status is set. One line each.' },
  { key: 'craft_random_stock', label: 'Craft Random Stock', placeholder: 'loot table or inline loot (one per line)', multiline: true, tooltip: 'craft_random_stock — Loot table file or inline loot for random craft items. One line each.' },
  { key: 'craft_random_stock_count', label: 'Craft Random Count', placeholder: 'min,max', multiline: false, tooltip: 'craft_random_stock_count — Min and optional max random craft items.' },
];

type NpcVendorSettingsDialogProps = {
  isOpen: boolean;
  onClose: () => void;
  onOpenStockDialog?: () => void;
  onOpenUnlockDialog?: () => void;
  onOpenRandomDialog?: () => void;
  onCreateVendorStockGroup: (stockType: 'constant' | 'status' | 'random', selectedGroupId: string | null, npcName: string) => Promise<ItemSummary | null>;
  itemsList: ItemSummary[];
  properties?: Record<string, unknown>;
  embedded?: boolean;
  getEditingObjectProperty: (key: string, fallback?: string) => string;
  updateEditingObjectProperty: (key: string, value: string | null) => void;
};

// Vendor stock section configuration
const NpcVendorSettingsDialog = ({
  isOpen,
  onClose,
  onCreateVendorStockGroup,
  itemsList,
  properties,
  embedded = false,
  getEditingObjectProperty,
  updateEditingObjectProperty,
}: NpcVendorSettingsDialogProps) => {
  const [vendorRequirementsExpanded, setVendorRequirementsExpanded] = useState(true);
  const [vendorStockExpanded, setVendorStockExpanded] = useState(true);
  const [vendorPricingExpanded, setVendorPricingExpanded] = useState(true);
  const [vendorCraftExpanded, setVendorCraftExpanded] = useState(false);

  const {
    position,
    size,
    dialogRef,
    handleHeaderMouseDown,
    handleResizeMouseDown,
  } = useDraggableResizable({ id: 'npc_vendor_settings_dialog', initialWidth: 700, initialHeight: 520, minWidth: 560, minHeight: 420 });

  const appContext = useContext(AppContext);
  const projectPath = typeof appContext?.currentProjectPath === 'string' ? appContext.currentProjectPath : null;
  const statusOptions = useProjectReferences(projectPath, 'statuses');
  const appendStatus = (current: string, next: string) => current.trim() ? `${current.trim()}, ${next}` : next;
  const itemGroups = itemsList.filter((item) => item.role === 'loot_groups');
  const constantStockGroup = getEditingObjectProperty('constant_stock_group', '') || 'none';
  const statusStockGroup = getEditingObjectProperty('status_stock_group', '') || 'none';
  const randomStockGroup = getEditingObjectProperty('random_stock_group', '') || 'none';
  const rawRandomStockCount = getEditingObjectProperty('random_stock_count', '');
  const hasRandomStockCount = rawRandomStockCount.trim().length > 0;
  const randomStockCount = parseRandomStockCount(rawRandomStockCount);
  const rawVendorRatioBuy = getEditingObjectProperty('vendor_ratio_buy', '');
  const useGlobalVendorRatioBuy = rawVendorRatioBuy.trim().length === 0;
  const rawVendorRatioSell = getEditingObjectProperty('vendor_ratio_sell', '');
  const useGlobalVendorRatioSell = rawVendorRatioSell.trim().length === 0;
  const rawVendorRatioSellOld = getEditingObjectProperty('vendor_ratio_sell_old', '');
  const useGlobalVendorRatioSellOld = rawVendorRatioSellOld.trim().length === 0;
  const npcName = getEditingObjectProperty('name', 'Vendor');
  const vendorTabs = parseVendorTabs(getEditingObjectProperty('vendor_tab_enabled', ''));

  const handleUpdateRandomStockCount = (field: 'min' | 'max', value: number) => {
    const minValue = Math.max(1, Math.round(value));
    const next = {
      min: field === 'min' ? minValue : randomStockCount.min,
      max: field === 'max' ? Math.max(randomStockCount.min, Math.round(value)) : Math.max(randomStockCount.min, randomStockCount.max),
    };
    if (field === 'min' && next.max < next.min) {
      next.max = next.min;
    }
    updateEditingObjectProperty('random_stock_count', `${next.min},${next.max}`);
  };

  const handleSelectConstantStockGroup = (groupId: string) => {
    updateEditingObjectProperty('constant_stock_group', groupId === 'none' ? null : groupId);
  };

  const handleSelectStatusStockGroup = (groupId: string) => {
    updateEditingObjectProperty('status_stock_group', groupId === 'none' ? null : groupId);
  };

  const handleSelectRandomStockGroup = (groupId: string) => {
    updateEditingObjectProperty('random_stock_group', groupId === 'none' ? null : groupId);
  };

  const handleCreateVendorStockItem = async (
    stockType: 'constant' | 'status' | 'random',
    selectedGroupId: string | null,
    propertyKey: 'constant_stock_group' | 'status_stock_group' | 'random_stock_group'
  ) => {
    const created = await onCreateVendorStockGroup(stockType, selectedGroupId, npcName);
    if (created) {
      updateEditingObjectProperty(propertyKey, String(created.id));
    }
  };

  const vendorStockSections = [
    {
      title: 'Always Available',
      value: constantStockGroup,
      onSelect: handleSelectConstantStockGroup,
      stockType: 'constant' as const,
      propertyKey: 'constant_stock_group' as const,
      tooltip: 'constant_stock — Items that vendor always sells.',
      buttonTooltip: 'Use an item group or create a new one.',
    },
    {
      title: 'Unlockable',
      value: statusStockGroup,
      onSelect: handleSelectStatusStockGroup,
      stockType: 'status' as const,
      propertyKey: 'status_stock_group' as const,
      tooltip: 'status_stock — Items that vendor sells after a certain status change.',
      buttonTooltip: 'Use an item group or create a new one.',
    },
    {
      title: 'Random',
      value: randomStockGroup,
      onSelect: handleSelectRandomStockGroup,
      stockType: 'random' as const,
      propertyKey: 'random_stock_group' as const,
      tooltip: 'random_stock — Items that the vendor sells randomly. Requires min. and max. number of items.',
      buttonTooltip: 'Use an item group or create a new one.',
    },
  ] as const;

  if (!isOpen && !embedded) return null;

  return (
    <div
      ref={dialogRef}
      className={embedded ? 'flex flex-col w-full h-full min-h-0' : 'bg-background border border-border/70 rounded-lg flex flex-col shadow-xl'}
      style={embedded ? { pointerEvents: 'auto' } : {
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        width: `${size.width}px`,
        height: `${size.height}px`,
        zIndex: 60,
        pointerEvents: 'auto',
      }}
      onClick={(e) => e.stopPropagation()}
    >
      {!embedded && (
      <div
        className="flex items-center justify-between px-4 py-3 border-b border-border cursor-move select-none"
        onMouseDown={handleHeaderMouseDown}
      >
        <div className="flex items-center gap-2">
          <Gift className="w-5 h-5 text-emerald-500" />
          <h3 className="font-semibold">Vendor Settings</h3>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-6 h-6 p-0 hover:bg-transparent"
          onClick={onClose}
        >
          <X className="w-4 h-4 text-muted-foreground" />
        </Button>
      </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="rounded-xl border border-border bg-muted/50 overflow-hidden">
          <Collapsible open={vendorRequirementsExpanded} onOpenChange={setVendorRequirementsExpanded}>
          <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="w-full h-auto px-3 py-3 justify-between gap-3 text-sm font-semibold text-foreground hover:bg-transparent rounded-none"
          >
            <span className="flex items-center gap-2">
              <HandCoins className="w-4 h-4 text-emerald-500" />
              Vendor Requirements
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${vendorRequirementsExpanded ? 'rotate-180' : ''}`} />
          </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-3 pb-3 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                    Vendor Requires Status
                    <HintIcon hint={"vendor_requires_status — The player must have these statuses in order to use this NPC as a vendor."} className="w-4 h-4 text-muted-foreground cursor-pointer" />
                  </Label>
                  <div className="flex items-center gap-1">
                    <Input
                      className="h-10 text-sm"
                      value={getEditingObjectProperty('vendor_requires_status', '')}
                      onChange={(e) => updateEditingObjectProperty('vendor_requires_status', e.target.value)}
                      placeholder="e.g. hero_status"
                    />
                    {statusOptions.length > 0 && (
                      <ChoicePopover
                        options={statusOptions}
                        value=""
                        searchLabel="statuses"
                        align="right"
                        trigger={(open, toggle) => (
                          <Button type="button" variant="ghost" size="icon" aria-label="Choose vendor requires status" aria-expanded={open} onClick={toggle} className="h-8 w-8 shrink-0">
                            <Search className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        onSelect={(value) => updateEditingObjectProperty('vendor_requires_status', appendStatus(getEditingObjectProperty('vendor_requires_status', ''), value))}
                      />
                    )}
                  </div>
                </div>
                <div>
                  <Label className="flex items-center gap-2 text-sm font-medium mb-1">
                    Vendor Requires Not Status
                    <HintIcon hint={"vendor_requires_not_status — The player must not have these statuses in order to use this NPC as a vendor."} className="w-4 h-4 text-muted-foreground cursor-pointer" />
                  </Label>
                  <div className="flex items-center gap-1">
                    <Input
                      className="h-10 text-sm"
                      value={getEditingObjectProperty('vendor_requires_not_status', '')}
                      onChange={(e) => updateEditingObjectProperty('vendor_requires_not_status', e.target.value)}
                      placeholder="e.g. thief_status"
                    />
                    {statusOptions.length > 0 && (
                      <ChoicePopover
                        options={statusOptions}
                        value=""
                        searchLabel="statuses"
                        align="right"
                        trigger={(open, toggle) => (
                          <Button type="button" variant="ghost" size="icon" aria-label="Choose vendor requires not status" aria-expanded={open} onClick={toggle} className="h-8 w-8 shrink-0">
                            <Search className="h-3.5 w-3.5" />
                          </Button>
                        )}
                        onSelect={(value) => updateEditingObjectProperty('vendor_requires_not_status', appendStatus(getEditingObjectProperty('vendor_requires_not_status', ''), value))}
                      />
                    )}
                  </div>
                </div>
              </div>
            </div>
                    </CollapsibleContent>
          </Collapsible>
        </div>

        <div className="rounded-xl border border-border bg-muted/50 overflow-hidden">
          <Collapsible open={vendorStockExpanded} onOpenChange={setVendorStockExpanded}>
          <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="w-full h-auto px-3 py-3 justify-between gap-3 text-sm font-semibold text-foreground hover:bg-transparent rounded-none"
          >
            <span className="flex items-center gap-2">
              <Package className="w-4 h-4 text-cyan-500" />
              Vendor Stock
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${vendorStockExpanded ? 'rotate-180' : ''}`} />
          </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-3 pb-3 space-y-3">
              <NpcVendorShelves
                properties={properties}
                itemsList={itemsList}
                updateProperty={updateEditingObjectProperty}
              />
              {vendorStockSections.map((section) => (
                <div key={section.title} className="rounded-xl border border-border bg-muted/30 p-3">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-sm font-semibold text-foreground whitespace-nowrap">
                        <span>{section.title}</span>
                        <HintIcon hint={section.tooltip} className="w-4 h-4 text-muted-foreground cursor-pointer" />
                      </div>
                      <div className="flex items-center gap-2 flex-nowrap">
                        {section.stockType === 'random' && (
                          <div className="flex items-center gap-1">
                            <Input
                              type="number"
                              className="h-8 w-16 rounded-md px-2 text-xs"
                              value={hasRandomStockCount ? randomStockCount.min : ''}
                              min={1}
                              onChange={(e) => handleUpdateRandomStockCount('min', Number(e.target.value))}
                              placeholder="Min"
                            />
                            <Input
                              type="number"
                              className="h-8 w-16 rounded-md px-2 text-xs"
                              value={hasRandomStockCount ? randomStockCount.max : ''}
                              min={1}
                              onChange={(e) => handleUpdateRandomStockCount('max', Number(e.target.value))}
                              placeholder="Max"
                            />
                          </div>
                        )}
                        <Button
                          size="sm"
                          className="inline-flex items-center rounded-md px-2 py-1 text-[0.65rem] gap-1 bg-orange-500 text-white hover:bg-orange-600"
                          onClick={() => void handleCreateVendorStockItem(section.stockType, section.value === 'none' ? null : section.value, section.propertyKey)}
                        >
                          + New
                        </Button>
                        <Badge variant="outline" className="h-7 px-2 text-[0.65rem] uppercase text-muted-foreground bg-muted border border-border hover:bg-muted">
                          OR
                        </Badge>
                        <Select value={section.value} onValueChange={section.onSelect}>
                          <SelectTrigger className="h-9 text-sm min-w-[160px]">
                            <SelectValue placeholder="Select Item Group" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="none" className="text-[0.65rem]">Select Item Group</SelectItem>
                            {itemGroups.map((item) => (
                              <SelectItem key={item.id} value={String(item.id)} className="text-xs">
                                {item.name || item.fileName}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <HintIcon hint={section.buttonTooltip} className="w-5 h-5 text-muted-foreground cursor-pointer" />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
                    </CollapsibleContent>
          </Collapsible>
        </div>

        <div className="rounded-xl border border-border bg-muted/50 overflow-hidden">
          <Collapsible open={vendorPricingExpanded} onOpenChange={setVendorPricingExpanded}>
          <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="w-full h-auto px-3 py-3 justify-between gap-3 text-sm font-semibold text-foreground hover:bg-transparent rounded-none"
          >
            <span className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-violet-500" />
              Vendor Pricing
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${vendorPricingExpanded ? 'rotate-180' : ''}`} />
          </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-3 pb-3 space-y-4">
              <div className="grid gap-3">
                <div className="grid gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <span>Buy Ratio</span>
                    <HintIcon hint={"vendor_ratio_buy — Multiplier for item prices for the vendor."} className="w-4 h-4 text-muted-foreground cursor-pointer" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      className="h-9 w-32 rounded-md px-2 text-xs"
                      value={useGlobalVendorRatioBuy ? '' : rawVendorRatioBuy}
                      placeholder="Buy Ratio"
                      disabled={useGlobalVendorRatioBuy}
                      onChange={(e) => updateEditingObjectProperty('vendor_ratio_buy', e.target.value.trim() === '' ? '' : e.target.value)}
                    />
                    <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                      <Checkbox
                        id="vendor-global-buy"
                        checked={useGlobalVendorRatioBuy}
                        onCheckedChange={(checked) => {
                          if (checked === true) {
                            updateEditingObjectProperty('vendor_ratio_buy', '');
                          } else {
                            updateEditingObjectProperty('vendor_ratio_buy', '1.0');
                          }
                        }}
                      />
                      <Label htmlFor="vendor-global-buy" className="text-xs font-normal text-muted-foreground">Use global settings</Label>
                    </div>
                  </div>
                </div>

                <div className="grid gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <span>Sell Ratio</span>
                    <HintIcon hint={"vendor_ratio_sell — Multiplier for item prices for the vendor."} className="w-4 h-4 text-muted-foreground cursor-pointer" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      className="h-9 w-32 rounded-md px-2 text-xs"
                      value={useGlobalVendorRatioSell ? '' : rawVendorRatioSell}
                      placeholder="Sell Ratio"
                      disabled={useGlobalVendorRatioSell}
                      onChange={(e) => updateEditingObjectProperty('vendor_ratio_sell', e.target.value.trim() === '' ? '' : e.target.value)}
                    />
                    <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                      <Checkbox
                        id="vendor-global-sell"
                        checked={useGlobalVendorRatioSell}
                        onCheckedChange={(checked) => {
                          if (checked === true) {
                            updateEditingObjectProperty('vendor_ratio_sell', '');
                          } else {
                            updateEditingObjectProperty('vendor_ratio_sell', '0.25');
                          }
                        }}
                      />
                      <Label htmlFor="vendor-global-sell" className="text-xs font-normal text-muted-foreground">Use global settings</Label>
                    </div>
                  </div>
                </div>

                <div className="grid gap-2">
                  <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <span>Buy Back Ratio</span>
                    <HintIcon hint={"vendor_ratio_sell_old — Multiplier for items you sold previously, after you leave the shop and come back."} className="w-4 h-4 text-muted-foreground cursor-pointer" />
                  </div>
                  <div className="flex items-center gap-3">
                    <Input
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      className="h-9 w-32 rounded-md px-2 text-xs"
                      value={useGlobalVendorRatioSellOld ? '' : rawVendorRatioSellOld}
                      placeholder="Buy Back Ratio"
                      disabled={useGlobalVendorRatioSellOld}
                      onChange={(e) => updateEditingObjectProperty('vendor_ratio_sell_old', e.target.value.trim() === '' ? '' : e.target.value)}
                    />
                    <div className="inline-flex items-center gap-2 text-xs text-muted-foreground">
                      <Checkbox
                        id="vendor-global-sell-old"
                        checked={useGlobalVendorRatioSellOld}
                        onCheckedChange={(checked) => {
                          if (checked === true) {
                            updateEditingObjectProperty('vendor_ratio_sell_old', '');
                          } else {
                            updateEditingObjectProperty('vendor_ratio_sell_old', '0.0');
                          }
                        }}
                      />
                      <Label htmlFor="vendor-global-sell-old" className="text-xs font-normal text-muted-foreground">Use global settings</Label>
                    </div>
                  </div>
                </div>
              </div>
            </div>
                    </CollapsibleContent>
          </Collapsible>
        </div>

        <div className="rounded-xl border border-border bg-muted/50 overflow-hidden">
          <Collapsible open={vendorCraftExpanded} onOpenChange={setVendorCraftExpanded}>
          <CollapsibleTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            className="w-full h-auto px-3 py-3 justify-between gap-3 text-sm font-semibold text-foreground hover:bg-transparent rounded-none"
          >
            <span className="flex items-center gap-2">
              <Hammer className="w-4 h-4 text-amber-500" />
              Crafting &amp; Tabs
            </span>
            <ChevronDown className={`w-4 h-4 transition-transform ${vendorCraftExpanded ? 'rotate-180' : ''}`} />
          </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <div className="px-3 pb-3 space-y-3">
              <div className="flex flex-wrap items-center gap-4 text-xs">
                {(['buy', 'sell', 'craft'] as VendorTab[]).map((tab) => (
                  <div key={tab} className="inline-flex items-center gap-1.5 capitalize">
                    <Checkbox
                      id={`vendor-tab-${tab}`}
                      className="h-3.5 w-3.5"
                      checked={vendorTabs[tab]}
                      onCheckedChange={(checked) => updateEditingObjectProperty('vendor_tab_enabled', formatVendorTabs({ ...vendorTabs, [tab]: checked === true }))}
                    />
                    <Label htmlFor={`vendor-tab-${tab}`} className="text-xs font-normal capitalize">{tab}</Label>
                  </div>
                ))}
                <HintIcon hint={"vendor_tab_enabled — Buy and Sell are on by default, Craft is off."} className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
                {(['vendor_gamble_buy', 'vendor_gamble_craft'] as const).map((key) => (
                  <div key={key} className="inline-flex items-center gap-1.5">
                    <Checkbox
                      id={key}
                      className="h-3.5 w-3.5"
                      checked={getEditingObjectProperty(key, '') === 'true'}
                      onCheckedChange={(checked) => updateEditingObjectProperty(key, checked === true ? 'true' : '')}
                    />
                    <Label htmlFor={key} className="text-xs font-normal">{key === 'vendor_gamble_buy' ? 'Gamble Buy' : 'Gamble Craft'}</Label>
                  </div>
                ))}
                <HintIcon hint={"vendor_gamble_buy / vendor_gamble_craft — Hide damage, absorb and bonuses of randomized items on that tab until purchase."} className="w-3.5 h-3.5 text-muted-foreground cursor-help" />
              </div>
              {CRAFT_FIELDS.map((field) => (
                <div key={field.key} className="grid grid-cols-[9rem_1fr] items-start gap-2">
                  <span className="flex items-center gap-1 text-xs text-muted-foreground pt-1.5">
                    {field.label}
                    <HintIcon hint={field.tooltip} className="w-3 h-3 cursor-help" />
                  </span>
                  {field.multiline ? (
                    <Textarea
                      rows={2}
                      className="min-h-0 px-2 py-1 text-xs font-mono resize-y"
                      value={getEditingObjectProperty(field.key, '')}
                      placeholder={field.placeholder}
                      onChange={(e) => updateEditingObjectProperty(field.key, e.target.value)}
                    />
                  ) : (
                    <Input
                      className="h-8 text-xs font-mono"
                      value={getEditingObjectProperty(field.key, '')}
                      placeholder={field.placeholder}
                      onChange={(e) => updateEditingObjectProperty(field.key, e.target.value)}
                    />
                  )}
                </div>
              ))}
            </div>
                    </CollapsibleContent>
          </Collapsible>
        </div>
      </div>

      {!embedded && (
      <div className="flex justify-end border-t border-border p-4">
        <Button
          variant="ghost"
          size="icon"
          className="w-10 h-10"
          onClick={onClose}
          aria-label="Save"
        >
          <Save className="w-4 h-4" />
        </Button>
      </div>
      )}

      {!embedded && (
      <ResizeHandle onMouseDown={handleResizeMouseDown} />
      )}
    </div>
  );
};

export default NpcVendorSettingsDialog;
