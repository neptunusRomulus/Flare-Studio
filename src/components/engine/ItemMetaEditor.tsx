import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { FlareColorField } from '@/components/ui/flare-color-field';
import { HintLabel } from '@/components/ui/field-hint';
import type { ChoiceOption } from '@/components/ui/choice-popover';
import { ReferenceListField } from '@/components/ui/reference-field';
import { toast } from '@/hooks/use-toast';
import { useProjectReferences } from '@/hooks/useProjectReferences';
import { engineTextFromSections, sectionsFromEngineText } from '@/adapters/flare/flareAdapter.cjs';
import { configDocumentFiles, loadConfigDocument, saveConfigDocument } from '@/editor/projectFiles';
import { useAppContext } from '@/context/AppContext';
import ItemRandomizerForm from '@/components/engine/ItemRandomizerForm';
import { useRegisterDirty } from '@/context/SaveHealthContext';
import {
  ITEM_META_FIELDS,
  ITEM_META_SECTION_LABELS,
  itemMetaSectionKey,
  metaBool,
  metaDefaultValue,
  type ItemMetaFieldDef,
} from '@/editor/itemMeta';
import { ItemMetaIconField, ItemMetaSetBonusField, ItemMetaSortOrderField } from './ItemMetaFieldControls';

const FILES = [
  { path: 'items/types.txt', label: 'Types', section: 'type' },
  { path: 'items/qualities.txt', label: 'Qualities', section: 'quality' },
  { path: 'items/sets.txt', label: 'Sets', section: 'set' },
] as const;

const RANDOM_TAB = 'items/random';
const CUSTOM_FIELD = '__custom__';

type Section = { type: string; fields: Array<{ key: string; value: string; comment?: string }> };
const EMPTY_SECTIONS: Section[] = [];

function mergeOptions(base: ChoiceOption[], extra: ChoiceOption[]): ChoiceOption[] {
  const seen = new Set(base.map((option) => option.value));
  const merged = [...base];
  for (const option of extra) {
    if (seen.has(option.value)) continue;
    seen.add(option.value);
    merged.push(option);
  }
  return merged;
}

/** Ids currently defined in the open file, so unsaved renames show up in sort-order options. */
function sectionEntryOptions(sections: Section[], kind: string): ChoiceOption[] {
  return sections
    .filter((section) => section.type.trim().toLowerCase() === kind)
    .flatMap((section) => {
      const id = section.fields.find((field) => field.key === 'id')?.value.trim();
      if (!id) return [];
      const name = section.fields.find((field) => field.key === 'name')?.value.trim();
      return [{ value: id, label: name || id, hint: name ? id : undefined }];
    });
}

