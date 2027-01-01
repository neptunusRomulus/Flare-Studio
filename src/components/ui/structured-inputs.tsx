import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { X } from 'lucide-react';

type FieldProps = {
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
};

/** Two comma-separated values (for example x,y or min,max) shown as separate inputs. */
export function RangeField({ value, onChange, ariaLabel, firstLabel = 'First', secondLabel = 'Second', className = '', disabled = false }: FieldProps & { firstLabel?: string; secondLabel?: string }) {
  const parts = value === '' ? ['', ''] : value.split(',').map((part) => part.trim());
  const first = parts[0] ?? '';
  const second = parts[1] ?? '';
  const rest = parts.slice(2);
  const write = (nextFirst: string, nextSecond: string) => {
    const next = [nextFirst, nextSecond, ...rest].map((part) => part).join(',');
    onChange(next === ',' ? '' : next);
  };
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-1 ${className}`}>
      <Input type="number" step="any" disabled={disabled} aria-label={`${ariaLabel} ${firstLabel}`} className="h-7 min-w-[4.5rem] text-xs" value={first} onChange={(event) => write(event.target.value, second)} />
      <Input type="number" step="any" disabled={disabled} aria-label={`${ariaLabel} ${secondLabel}`} className="h-7 min-w-[4.5rem] text-xs" value={second} onChange={(event) => write(first, event.target.value)} />
    </div>
  );
}

/** An RGB triple shown as three numeric inputs. */
export function ColorField({ value, onChange, ariaLabel, className = '', disabled = false }: FieldProps) {
  const parts = value === '' ? ['', '', ''] : value.split(',').map((part) => part.trim());
  const write = (index: number, nextValue: string) => {
    const next = [0, 1, 2].map((partIndex) => index === partIndex ? nextValue : (parts[partIndex] ?? ''));
    onChange(next.every((part) => part === '') ? '' : next.join(','));
  };
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-1 ${className}`}>
      {['Red', 'Green', 'Blue'].map((channel, index) => (
        <Input key={channel} type="number" min={0} max={255} disabled={disabled} aria-label={`${ariaLabel} ${channel}`} className="h-7 min-w-[4rem] text-xs" value={parts[index] ?? ''} onChange={(event) => write(index, event.target.value)} />
      ))}
    </div>
  );
}

/** Comma-separated names shown as removable tokens plus an add input. */
export function ChipsField({ value, onChange, ariaLabel, placeholder = 'Add one and press Enter', className = '', disabled = false }: FieldProps & { placeholder?: string }) {
  const [draft, setDraft] = useState('');
  const items = value.split(',').map((item) => item.trim()).filter(Boolean);
  const add = () => {
    const next = draft.trim();
    if (!next) return;
    if (!items.includes(next)) onChange([...items, next].join(','));
    setDraft('');
  };
  return (
    <div className={`rounded-md border border-input bg-background px-2 py-1 ${className}`}>
      <div className="flex flex-wrap items-center gap-1">
        {items.map((item) => (
          <span key={item} className="inline-flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs">
            {item}
            <Button type="button" variant="ghost" size="icon" className="h-4 w-4" disabled={disabled} aria-label={`Remove ${item}`} onClick={() => onChange(items.filter((part) => part !== item).join(','))}>
              <X className="h-2.5 w-2.5" />
            </Button>
          </span>
        ))}
        <Input
          disabled={disabled}
          aria-label={ariaLabel}
          className="h-6 min-w-[8rem] flex-1 border-0 bg-transparent px-1 text-xs shadow-none focus-visible:ring-0"
          placeholder={placeholder}
          value={draft}
          onChange={(event) => {
            const next = event.target.value;
            if (next.includes(',')) {
              const tokens = next.split(',').map((token) => token.trim()).filter(Boolean);
              const merged = [...items];
              for (const token of tokens) if (!merged.includes(token)) merged.push(token);
              onChange(merged.join(','));
              setDraft('');
            } else {
              setDraft(next);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
          onBlur={add}
        />
      </div>
    </div>
  );
}

/** A readable list of x,y route points; stored one point per line, matching the map editor. */
export function WaypointsField({ value, onChange, ariaLabel, className = '', disabled = false }: FieldProps) {
  const points = value.split(/\r?\n|;/).map((point) => point.trim()).filter(Boolean);
  const write = (next: string[]) => onChange(next.filter(Boolean).join('\n'));
  const update = (index: number, point: string) => write(points.map((part, partIndex) => partIndex === index ? point : part));
  return (
    <div className={`space-y-1 ${className}`}>
      {points.map((point, index) => (
        <div key={index} className="flex items-center gap-1">
          <RangeField value={point} onChange={(next) => update(index, next)} ariaLabel={`${ariaLabel} ${index + 1}`} firstLabel="X" secondLabel="Y" />
          <Button type="button" variant="ghost" size="icon" disabled={disabled} className="h-7 w-7" aria-label={`Remove ${ariaLabel} ${index + 1}`} onClick={() => write(points.filter((_, partIndex) => partIndex !== index))}>
            <X className="h-3 w-3" />
          </Button>
        </div>
      ))}
      <Button type="button" variant="outline" size="sm" disabled={disabled} className="h-7 text-xs" onClick={() => write([...points, ''])}>
        Add point
      </Button>
    </div>
  );
}

/** A single value or a min,max range, shown as two optional fields. */
export function OptionalRangeField({ value, onChange, ariaLabel, firstLabel = 'Minimum', secondLabel = 'Maximum', className = '', disabled = false }: FieldProps & { firstLabel?: string; secondLabel?: string }) {
  const parts = value === '' ? ['', ''] : value.split(',').map((part) => part.trim());
  const first = parts[0] ?? '';
  const second = parts[1] ?? '';
  const write = (nextFirst: string, nextSecond: string) => {
    if (nextFirst && nextSecond) onChange(`${nextFirst},${nextSecond}`);
    else onChange(nextFirst || nextSecond);
  };
  return (
    <div className={`flex min-w-0 flex-1 items-center gap-1 ${className}`}>
      <Input type="number" step="any" disabled={disabled} aria-label={`${ariaLabel} ${firstLabel}`} placeholder={firstLabel} className="h-7 min-w-[4.5rem] text-xs" value={first} onChange={(event) => write(event.target.value, second)} />
      <Input type="number" step="any" disabled={disabled} aria-label={`${ariaLabel} ${secondLabel}`} placeholder={secondLabel} className="h-7 min-w-[4.5rem] text-xs" value={second} onChange={(event) => write(first, event.target.value)} />
    </div>
  );
}
