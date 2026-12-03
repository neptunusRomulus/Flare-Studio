import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Input } from '@/components/ui/input';

export type ChoiceOption = { value: string; label: string; hint?: string };

/** Searchable card list opened from a small trigger, used for project values. */
export default function ChoicePopover({
  options,
  value,
  searchLabel,
  align = 'left',
  trigger,
  onSelect,
}: {
  options: ChoiceOption[];
  value: string;
  searchLabel: string;
  align?: 'left' | 'right';
  trigger: (_open: boolean, _toggle: () => void) => React.ReactNode;
  onSelect: (_value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    // Capture so Escape closes the list instead of the surrounding event dialog.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter((option) => {
      const haystack = `${option.label} ${option.value} ${option.hint || ''}`.toLowerCase();
      return q.split(/\s+/).every((part) => haystack.includes(part));
    });
  }, [options, query]);

  const choose = (next: string) => {
    onSelect(next);
    setOpen(false);
    setQuery('');
  };

  return (
    <div ref={rootRef} className="relative inline-block max-w-full">
      {trigger(open, () => setOpen((current) => !current))}
      {open ? (
        <div
          className={`absolute z-30 mt-1 w-56 rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-md ${align === 'right' ? 'right-0' : 'left-0'}`}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            }
          }}
        >
          <div className="flex items-center gap-1.5">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              aria-label={`Search ${searchLabel}`}
              className="h-7 text-xs"
              placeholder="Search…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="mt-1.5 max-h-56 space-y-1 overflow-y-auto">
            {filtered.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">No matches</p>
            ) : (
              filtered.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={`w-full rounded-md border px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/50 ${
                    option.value === value ? 'border-primary/60 bg-primary/10' : 'border-border bg-muted/20'
                  }`}
                  onClick={() => choose(option.value)}
                >
                  <span className="font-medium">{option.label}</span>
                  {option.hint && option.hint !== option.label ? (
                    <span className="mt-0.5 block truncate text-[10px] leading-snug text-muted-foreground">
                      {option.hint}
                    </span>
                  ) : null}
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}
    </div>
  );
}
