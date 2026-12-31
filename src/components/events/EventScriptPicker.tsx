import { useMemo, useState } from 'react';
import { ChevronDown, Pencil, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ChoicePopover from '@/components/ui/choice-popover';
import { Input } from '@/components/ui/input';
import { eventScriptDisplayName } from '@/editor/eventScripts';

/** Project event picker: lists every event by name, with a manual path fallback. */
export default function EventScriptPicker({
  value,
  scripts,
  onChange,
  ariaLabel,
  placeholder = 'Choose an event',
}: {
  value: string;
  scripts?: string[];
  onChange: (_value: string) => void;
  ariaLabel: string;
  placeholder?: string;
}) {
  const [manual, setManual] = useState(false);
  const options = useMemo(
    () =>
      [...new Set((scripts || []).map((path) => String(path).replace(/\\/g, '/')))].filter(Boolean)
        .map((path) => ({ value: path, label: eventScriptDisplayName(path) }))
        .sort((a, b) => a.label.localeCompare(b.label)),
    [scripts],
  );

  if (manual) {
    return (
      <div className="flex min-w-0 flex-1 items-center gap-1">
        <Input
          aria-label={ariaLabel}
          width="full"
          className="h-7 min-w-0 flex-1 font-mono text-xs"
          placeholder="scripts/event.txt"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          className="h-7 w-7 shrink-0"
          aria-label={`Pick ${ariaLabel} from events`}
          onClick={() => setManual(false)}
        >
          <Search className="h-3.5 w-3.5" />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <ChoicePopover
        options={options}
        value={value}
        searchLabel="events"
        align="right"
        onSelect={onChange}
        trigger={(open, toggle) => (
          <button
            type="button"
            aria-label={ariaLabel}
            aria-expanded={open}
            title={value || undefined}
            className="inline-flex h-7 min-w-0 max-w-full items-center gap-1 rounded-md border border-input bg-background px-2 text-xs hover:bg-muted/50"
            onClick={toggle}
          >
            <span className="truncate">{value ? eventScriptDisplayName(value) : placeholder}</span>
            <ChevronDown className="h-3 w-3 shrink-0" />
          </button>
        )}
      />
      <Button
        type="button"
        variant="outline"
        size="icon"
        className="h-7 w-7 shrink-0"
        aria-label={`Type ${ariaLabel} path`}
        title="Type an event file path"
        onClick={() => setManual(true)}
      >
        <Pencil className="h-3.5 w-3.5" />
      </Button>
    </div>
  );
}
