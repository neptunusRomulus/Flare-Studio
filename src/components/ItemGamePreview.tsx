import React, { useEffect, useState } from 'react';
import { usePowerIconAtlas } from '@/context/PowerIconAtlasContext';
import type { ItemQuality } from '@/editor/itemQualities';

export type PreviewItem = {
  id?: number;
  name?: string;
  flavor?: string;
  icon?: string;
  level?: number;
  quality?: string;
  price?: string | number;
  price_sell?: string | number;
  max_quantity?: number;
};

type PreviewTab = 'inventory' | 'storage' | 'market';

const TABS: Array<{ id: PreviewTab; label: string }> = [
  { id: 'inventory', label: 'Inventory' },
  { id: 'storage', label: 'Storage' },
  { id: 'market', label: 'Market' },
];

const hasValue = (value: unknown) => value != null && value !== '';

const ItemSlot = ({ icon, overlay, stackable }: { icon: string | null; overlay: string | null; stackable: boolean }) => (
  <div
    className="relative flex h-16 w-16 shrink-0 items-center justify-center border border-zinc-600 bg-zinc-900"
    role="img"
    aria-label="In-game item slot preview"
  >
    {icon ? (
      <img
        src={icon}
        alt=""
        className="h-full w-full object-contain"
        style={{ imageRendering: 'pixelated' }}
        draggable={false}
      />
    ) : (
      <span className="text-[10px] text-zinc-600">No icon</span>
    )}
    {overlay && (
      <img
        src={overlay}
        alt=""
        className="pointer-events-none absolute inset-0 h-full w-full object-contain"
        style={{ imageRendering: 'pixelated' }}
        draggable={false}
      />
    )}
    {stackable && (
      <span className="absolute bottom-0 right-1 text-[10px] font-bold leading-none text-white [text-shadow:1px_1px_0_#000]">1</span>
    )}
  </div>
);

export default function ItemGamePreview({ item, quality }: { item: PreviewItem; quality: ItemQuality }) {
  const { previewIcon } = usePowerIconAtlas();
  const [tab, setTab] = useState<PreviewTab>('inventory');
  useEffect(() => { setTab('inventory'); }, [item.id]);

  const name = String(item.name || 'Unnamed Item');
  const color = quality.color || '#ffffff';
  const level = Number(item.level);
  const stackable = Number(item.max_quantity) > 1;
  const icon = previewIcon(item.icon);
  const overlay = quality.overlayIcon != null ? previewIcon(quality.overlayIcon) : null;
  const flavor = typeof item.flavor === 'string' ? item.flavor.trim() : '';

  return (
    <div className="rounded-md border border-border/70 bg-card p-2.5">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">In-game Preview</span>
        <div role="tablist" aria-label="In-game preview tabs" className="flex items-center gap-1">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={tab === entry.id}
              onClick={() => setTab(entry.id)}
              className={`h-6 rounded px-2 text-[11px] transition-colors ${tab === entry.id
                ? 'bg-orange-500/15 font-semibold text-orange-500'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'}`}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </div>
      <div className="rounded border border-zinc-800 bg-zinc-950 p-3 text-zinc-100">
        <div className="mb-2 text-[10px] font-semibold uppercase tracking-wide text-zinc-500">
          {TABS.find((entry) => entry.id === tab)?.label}
        </div>
        {tab === 'market' ? (
          <div className="flex items-center gap-3">
            <ItemSlot icon={icon} overlay={overlay} stackable={stackable} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold" style={{ color }}>{name}</div>
              {Number.isFinite(level) && level > 0 && <div className="text-[11px] text-zinc-400">Level {level}</div>}
              {flavor && <div className="mt-1 text-[11px] text-zinc-400">{flavor}</div>}
              {(hasValue(item.price) || hasValue(item.price_sell)) && (
                <div className="mt-1.5 space-y-0.5 text-[11px]">
                  {hasValue(item.price) && <div className="text-zinc-300">Buy Price: {String(item.price)}</div>}
                  {hasValue(item.price_sell) && <div className="text-zinc-300">Sell Price: {String(item.price_sell)}</div>}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3">
            <ItemSlot icon={icon} overlay={overlay} stackable={stackable} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold" style={{ color }}>{name}</div>
              {Number.isFinite(level) && level > 0 && <div className="text-[11px] text-zinc-400">Level {level}</div>}
              {flavor && <div className="mt-1 text-[11px] text-zinc-400">{flavor}</div>}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
