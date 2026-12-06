import { ArrowUp, ArrowUpRight, ArrowRight, ArrowDownRight, ArrowDown, ArrowDownLeft, ArrowLeft, ArrowUpLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { HintLabel } from '@/components/ui/field-hint';
import { directionNumber } from '@/editor/directions';

// Flare's direction ids: SW=0, W=1, NW=2, N=3, NE=4, E=5, SE=6, S=7.
const DIRECTIONS = [
  { value: 2, label: 'NW', icon: ArrowUpLeft },
  { value: 3, label: 'N', icon: ArrowUp },
  { value: 4, label: 'NE', icon: ArrowUpRight },
  { value: 1, label: 'W', icon: ArrowLeft },
  { value: 'center', label: '', icon: null },
  { value: 5, label: 'E', icon: ArrowRight },
  { value: 0, label: 'SW', icon: ArrowDownLeft },
  { value: 7, label: 'S', icon: ArrowDown },
  { value: 6, label: 'SE', icon: ArrowDownRight },
] as const;

export default function DirectionPicker({
  value,
  onChange,
  hint = 'The facing direction when this actor appears on the map.',
}: {
  value: string;
  onChange: (value: string | null) => void;
  hint?: string;
}) {
  const selected = directionNumber(value);
  return (
    <div>
      <div className="flex items-center gap-1 mb-1">
        <HintLabel className="text-xs text-muted-foreground font-normal" hint={hint}>Direction</HintLabel>
      </div>
      <div className="grid grid-cols-3 gap-1 w-[fit-content]">
        {DIRECTIONS.map((dir) => {
          if (dir.value === 'center') {
            return (
              <div key="center" className="flex items-center justify-center w-9 h-9">
                <div className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
              </div>
            );
          }
          const Icon = dir.icon!;
          const isSelected = selected === dir.value;
          return (
            <Button
              key={dir.value}
              type="button"
              variant="outline"
              aria-label={dir.label}
              aria-pressed={isSelected}
              onClick={() => onChange(isSelected ? null : String(dir.value))}
              className={`flex flex-col items-center justify-center w-9 h-9 gap-0.5 rounded text-[9px] font-medium transition-colors p-0 ${
                isSelected
                  ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/50'
                  : 'bg-muted/50 text-muted-foreground border border-transparent hover:bg-muted'
              }`}
              title={dir.label}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{dir.label}</span>
            </Button>
          );
        })}
      </div>
    </div>
  );
}
