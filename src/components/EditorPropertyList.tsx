import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { useState } from 'react';
import { Search, X } from 'lucide-react';
import SearchablePalette, { type SearchablePaletteEntry } from '@/components/ui/searchable-palette';
import DraftInput from '@/components/powers/DraftInput';
import { Switch } from '@/components/ui/switch';
import Tooltip from '@/components/ui/tooltip';
import { InlineConfirm } from '@/components/ui/inline-confirm';
import ChoicePopover, { type ChoiceOption } from '@/components/ui/choice-popover';

export type EditorProperty = {
  key: string;
  label: string;
  value: string;
  tooltip?: string;
  /** 'toggle' renders an on/off switch writing "true"/"false". */
  kind?: 'text' | 'toggle';
  /** id of a <datalist> with suggestions (e.g. Story Flags). */
  list?: string;
  /** Project values shown in a searchable card picker beside the field. */
  options?: ChoiceOption[];
  /** Custom writer for a picked value; defaults to changing the field value. */
  onPick?: (value: string) => void;
};

type Props = {
  title?: string | null;
  properties: EditorProperty[];
  catalog: SearchablePaletteEntry[];
  onChange: (key: string, value: string) => void;
  onAdd: (key: string) => void;
  onRemove: (key: string) => void;
};

/** Properties list + Add property palette, same shape as the NPC editor. */
const EditorPropertyList = ({ title = 'Properties', properties, catalog, onChange, onAdd, onRemove }: Props) => {
  const [confirmKey, setConfirmKey] = useState<string | null>(null);
  return (
    <section className="space-y-2">
      {title ? <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{title}</div> : null}
      <div className="space-y-1">
        {properties.map((property) => (
          <div key={property.key} className="flex items-center gap-2">
            <Tooltip content={property.tooltip || property.key} side="left">
              <Label className="w-36 shrink-0 text-xs text-foreground truncate font-normal">{property.label}</Label>
            </Tooltip>
            {property.kind === 'toggle' ? (
              <div className="flex-1 h-7 flex items-center">
                <Switch
                  checked={property.value.trim().toLowerCase() !== 'false'}
                  onCheckedChange={(checked) => onChange(property.key, checked ? 'true' : 'false')}
                  aria-label={property.label}
                />
              </div>
            ) : (
              <div className="flex flex-1 items-center gap-1">
                <DraftInput
                  className="h-7 text-xs flex-1"
                  value={property.value}
                  list={property.list}
                  onChange={(event) => onChange(property.key, event.target.value)}
                  aria-label={property.label}
                />
                {property.options && property.options.length > 0 && (
                  <ChoicePopover
                    options={property.options}
                    value={property.value}
                    searchLabel={property.label.toLowerCase()}
                    align="right"
                    trigger={(open, toggle) => (
                      <Button type="button" variant="ghost" size="icon" className="h-6 w-6 shrink-0" aria-label={`Choose ${property.label}`} aria-expanded={open} onClick={toggle}>
                        <Search className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    onSelect={(value) => (property.onPick ? property.onPick(value) : onChange(property.key, value))}
                  />
                )}
              </div>
            )}
            <InlineConfirm
              open={confirmKey === property.key}
              onCancel={() => setConfirmKey(null)}
              onConfirm={() => {
                onRemove(property.key);
                setConfirmKey(null);
              }}
              message="Remove this property?"
            >
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-6 w-6 flex items-center justify-center rounded hover:bg-muted text-muted-foreground p-0"
                aria-label={`Remove ${property.label}`}
                onClick={() => setConfirmKey(property.key)}
              >
                <X className="w-3.5 h-3.5" />
              </Button>
            </InlineConfirm>
          </div>
        ))}
      </div>
      {catalog.length > 0 && <SearchablePalette entries={catalog} onSelect={onAdd} />}
    </section>
  );
};

export default EditorPropertyList;