function AddMetaField({
  options,
  onAdd,
}: {
  options: Array<{ value: string; label: string }>;
  onAdd: (value: string) => void;
}) {
  const [nonce, setNonce] = useState(0);
  return (
    <Select
      key={nonce}
      value=""
      onValueChange={(value) => {
        if (!value) return;
        onAdd(value === CUSTOM_FIELD ? '' : value);
        setNonce((current) => current + 1);
      }}
    >
      <SelectTrigger aria-label="Add field" className="h-7 w-44 text-xs text-muted-foreground">
        <span className="flex min-w-0 items-center gap-1">
          <Plus className="h-3 w-3 shrink-0" />
          <SelectValue placeholder="Add field" />
        </span>
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem key={option.value} value={option.value} className="text-xs">
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export default function ItemMetaEditor({ initialFile }: { initialFile?: string }) {
  const ctx = useAppContext();
  const projectPath = typeof ctx.currentProjectPath === 'string' ? ctx.currentProjectPath : null;
  const [active, setActive] = useState(initialFile || FILES[0].path);
  const [docs, setDocs] = useState<Record<string, Section[]>>({});
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const skipDiskLoadRef = useRef(false);

  const itemTypes = useProjectReferences(projectPath, 'itemTypes');
  const itemQualities = useProjectReferences(projectPath, 'itemQualities');
  const itemRefs = useProjectReferences(projectPath, 'items');
  const stats = useProjectReferences(projectPath, 'stats');
  const primaryStats = useProjectReferences(projectPath, 'primaryStats');
  const damageTypes = useProjectReferences(projectPath, 'damageTypes');
  const powers = useProjectReferences(projectPath, 'powers');

  const applyItemMetaDrafts = (incoming: Array<{ path: string; content: string }>) => {
    skipDiskLoadRef.current = true;
    const nextDocs: Record<string, Section[]> = {};
    const nextDirty: Record<string, boolean> = {};
    for (const file of incoming) {
      const rel = file.path.replace(/\\/g, '/');
      if (!FILES.some((entry) => entry.path === rel)) continue;
      nextDocs[rel] = (sectionsFromEngineText(file.content || '') || []) as Section[];
      nextDirty[rel] = true;
    }
    if (!Object.keys(nextDocs).length) return;
    setDocs((prev) => ({ ...prev, ...nextDocs }));
    setDirty((prev) => ({ ...prev, ...nextDirty }));
  };

  useEffect(() => {
    if (initialFile) setActive(initialFile);
  }, [initialFile]);

  useEffect(() => {
    if (!projectPath) return;
    let cancelled = false;
    void (async () => {
      const next: Record<string, Section[]> = {};
      for (const file of FILES) {
        const text = await loadConfigDocument(projectPath, file.path);
        next[file.path] = (sectionsFromEngineText(text || '') || []) as Section[];
      }
      if (!cancelled && !skipDiskLoadRef.current) { setDocs(next); setDirty({}); }
    })();
    return () => { cancelled = true; };
  }, [projectPath]);

  const isRandom = active === RANDOM_TAB || active.replace(/\\/g, '/').startsWith('items/random/');
  const sections = docs[active] ?? EMPTY_SECTIONS;
  const meta = FILES.find((f) => f.path === active) || FILES[0];

  const sortOptions = useMemo(() => {
    if (meta.section === 'quality') {
      return mergeOptions(sectionEntryOptions(sections, 'quality'), itemQualities);
    }
    if (meta.section === 'set') {
      return mergeOptions(sectionEntryOptions(sections, 'set'), itemRefs);
    }
    return mergeOptions(sectionEntryOptions(sections, 'type'), itemTypes);
  }, [meta.section, sections, itemTypes, itemQualities, itemRefs]);

  /** Set bonuses accept hero stats, primary stats, damage-type stats and the special speed keys. */
  const bonusStatOptions = useMemo<ChoiceOption[]>(() => {
    const merged: ChoiceOption[] = [];
    const seen = new Set<string>();
    const add = (option: ChoiceOption) => {
      if (seen.has(option.value)) return;
      seen.add(option.value);
      merged.push(option);
    };
    stats.forEach(add);
    primaryStats.forEach(add);
    for (const type of damageTypes) {
      const name = type.label || type.value;
      add({ value: `${type.value}_min`, label: `${name} damage min`, hint: 'damage type' });
      add({ value: `${type.value}_max`, label: `${name} damage max`, hint: 'damage type' });
      add({ value: `${type.value}_resist`, label: `${name} resist`, hint: 'damage type' });
    }
    add({ value: 'speed', label: 'Speed', hint: 'bonus' });
    add({ value: 'attack_speed', label: 'Attack speed', hint: 'bonus' });
    return merged.sort((a, b) => a.label.localeCompare(b.label));
  }, [stats, primaryStats, damageTypes]);

  const remember = (path: string, nextSections: Section[]) => {
    setDocs((prev) => ({ ...prev, [path]: nextSections }));
    setDirty((prev) => ({ ...prev, [path]: true }));
  };

  const save = async () => {
    if (!projectPath) return;
    const text = engineTextFromSections(docs[active] || []);
    const saved = await saveConfigDocument(projectPath, active, text);
    if (saved) {
      setDirty((prev) => ({ ...prev, [active]: false }));
      toast({ title: 'Saved', description: meta.label });
    } else {
      toast({ title: 'Save failed', description: meta.label, variant: 'destructive' });
    }
  };

  const itemMetaDirty = Object.values(dirty).some(Boolean);
  const saveAllItemMeta = async () => {
    if (!projectPath) return;
    for (const [path, isDirty] of Object.entries(dirty)) {
      if (!isDirty) continue;
      const text = engineTextFromSections(docs[path] || []);
      const saved = await saveConfigDocument(projectPath, path, text);
      if (saved) setDirty((prev) => ({ ...prev, [path]: false }));
    }
  };
  const draftFiles = useMemo(() => Object.entries(dirty)
    .filter(([, isDirty]) => isDirty)
    .flatMap(([path]) => configDocumentFiles(path, engineTextFromSections(docs[path] || []))), [dirty, docs]);
  useRegisterDirty('item-meta', itemMetaDirty, saveAllItemMeta, draftFiles, applyItemMetaDrafts);

  const updateField = (si: number, fi: number, key: 'key' | 'value', value: string) => {
    const next = sections.map((sec, i) => i !== si ? sec : { ...sec, fields: sec.fields.map((f, j) => (j === fi ? { ...f, [key]: value } : f)) });
    remember(active, next);
  };

  const removeField = (si: number, fi: number) => {
    const next = sections.map((sec, i) => i !== si ? sec : { ...sec, fields: sec.fields.filter((_, j) => j !== fi) });
    remember(active, next);
  };

  /** Add before trailing blank/comment lines so the file's section formatting stays intact. */
  const addField = (si: number, key: string, value: string) => {
    const next = sections.map((sec, i) => {
      if (i !== si) return sec;
      let lastKey = -1;
      for (let j = sec.fields.length - 1; j >= 0; j -= 1) {
        if (sec.fields[j].key) { lastKey = j; break; }
      }
      const insertAt = lastKey >= 0 ? lastKey + 1 : sec.fields.length;
      return { ...sec, fields: [...sec.fields.slice(0, insertAt), { key, value }, ...sec.fields.slice(insertAt)] };
    });
    remember(active, next);
  };

  const addSection = (type: string) => {
    const entry = {
      type,
      fields: [{ key: 'id', value: '' }, { key: 'name', value: '' }, { key: '', value: '', comment: '' }],
    };
    const settingsIndex = sections.findIndex((section) => section.type.trim().toLowerCase() === 'settings');
    const insertAt = settingsIndex >= 0 ? settingsIndex : sections.length;
    remember(active, [...sections.slice(0, insertAt), entry, ...sections.slice(insertAt)]);
  };

  const renderMetaControl = (def: ItemMetaFieldDef, field: Section['fields'][number], si: number, fi: number) => {
    const setValue = (value: string) => updateField(si, fi, 'value', value);
    switch (def.kind) {
      case 'id':
        return (
          <Input
            className="h-8 max-w-xs font-mono text-xs"
            value={field.value}
            onChange={(event) => setValue(event.target.value)}
            aria-label={def.label}
          />
        );
      case 'text':
        return (
          <Input
            className="h-8 max-w-sm text-xs"
            value={field.value}
            onChange={(event) => setValue(event.target.value)}
            aria-label={def.label}
          />
        );
      case 'number':
        return (
          <Input
            type="number"
            inputMode="numeric"
            width="num"
            className="h-8 text-xs"
            value={field.value}
            onChange={(event) => setValue(event.target.value)}
            aria-label={def.label}
          />
        );
      case 'bool':
        return (
          <Switch
            checked={metaBool(field.value)}
            onCheckedChange={(checked) => setValue(checked ? 'true' : 'false')}
            aria-label={def.label}
          />
        );
      case 'color':
        return <FlareColorField aria-label={def.label} value={field.value} onChange={setValue} />;
      case 'icon':
        return <ItemMetaIconField value={field.value} onChange={setValue} label={def.label} />;
      case 'items':
        return (
          <ReferenceListField
            value={field.value}
            onChange={setValue}
            options={itemRefs}
            searchLabel="items"
            placeholder="Add item"
            ariaLabel={def.label}
          />
        );
      case 'setBonus':
        return (
          <ItemMetaSetBonusField
            value={field.value}
            onChange={setValue}
            targetOptions={bonusStatOptions}
            targetLabel="Bonus stat"
            targetPlaceholder="Choose a stat"
            searchLabel="stats"
          />
        );
      case 'powerBonus':
        return (
          <ItemMetaSetBonusField
            value={field.value}
            onChange={setValue}
            targetOptions={powers}
            targetLabel="Bonus skill"
            targetPlaceholder="Choose a skill"
            searchLabel="skills"
          />
        );
      case 'sortOrder':
        return (
          <ItemMetaSortOrderField
            value={field.value}
            onChange={setValue}
            options={sortOptions}
            searchLabel={meta.section === 'quality' ? 'qualities' : 'types'}
            ariaLabel={def.label}
          />
        );
      default:
        return null;
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center gap-1 px-3 py-2 border-b border-border">
        {FILES.map((file) => (
          <Button key={file.path} type="button" variant="outline" size="sm" aria-pressed={active === file.path} onClick={() => setActive(file.path)}
            className={`h-7 px-2 rounded border text-xs ${active === file.path ? 'bg-orange-600 text-white border-orange-600' : 'border-border text-muted-foreground'}`}>
            {file.label}{dirty[file.path] ? ' ●' : ''}
          </Button>
        ))}
        <Button type="button" variant="outline" size="sm" aria-pressed={isRandom} onClick={() => setActive(RANDOM_TAB)}
          className={`h-7 px-2 rounded border text-xs ${isRandom ? 'bg-orange-600 text-white border-orange-600' : 'border-border text-muted-foreground'}`}>
          Random
        </Button>
        <div className="flex-1" />
        {isRandom ? null : <Button size="sm" className="h-7 text-xs" onClick={() => void save()} disabled={!dirty[active]}>Save</Button>}
      </div>
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {isRandom ? (
          <ItemRandomizerForm projectPath={projectPath} />
        ) : (
        <>
        {sections.map((section, si) => {
          const kind = itemMetaSectionKey(section.type);
          const present = new Set(section.fields.map((field) => field.key).filter(Boolean));
          const addOptions = section.type.trim()
            ? [
                ...(kind
                  ? Object.values(ITEM_META_FIELDS[kind])
                      .filter((def) => def.repeatable || !present.has(def.key))
                      .map((def) => ({ value: def.key, label: def.label }))
                  : []),
                { value: CUSTOM_FIELD, label: 'Custom field' },
              ]
            : [];
          let lastKey: string | null = null;
          return (
            <div
              key={si}
              className={section.type.trim() ? 'space-y-1.5 rounded-md border border-border/60 p-2' : 'space-y-1'}
            >
              {section.type ? (
                <div className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {kind ? ITEM_META_SECTION_LABELS[kind] : section.type}
                </div>
              ) : null}
              {section.fields.map((field, fi) => {
                if (!field.key) {
                  if (!field.comment) return null;
                  return (
                    <p key={fi} className="text-[11px] italic text-muted-foreground">{field.comment}</p>
                  );
                }
                const def = kind ? ITEM_META_FIELDS[kind][field.key] : undefined;
                const showLabel = !def?.repeatable || lastKey !== field.key;
                lastKey = field.key;
                if (!def) {
                  return (
                    <div key={fi} className="flex min-w-0 items-center gap-1">
                      <Input
                        width="short"
                        className="h-8 font-mono text-xs"
                        value={field.key}
                        onChange={(event) => updateField(si, fi, 'key', event.target.value)}
                        aria-label="Field name"
                      />
                      <Input
                        width="full"
                        className="h-8 min-w-0 text-xs"
                        value={field.value}
                        onChange={(event) => updateField(si, fi, 'value', event.target.value)}
                        aria-label="Field value"
                      />
                      <Button type="button" variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label="Remove field" onClick={() => removeField(si, fi)}>
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  );
                }
                return (
                  <div key={fi} className="flex min-w-0 items-start gap-2">
                    <div className="w-32 shrink-0 pt-1.5">
                      {showLabel ? (
                        <HintLabel className="text-xs font-normal text-muted-foreground" hint={def.hint}>{def.label}</HintLabel>
                      ) : null}
                    </div>
                    <div className="min-w-0 flex-1">{renderMetaControl(def, field, si, fi)}</div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      aria-label={`Remove ${def.label}`}
                      onClick={() => removeField(si, fi)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
              {addOptions.length ? (
                <AddMetaField
                  options={addOptions}
                  onAdd={(key) => addField(si, key, key ? metaDefaultValue(key) : '')}
                />
              ) : null}
            </div>
          );
        })}
        <Button type="button" variant="ghost" size="sm" className="h-7 text-xs" onClick={() => addSection(meta.section)}>
          <Plus className="w-3 h-3 mr-1" />{meta.label.slice(0, -1)}
        </Button>
        </>
        )}
      </div>
    </div>
  );
}
