import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import ChoicePopover, { type ChoiceOption } from '@/components/ui/choice-popover';
import { useProjectReferences } from '@/hooks/useProjectReferences';
import { Search } from 'lucide-react';
import { HintLabel } from '@/components/ui/field-hint';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { MoreToggle, EditorSection, enemyInputCls } from './enemyFormPrimitives';

import { SPAWN_CONDITION_KEYS, SPAWN_LEVEL_MODES, formatSpawnLevel, parseSpawnLevel, type SpawnConditionKey, type SpawnLevelMode } from '@/editor/enemySpawnConditions';
import { DEFAULT_PRIMARY_STATS } from '@/editor/statsTitles';

export { SPAWN_CONDITION_KEYS };

const FALLBACK_PRIMARY_STATS: ChoiceOption[] = DEFAULT_PRIMARY_STATS.map((stat) => ({ value: stat.id, label: stat.name || stat.id }));

type Field = { key: SpawnConditionKey; label: string; placeholder: string; tooltip: string };

const ALWAYS: Field[] = [
  { key: 'requires_status', label: 'Needs status', placeholder: 'quest_started', tooltip: 'Only appears while this status is active.' },
  { key: 'requires_not_status', label: 'Needs status off', placeholder: 'quest_done', tooltip: 'Only appears while this status is not active.' },
  { key: 'requires_level', label: 'Minimum level', placeholder: '5', tooltip: 'The hero must be at least this level.' },
  { key: 'requires_not_level', label: 'Maximum level', placeholder: '10', tooltip: 'The hero must be below this level.' },
];

const MORE: Field[] = [
  { key: 'requires_currency', label: 'Minimum currency', placeholder: '100', tooltip: 'The hero needs at least this much currency.' },
  { key: 'requires_not_currency', label: 'Maximum currency', placeholder: '500', tooltip: 'The hero must have less than this much currency.' },
  { key: 'requires_item', label: 'Needs item', placeholder: 'Item ID', tooltip: 'An item the hero must carry. Add a quantity after a comma if needed.' },
  { key: 'requires_not_item', label: 'Needs item absent', placeholder: 'Item ID', tooltip: 'An item the hero must not carry.' },
  { key: 'requires_class', label: 'Only for class', placeholder: 'warrior', tooltip: 'The class this enemy is for.' },
  { key: 'requires_not_class', label: 'Not for class', placeholder: 'mage', tooltip: 'A class this enemy is not for.' },
  { key: 'invincible_requires_status', label: 'Invincible with status', placeholder: 'boss_phase', tooltip: 'The enemy cannot be hurt while this status is active.' },
  { key: 'invincible_requires_not_status', label: 'Invincible without status', placeholder: 'shield_down', tooltip: 'The enemy cannot be hurt while this status is not active.' },
];

const STATUS_KEYS = new Set<SpawnConditionKey>(['requires_status', 'requires_not_status', 'invincible_requires_status', 'invincible_requires_not_status']);
const ITEM_KEYS = new Set<SpawnConditionKey>(['requires_item', 'requires_not_item']);
const CLASS_KEYS = new Set<SpawnConditionKey>(['requires_class', 'requires_not_class']);

function ConditionRow({ field, values, onChange, options }: { field: Field; values: Record<string, string>; onChange: (key: string, value: string) => void; options: { value: string; label: string; hint?: string }[] }) {
  return (
    <div className="space-y-1">
      <HintLabel className="text-xs text-muted-foreground font-normal" hint={field.tooltip}>{field.label}</HintLabel>
      <div className="flex items-center gap-1">
        <Input
          aria-label={field.label}
          value={values[field.key] || ''}
          onChange={(event) => onChange(field.key, event.target.value)}
          placeholder={field.placeholder}
          className={enemyInputCls}
        />
        {options.length > 0 && (
          <ChoicePopover
            options={options}
            value={values[field.key] || ''}
            searchLabel={field.label.toLowerCase()}
            align="right"
            trigger={(open, toggle) => (
              <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={`Choose ${field.label}`} aria-expanded={open} onClick={toggle}>
                <Search className="h-3.5 w-3.5" />
              </Button>
            )}
            onSelect={(value) => onChange(field.key, value)}
          />
        )}
      </div>
    </div>
  );
}

