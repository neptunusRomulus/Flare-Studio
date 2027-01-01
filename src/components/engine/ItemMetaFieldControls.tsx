import { useState } from 'react';
import { ChevronDown, ChevronUp, Library, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import IconLibraryDialog from '@/components/ui/icon-library-dialog';
import type { ChoiceOption } from '@/components/ui/choice-popover';
import { ReferenceField } from '@/components/ui/reference-field';
import { usePowerIconAtlas } from '@/context/PowerIconAtlasContext';
import { parseSetBonus, parseSortOrder, serializeSetBonus, serializeSortOrder } from '@/editor/itemMeta';

/** An engine icon id with the same preview + Icon Library picker as the item editor. */
export function ItemMetaIconField({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const { previewIcon } = usePowerIconAtlas();
  const [open, setOpen] = useState(false);
  const preview = previewIcon(value);
  const selectedIndex = /^\d+$/.test(value.trim()) ? Number(value.trim()) : null;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <div
        role="img"
        aria-label={`${label} preview`}
        className="h-8 w-8 shrink-0 rounded-sm border border-border bg-muted/30 bg-contain bg-center bg-no-repeat"
        style={preview ? { backgroundImage: `url("${preview}")`, imageRendering: 'pixelated' } : undefined}
      />
      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder="Icon ID"
        aria-label={label}
        className="h-8 min-w-0 flex-1 text-xs"
      />
      <Button type="button" variant="outline" size="sm" className="h-8 shrink-0 text-xs" onClick={() => setOpen(true)}>
        <Library className="mr-1 h-3 w-3" />Library
      </Button>
      <IconLibraryDialog
        open={open}
        onOpenChange={setOpen}
        title={`Choose ${label}`}
        selectedIndex={selectedIndex}
        onSelect={(index) => onChange(String(index))}
        zIndex={10000}
      />
    </div>
  );
}

/** `required_items,target,value` with the target chosen from the project. */
export function ItemMetaSetBonusField({
  value,
  onChange,
  targetOptions,
  targetLabel,
  targetPlaceholder,
  searchLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  targetOptions: ChoiceOption[];
  targetLabel: string;
  targetPlaceholder: string;
  searchLabel: string;
}) {
  const parts = parseSetBonus(value);
  const write = (patch: Partial<typeof parts>) => onChange(serializeSetBonus({ ...parts, ...patch }));
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Input
        type="number"
        inputMode="numeric"
        min={0}
        step={1}
        width="num"
        value={parts.requirement}
        onChange={(event) => write({ requirement: event.target.value })}
        placeholder="Count"
        aria-label="Required item count"
        className="h-8 text-xs"
      />
      <ReferenceField
        value={parts.target}
        onChange={(target) => write({ target })}
        options={targetOptions}
        searchLabel={searchLabel}
        placeholder={targetPlaceholder}
        ariaLabel={targetLabel}
        className="h-8 flex-1"
      />
      <Input
        width="short"
        value={parts.value}
        onChange={(event) => write({ value: event.target.value })}
        placeholder="Value"
        aria-label="Bonus value"
        className="h-8 text-xs"
      />
    </div>
  );
}

/** Ordered type/quality ids, with up/down/remove and a picker for adding more. */
export function ItemMetaSortOrderField({
  value,
  onChange,
  options,
  searchLabel,
  ariaLabel,
}: {
  value: string;
  onChange: (value: string) => void;
  options: ChoiceOption[];
  searchLabel: string;
  ariaLabel: string;
}) {
  const ids = parseSortOrder(value);
  const labelFor = (id: string) => options.find((option) => option.value === id)?.label || id;
  const write = (next: string[]) => onChange(serializeSortOrder(next));
  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    const next = [...ids];
    [next[index], next[target]] = [next[target], next[index]];
    write(next);
  };
  const remaining = options.filter((option) => !ids.includes(option.value));
  return (
    <div className="space-y-1">
      {ids.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">No custom order.</p>
      ) : (
        <div className="max-h-48 space-y-0.5 overflow-y-auto pr-1">
          {ids.map((id, index) => {
            const label = labelFor(id);
            return (
              <div key={`${id}:${index}`} className="flex min-w-0 items-center gap-1 rounded px-1 py-0.5 hover:bg-muted/40">
                <span className="w-5 shrink-0 text-right text-[10px] tabular-nums text-muted-foreground">{index + 1}</span>
                <span className="min-w-0 flex-1 truncate text-xs">{label}</span>
                {label !== id ? <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{id}</span> : null}
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 shrink-0"
                  aria-label={`Move ${label} up`}
                  disabled={index === 0}
                  onClick={() => move(index, -1)}
                >
                  <ChevronUp className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 shrink-0"
                  aria-label={`Move ${label} down`}
                  disabled={index === ids.length - 1}
                  onClick={() => move(index, 1)}
                >
                  <ChevronDown className="h-3 w-3" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-5 w-5 shrink-0"
                  aria-label={`Remove ${label} from sort order`}
                  onClick={() => write(ids.filter((_, current) => current !== index))}
                >
                  <X className="h-3 w-3" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
      <ReferenceField
        value=""
        onChange={(id) => {
          if (id && !ids.includes(id)) write([...ids, id]);
        }}
        options={remaining}
        searchLabel={searchLabel}
        placeholder="Add to order"
        ariaLabel={ariaLabel}
        className="h-8"
      />
    </div>
  );
}
