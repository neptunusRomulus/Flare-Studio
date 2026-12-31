import { useMemo, useState } from 'react';
import { ChevronDown, Plus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import ChoicePopover from '@/components/ui/choice-popover';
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
import { eventScriptDisplayName, type EventScriptComponent } from '@/editor/eventScripts';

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
  if (entry.list === 'script') return 'events';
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
  format,
}: {
  entry: EventComponentCatalogEntry;
  value: string;
  options: EventChoiceOption[];
  index: number;
  onChange: (_value: string) => void;
  /** Human label shown when the field is not focused; focusing exposes the stored value. */
  format?: (_value: string) => string;
}) {
  const [focused, setFocused] = useState(false);
  const shown = focused || !format ? value : value ? format(value) : '';
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <Input
        aria-label={`${entry.label} value ${index + 1}`}
        width="full"
        className="h-7 min-w-0 flex-1 text-xs"
        placeholder={entry.placeholder}
        value={shown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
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
  const scriptChoices = useMemo(
    () => [...new Set((scripts || []).map((path) => String(path).replace(/\\/g, '/')))].filter(Boolean)
      .map((path) => ({ value: path, label: eventScriptDisplayName(path) }))
      .sort((a, b) => a.label.localeCompare(b.label)),
    [scripts],
  );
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
                    format={entry.list === 'script' ? eventScriptDisplayName : undefined}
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