function SpawnLevelRow({ value, onChange, statOptions }: { value: string; onChange: (value: string | null) => void; statOptions: ChoiceOption[] }) {
  const { mode, amount, stat } = parseSpawnLevel(value);
  const statMode = mode === 'source_stat' || mode === 'hero_stat';
  const defaultStat = statOptions[0]?.value || 'physical';
  const changeMode = (next: string) => {
    const nextMode = next as SpawnLevelMode;
    if (nextMode === 'default') {
      onChange(null);
      return;
    }
    const nextStat = nextMode === 'source_stat' || nextMode === 'hero_stat' ? stat || defaultStat : '';
    onChange(formatSpawnLevel(nextMode, amount || '1', nextStat));
  };
  return (
    <div className="space-y-1">
      <HintLabel className="text-xs text-muted-foreground font-normal" hint="How the spawned enemy's level is chosen. Source modes use the hero's level or primary stat on maps.">Spawn level</HintLabel>
      <Select value={mode} onValueChange={changeMode}>
        <SelectTrigger aria-label="Spawn level" className="h-7 text-xs w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {SPAWN_LEVEL_MODES.map((entry) => (
            <SelectItem key={entry.value} value={entry.value}>{entry.label}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      {mode !== 'default' ? (
        <div className="flex items-center gap-1">
          <Input
            aria-label="Spawn level amount"
            className={`${enemyInputCls} w-20`}
            value={amount}
            placeholder="1"
            onChange={(event) => onChange(formatSpawnLevel(mode, event.target.value, stat))}
          />
          {statMode ? (
            <>
              <Input
                aria-label="Spawn level stat"
                className={`${enemyInputCls} min-w-0 flex-1`}
                value={stat}
                placeholder={defaultStat}
                onChange={(event) => onChange(formatSpawnLevel(mode, amount, event.target.value))}
              />
              <ChoicePopover
                options={statOptions}
                value={stat}
                searchLabel="primary stat"
                align="right"
                trigger={(open, toggle) => (
                  <Button type="button" size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label="Choose Spawn level stat" aria-expanded={open} onClick={toggle}>
                    <Search className="h-3.5 w-3.5" />
                  </Button>
                )}
                onSelect={(next) => onChange(formatSpawnLevel(mode, amount, next))}
              />
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/** Map placement conditions; these go into the map [enemy] block, not enemies/*.txt. */
export default function EnemySpawnConditionsSection({
  values,
  onChange,
  projectPath = '',
  showEnemyOnly = true,
}: {
  values: Record<string, string>;
  onChange: (key: string, value: string | null) => void;
  projectPath?: string;
  /** Hide enemy-only fields (invincibility and spawn level) for NPC placements. */
  showEnemyOnly?: boolean;
}) {
  const [more, setMore] = useState(false);
  const statuses = useProjectReferences(projectPath, 'statuses');
  const items = useProjectReferences(projectPath, 'items');
  const classes = useProjectReferences(projectPath, 'classes');
  const primaryStats = useProjectReferences(projectPath, 'primaryStats');
  const statOptions = primaryStats.length > 0 ? primaryStats : FALLBACK_PRIMARY_STATS;
  const optionsFor = (key: SpawnConditionKey) => {
    if (STATUS_KEYS.has(key)) return statuses;
    if (ITEM_KEYS.has(key)) return items;
    if (CLASS_KEYS.has(key)) return classes;
    return [];
  };
  return (
    <EditorSection title="Spawn conditions">
      <p className="text-[10px] text-muted-foreground">Only affects this placement on the map.</p>
      {ALWAYS.map((field) => <ConditionRow key={field.key} field={field} values={values} onChange={onChange} options={optionsFor(field.key)} />)}
      <MoreToggle open={more} onToggle={() => setMore((value) => !value)}>
        {MORE.filter((field) => showEnemyOnly || !field.key.startsWith('invincible_')).map((field) => <ConditionRow key={field.key} field={field} values={values} onChange={onChange} options={optionsFor(field.key)} />)}
        {showEnemyOnly && <SpawnLevelRow value={values.spawn_level || ''} onChange={(value) => onChange('spawn_level', value)} statOptions={statOptions} />}
      </MoreToggle>
    </EditorSection>
  );
}
