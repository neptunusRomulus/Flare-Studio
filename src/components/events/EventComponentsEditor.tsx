import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { FieldHint } from '@/components/ui/field-hint';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import {
  EVENT_COMPONENT_CATALOG,
  EVENT_COMPONENT_GROUPS,
  eventComponentEntry,
  type EventComponentCatalogEntry,
} from '@/editor/eventComponentCatalog';
import {
  fileOptions,
  mapOptionsFromProject,
  parseIntermapValue,
  serializeIntermapValue,
  type EventChoiceOption,
} from '@/editor/eventComponentValues';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';
import { PROCGEN_RULES_LIST_ID } from '@/editor/procgenRules';
import type { EventScriptComponent } from '@/editor/eventScripts';

type Props = {
  components: EventScriptComponent[];
  onChange: (_next: EventScriptComponent[]) => void;
  scripts?: string[];
  books?: string[];
  cutscenes?: string[];
  /** Raw `listMaps` names (Cave.json / Cave.txt). */
  maps?: string[];
  /** `maps/random/lists/*.txt` paths for intermap_random. */
  randomMapLists?: string[];
  /** `maps/procgen_rules/*.txt` paths for procgen_filename. */
  procgenRules?: string[];
};

const isOn = (value: string) => /^(true|1)$/i.test(String(value || '').trim());

const stemOf = (path: string) => (String(path || '').replace(/\\/g, '/').split('/').pop() || '').replace(/\.[^.]+$/, '');

const searchLabelFor = (entry: EventComponentCatalogEntry) => {
  if (entry.list === 'script') return 'scripts';
  if (entry.list === 'book') return 'books';
  if (entry.list === 'cutscene') return 'cutscenes';
  if (entry.list === 'procgen') return 'procgen files';
  return entry.label.toLowerCase();
};

const CardShell = ({
  tip,
  onRemove,
  removeLabel,
  children,
}: {
  tip: string;
  onRemove: () => void;
  removeLabel: string;
  children: React.ReactNode;
}) => (
  <div className="flex items-start gap-2 rounded-md border border-border bg-muted/20 px-2.5 py-2 text-xs">
    <FieldHint hint={tip}>
      <div className="flex-1 min-w-0 flex flex-wrap items-center gap-x-1 gap-y-1 leading-relaxed">
        {children}
      </div>
    </FieldHint>
    <Button
      type="button"
      variant="ghost"
      size="icon"
      className="h-6 w-6 shrink-0"
      aria-label={removeLabel}
      onClick={onRemove}
    >
      <X className="w-3.5 h-3.5" />
    </Button>
  </div>
);

