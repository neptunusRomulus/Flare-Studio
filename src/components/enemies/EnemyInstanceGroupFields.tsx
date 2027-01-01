import { Input } from '@/components/ui/input';
import { OptionalRangeField } from '@/components/ui/structured-inputs';
import { HintLabel } from '@/components/ui/field-hint';
import { clampEnemyChance, formatEnemyIntRange } from '@/editor/enemyGroup';

type EnemyInstanceGroupFieldsProps = {
  values: Record<string, string>;
  fallbackLevel?: string;
  fallbackNumber?: string;
  presetCategory?: string;
  onChange: (key: string, value: string | null) => void;
};

/**
 * Map-only enemy group fields. The shared enemy preset keeps its base values;
 * everything here overrides one placement.
 */
export default function EnemyInstanceGroupFields({
  values,
  fallbackLevel = '',
  fallbackNumber = '',
  presetCategory = '',
  onChange,
}: EnemyInstanceGroupFieldsProps) {
  const level = values.map_level || values.level || fallbackLevel;
  const number = values.number || fallbackNumber;
  const chance = values.chance ?? '';
  const category = values.category ?? '';

  const normalizeRange = (key: string, value: string) => {
    const canonical = formatEnemyIntRange(value);
    if (canonical && canonical !== value) onChange(key, canonical);
  };

  return (
    <div className="grid grid-cols-2 gap-3">
      <div>
        <HintLabel
          className="text-xs text-muted-foreground font-normal"
          hint="Level of this enemy placement. Use one value or a min,max range. The preset level is used when empty."
        >
          Level
        </HintLabel>
        <OptionalRangeField
          ariaLabel="Enemy instance level"
          className="mt-1"
          value={level}
          firstLabel="Level"
          secondLabel="Max"
          onChange={(value) => onChange('map_level', value || null)}
        />
      </div>
      <div>
        <HintLabel
          className="text-xs text-muted-foreground font-normal"
          hint="How many enemies spawn here. Use one value or a min,max range."
        >
          Group Size
        </HintLabel>
        <OptionalRangeField
          ariaLabel="Enemy instance group size"
          className="mt-1"
          value={number}
          firstLabel="Count"
          secondLabel="Max"
          onChange={(value) => onChange('number', value || null)}
        />
      </div>
      <div>
        <HintLabel
          className="text-xs text-muted-foreground font-normal"
          hint="Chance this group spawns, from 0 to 100."
        >
          Spawn Chance
        </HintLabel>
        <Input
          aria-label="Enemy instance spawn chance"
          className="h-8 mt-1"
          type="number"
          min={0}
          max={100}
          step="any"
          value={chance}
          placeholder="100"
          onChange={(e) => onChange('chance', e.target.value || null)}
          onBlur={(e) => {
            const clamped = clampEnemyChance(e.target.value);
            if (clamped !== e.target.value) onChange('chance', clamped || null);
          }}
        />
      </div>
      <div>
        <HintLabel
          className="text-xs text-muted-foreground font-normal"
          hint="Group category override. Empty uses the preset's category."
        >
          Category
        </HintLabel>
        <Input
          aria-label="Enemy instance category"
          className="h-8 mt-1"
          value={category}
          placeholder={presetCategory || 'Preset category'}
          onChange={(e) => onChange('category', e.target.value || null)}
        />
      </div>
    </div>
  );
}
