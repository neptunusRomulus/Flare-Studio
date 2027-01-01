import { ChevronDown, X } from 'lucide-react';
import ChoicePopover, { type ChoiceOption } from '@/components/ui/choice-popover';

type BaseProps = {
  options: ChoiceOption[];
  searchLabel: string;
  placeholder?: string;
  allowCustom?: boolean;
  disabled?: boolean;
  className?: string;
  id?: string;
  ariaLabel?: string;
};

const fieldClass =
  'flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-background px-2.5 text-left text-sm shadow-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50';

const valueLabel = (value: string | undefined, options: ChoiceOption[], placeholder: string) => {
  const selected = options.find((option) => option.value === value);
  if (selected) return selected.label;
  return value || placeholder;
};

/** A readable value picker for a project reference. Shows names, keeps ids behind the picker. */
export function ReferenceField({
  value = '',
  onChange,
  options,
  searchLabel,
  placeholder = 'Choose…',
  allowCustom = true,
  disabled = false,
  className = '',
  id,
  ariaLabel,
}: BaseProps & { value?: string; onChange: (value: string) => void }) {
  const label = valueLabel(value, options, placeholder);
  return (
    <ChoicePopover
      options={options}
      value={value}
      searchLabel={searchLabel}
      allowCustom={allowCustom}
      onSelect={onChange}
      trigger={(open, toggle) => (
        <button
          id={id}
          type="button"
          disabled={disabled}
          aria-label={ariaLabel}
          aria-haspopup="listbox"
          aria-expanded={open}
          title={value || undefined}
          onClick={toggle}
          className={`${fieldClass} ${className}`}
        >
          <span className={`truncate ${value ? '' : 'text-muted-foreground'}`}>{label}</span>
          <ChevronDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
        </button>
      )}
    />
  );
}

/** One or more references, shown as readable chips with a picker and per-chip removal. */
export function ReferenceListField({
  value = '',
  onChange,
  options,
  searchLabel,
  placeholder = 'Add…',
  allowCustom = true,
  disabled = false,
  className = '',
  id,
  separator = ',',
}: BaseProps & {
  value?: string;
  onChange: (value: string) => void;
  separator?: ',' | '\n';
}) {
  const split = (text: string) => text.split(separator === '\n' ? /\r?\n/ : /,/).map((part) => part.trim()).filter(Boolean);
  const values = split(value);
  const labelFor = (item: string) => options.find((option) => option.value === item)?.label || item;
  const add = (next: string) => {
    if (!next || values.includes(next)) return;
    onChange(separator === '\n' ? [...values, next].join('\n') : [...values, next].join(','));
  };
  const remove = (item: string) => {
    onChange((separator === '\n' ? values.filter((entry) => entry !== item).join('\n') : values.filter((entry) => entry !== item).join(',')));
  };
  return (
    <div className={`flex min-h-8 w-full flex-wrap items-center gap-1 rounded-md border border-input bg-background px-1.5 py-1 shadow-sm ${className}`}>
      {values.map((item) => (
        <span key={item} className="inline-flex max-w-full items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs">
          <span className="truncate">{labelFor(item)}</span>
          {!disabled ? (
            <button type="button" aria-label={`Remove ${labelFor(item)}`} className="text-muted-foreground hover:text-foreground" onClick={() => remove(item)}>
              <X className="h-3 w-3" />
            </button>
          ) : null}
        </span>
      ))}
      {!disabled ? (
        <ChoicePopover
          options={options.filter((option) => !values.includes(option.value))}
          value=""
          searchLabel={searchLabel}
          allowCustom={allowCustom}
          onSelect={add}
          trigger={(open, toggle) => (
            <button
              id={id}
              type="button"
              aria-haspopup="listbox"
              aria-expanded={open}
              onClick={toggle}
              className="h-6 rounded px-1.5 text-xs text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            >
              {values.length ? '+' : placeholder}
            </button>
          )}
        />
      ) : null}
    </div>
  );
}