/** Searchable card list opened from a small trigger, used for project values. */
function ChoicePopover({
  options,
  value,
  searchLabel,
  align = 'left',
  trigger,
  onSelect,
}: {
  options: EventChoiceOption[];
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

function MapValueField({
  value,
  options,
  index,
  onChange,
}: {
  value: string;
  options: EventChoiceOption[];
  index: number;
  onChange: (_value: string) => void;
}) {
  const parsed = parseIntermapValue(value);
  const selected = options.find((option) => option.value.toLowerCase() === parsed.map.toLowerCase());
  const looksLikeMap = !parsed.map || !/^-?\d+$/.test(parsed.map);

  if (!options.length || !looksLikeMap) {
    return (
      <Input
        aria-label={`Travels to another map value ${index + 1}`}
        width="path"
        className="h-7 text-xs"
        placeholder="maps/cave.txt, 10, 12"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }

  const set = (patch: Partial<ReturnType<typeof parseIntermapValue>>) => {
    onChange(serializeIntermapValue({ ...parsed, ...patch }));
  };

  return (
    <>
      <ChoicePopover
        options={options}
        value={parsed.map}
        searchLabel="maps"
        align="right"
        onSelect={(map) => set({ map })}
        trigger={(open, toggle) => (
          <button
            type="button"
            aria-label={`Choose map ${index + 1}`}
            aria-expanded={open}
            className="inline-flex h-7 max-w-full items-center gap-1 rounded-md border border-input bg-background px-2 text-xs hover:bg-muted/50"
            onClick={toggle}
          >
            <span className="truncate">{selected?.label || (parsed.map ? stemOf(parsed.map) : 'Choose a map')}</span>
            <ChevronDown className="h-3 w-3 shrink-0" />
          </button>
        )}
      />
      <Input
        aria-label={`Map X ${index + 1}`}
        width="num"
        className="h-7 text-xs"
        placeholder="X"
        value={parsed.x}
        onChange={(event) => set({ x: event.target.value })}
      />
      <Input
        aria-label={`Map Y ${index + 1}`}
        width="num"
        className="h-7 text-xs"
        placeholder="Y"
        value={parsed.y}
        onChange={(event) => set({ y: event.target.value })}
      />
      <Input
        aria-label={`Map spawn ID ${index + 1}`}
        width="short"
        className="h-7 text-xs"
        placeholder="Spawn ID"
        value={parsed.spawn}
        onChange={(event) => set({ spawn: event.target.value })}
      />
    </>
  );
}

function FileValueField({
  entry,
  value,
  options,
  index,
  onChange,
}: {
  entry: EventComponentCatalogEntry;
  value: string;
  options: EventChoiceOption[];
  index: number;
  onChange: (_value: string) => void;
}) {
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <Input
        aria-label={`${entry.label} value ${index + 1}`}
        width="full"
        className="h-7 min-w-0 flex-1 text-xs"
        placeholder={entry.placeholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {options.length ? (
        <ChoicePopover
          options={options}
          value={value}
          searchLabel={searchLabelFor(entry)}
          align="right"
          onSelect={onChange}
          trigger={(open, toggle) => (
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-7 w-7 shrink-0"
              aria-label={`Browse ${entry.label} ${index + 1}`}
              aria-expanded={open}
              onClick={toggle}
            >
              <Search className="h-3.5 w-3.5" />
            </Button>
          )}
        />
      ) : null}
    </div>
  );
}

/** Event component cards: every EventManager component, picked from a card grid. */
export default function EventComponentsEditor({
  components,
  onChange,
  scripts,
  books,
  cutscenes,
  maps,
  randomMapLists,
  procgenRules,
}: Props) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState('');

  const used = useMemo(() => new Set(components.map((row) => row.key)), [components]);

  const mapChoices = useMemo(() => mapOptionsFromProject(maps || []), [maps]);
  const randomListChoices = useMemo(() => fileOptions(randomMapLists || []), [randomMapLists]);
  const scriptChoices = useMemo(() => fileOptions(scripts || []), [scripts]);
  const bookChoices = useMemo(
    () => [{ value: 'close', label: 'Close the book', hint: 'close' }, ...fileOptions(books || [])],
    [books],
  );
  const cutsceneChoices = useMemo(() => fileOptions(cutscenes || []), [cutscenes]);
  const procgenChoices = useMemo(() => fileOptions(procgenRules || []), [procgenRules]);

  const choicesFor = (entry: EventComponentCatalogEntry): EventChoiceOption[] => {
    if (entry.list === 'script') return scriptChoices;
    if (entry.list === 'book') return bookChoices;
    if (entry.list === 'cutscene') return cutsceneChoices;
    if (entry.list === 'procgen') return procgenChoices;
    return [];
  };

  const update = (index: number, patch: Partial<EventScriptComponent>) => {
    onChange(components.map((row, i) => (i === index ? { ...row, ...patch } : row)));
  };

  const add = (entry: EventComponentCatalogEntry) => {
    onChange([...components, { key: entry.key, value: entry.kind === 'toggle' ? 'true' : '' }]);
    setQuery('');
    setPickerOpen(false);
  };

  const addCustom = () => {
    onChange([...components, { key: '', value: '' }]);
    setQuery('');
    setPickerOpen(false);
  };

  const visibleEntries = EVENT_COMPONENT_CATALOG.filter((entry) => {
    if (!entry.repeatable && used.has(entry.key)) return false;
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const haystack = [entry.label, entry.key, entry.description, ...(entry.synonyms || [])].join(' ').toLowerCase();
    return q.split(/\s+/).every((part) => haystack.includes(part));
  });

  return (
    <div className="space-y-2">
      {components.map((row, index) => {
        const entry = eventComponentEntry(row.key);
        const label = entry?.label || 'Custom component';
        const tip = entry ? `${entry.description} · ${entry.key}` : 'Add a component by its Flare key.';
        const fileChoices = entry ? choicesFor(entry) : [];

        return (
          <CardShell
            key={index}
            tip={tip}
            removeLabel={`Remove ${label} ${index + 1}`}
            onRemove={() => onChange(components.filter((_, i) => i !== index))}
          >
            {entry ? (
              <>
                <span>{entry.label}</span>
                {entry.kind === 'toggle' ? (
                  <Switch
                    aria-label={`${entry.label} ${index + 1}`}
                    checked={isOn(row.value)}
                    onCheckedChange={(checked) => update(index, { value: checked ? 'true' : 'false' })}
                  />
                ) : entry.key === 'intermap' ? (
                  <MapValueField
                    value={row.value}
                    options={mapChoices}
                    index={index}
                    onChange={(value) => update(index, { value })}
                  />
                ) : entry.key === 'intermap_random' && randomListChoices.length ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1">
                    <ChoicePopover
                      options={randomListChoices}
                      value={row.value}
                      searchLabel="random map lists"
                      align="right"
                      onSelect={(value) => update(index, { value })}
                      trigger={(open, toggle) => (
                        <button
                          type="button"
                          aria-label={`Choose random map list ${index + 1}`}
                          aria-expanded={open}
                          className="inline-flex h-7 max-w-full items-center gap-1 rounded-md border border-input bg-background px-2 text-xs hover:bg-muted/50"
                          onClick={toggle}
                        >
                          <span className="truncate">
                            {row.value ? stemOf(row.value) : 'Choose a random map list'}
                          </span>
                          <ChevronDown className="h-3 w-3 shrink-0" />
                        </button>
                      )}
                    />
                  </div>
                ) : entry.list === 'script' || entry.list === 'book' || entry.list === 'cutscene' || entry.list === 'procgen' ? (
                  <FileValueField
                    entry={entry}
                    value={row.value}
                    options={fileChoices}
                    index={index}
                    onChange={(value) => update(index, { value })}
                  />
                ) : (
                  <Input
                    aria-label={`${entry.label} value ${index + 1}`}
                    width={entry.inputType === 'number' ? 'num' : 'path'}
                    className="h-7 text-xs"
                    type={entry.inputType === 'number' ? 'number' : undefined}
                    placeholder={entry.placeholder}
                    list={
                      entry.list === 'status'
                        ? STORY_FLAG_LIST_ID
                        : entry.list === 'procgen'
                          ? PROCGEN_RULES_LIST_ID
                          : undefined
                    }
                    value={row.value}
                    onChange={(event) => update(index, { value: event.target.value })}
                  />
                )}
              </>
            ) : (
              <>
                <span className="text-muted-foreground">Custom component</span>
                <Input
                  aria-label={`Event component key ${index + 1}`}
                  width="id"
                  className="h-7 font-mono text-xs"
                  placeholder="key"
                  value={row.key}
                  onChange={(event) => update(index, { key: event.target.value })}
                />
                <span>=</span>
                <Input
                  aria-label={`Event component value ${index + 1}`}
                  width="path"
                  className="h-7 text-xs"
                  placeholder="value"
                  value={row.value}
                  onChange={(event) => update(index, { value: event.target.value })}
                />
              </>
            )}
          </CardShell>
        );
      })}

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-7"
        aria-expanded={pickerOpen}
        onClick={() => setPickerOpen((open) => !open)}
      >
        <Plus className="w-3 h-3 mr-1" />{pickerOpen ? 'Hide components' : 'Add component'}
      </Button>

      {pickerOpen ? (
        <div className="rounded-md border border-border bg-background p-2 shadow-sm">
          <div className="flex items-center gap-2">
            <Search className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
            <Input
              autoFocus
              aria-label="Search components"
              className="h-7 text-xs"
              placeholder="Search components…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-7 w-7 shrink-0"
              aria-label="Close component list"
              onClick={() => setPickerOpen(false)}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
          </div>
          <div className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
            {visibleEntries.length === 0 ? (
              <p className="px-1 py-2 text-xs text-muted-foreground">No matches</p>
            ) : (
              EVENT_COMPONENT_GROUPS.map((group) => {
                const entries = visibleEntries.filter((entry) => entry.group === group);
                if (!entries.length) return null;
                return (
                  <div key={group} className="space-y-1">
                    <p className="px-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                      {group}
                    </p>
                    <div
                      className="grid gap-1"
                      style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))' }}
                    >
                      {entries.map((entry) => (
                        <button
                          key={entry.key}
                          type="button"
                          className="rounded-md border border-border bg-muted/20 px-2 py-1.5 text-left text-xs transition-colors hover:bg-muted/50"
                          onClick={() => add(entry)}
                        >
                          <span className="font-medium">{entry.label}</span>
                          <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                            {entry.description}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
            <button
              type="button"
              className="w-full rounded-md border border-dashed border-border px-2 py-1.5 text-left text-xs hover:bg-muted/50"
              onClick={addCustom}
            >
              <span className="font-medium">Custom component</span>
              <span className="mt-0.5 block text-[10px] leading-snug text-muted-foreground">
                Add a component by its Flare key.
              </span>
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
