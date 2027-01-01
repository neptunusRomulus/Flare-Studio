import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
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
  allowCustom = false,
  customLabel = 'Use',
}: {
  options: ChoiceOption[];
  value: string;
  searchLabel: string;
  align?: 'left' | 'right';
  trigger: (_open: boolean, _toggle: () => void) => React.ReactNode;
  onSelect: (_value: string) => void;
  allowCustom?: boolean;
  customLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [position, setPosition] = useState<{
    left: number;
    width: number;
    maxHeight: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  // Fixed positioning in a portal so the list is never clipped by a scrolling dialog or its edges.
  useLayoutEffect(() => {
    if (!open) {
      setPosition(null);
      return;
    }
    const update = () => {
      const trigger = rootRef.current;
      if (!trigger) return;
      const rect = trigger.getBoundingClientRect();
      const boundaryEl = trigger.closest('[data-floating-window]');
      const boundary = boundaryEl
        ? boundaryEl.getBoundingClientRect()
        : { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
      const margin = 8;
      const gap = 4;
      const width = Math.min(224, Math.max(120, boundary.right - boundary.left - margin * 2));
      let left = align === 'right' ? rect.right - width : rect.left;
      left = Math.min(Math.max(boundary.left + margin, left), Math.max(boundary.left + margin, boundary.right - margin - width));
      const spaceBelow = boundary.bottom - rect.bottom - gap - margin;
      const spaceAbove = rect.top - boundary.top - gap - margin;
      const openUp = spaceBelow < 160 && spaceAbove > spaceBelow;
      const available = Math.max(80, openUp ? spaceAbove : spaceBelow);
      setPosition(
        openUp
          ? { left, width, maxHeight: available, bottom: window.innerHeight - rect.top + gap }
          : { left, width, maxHeight: available, top: rect.bottom + gap },
      );
    };
    update();
    window.addEventListener('resize', update);
    window.addEventListener('scroll', update, true);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('scroll', update, true);
    };
  }, [open, align]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      setOpen(false);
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
      {open && position
        ? createPortal(
            <div
              ref={popoverRef}
              className="fixed z-[80] flex flex-col rounded-md border border-border bg-popover p-2 text-popover-foreground shadow-md"
              style={{
                left: `${position.left}px`,
                width: `${position.width}px`,
                maxHeight: `${position.maxHeight}px`,
                top: position.top != null ? `${position.top}px` : undefined,
                bottom: position.bottom != null ? `${position.bottom}px` : undefined,
              }}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  event.stopPropagation();
                  setOpen(false);
                }
              }}
            >
              <div className="flex shrink-0 items-center gap-1.5">
                <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                <Input
                  autoFocus
                  aria-label={`Search ${searchLabel}`}
                  className="h-7 min-w-0 flex-1 text-xs"
                  placeholder="Search…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
              <div className="mt-1.5 min-h-0 space-y-1 overflow-y-auto">
                {allowCustom && query.trim() && !filtered.some((option) => option.value === query.trim()) ? (
                  <button
                    type="button"
                    className="mb-1 w-full rounded-md border border-dashed px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/50"
                    onClick={() => choose(query.trim())}
                  >
                    <span className="block break-words font-medium">{customLabel} “{query.trim()}”</span>
                    <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">Use this exact value</span>
                  </button>
                ) : null}
                {filtered.length === 0 && (!allowCustom || !query.trim()) ? (
                  <p className="px-1 py-2 text-xs text-muted-foreground">No matches</p>
                ) : filtered.length > 0 ? (
                  filtered.map((option) => (
                    <button
                      key={option.value}
                      type="button"
                      className={`w-full rounded-md border px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/50 ${
                        option.value === value ? 'border-primary/60 bg-primary/10' : 'border-border bg-muted/20'
                      }`}
                      onClick={() => choose(option.value)}
                    >
                      <span className="block break-words font-medium">{option.label}</span>
                      {option.hint && option.hint !== option.label ? (
                        <span className="mt-0.5 block break-words text-[10px] leading-snug text-muted-foreground">
                          {option.hint}
                        </span>
                      ) : null}
                    </button>
                  ))
                ) : null}
              </div>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
