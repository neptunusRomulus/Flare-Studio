import React from 'react';
import Tooltip from '@/components/ui/tooltip';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { ArrowUp, ArrowUpRight, ArrowRight, ArrowDownRight, ArrowDown, ArrowDownLeft, ArrowLeft, ArrowUpLeft } from 'lucide-react';
import { HintIcon } from '@/components/ui/field-hint';
import { directionNumber } from '@/editor/directions';

type DirectionFieldProps = {
  value: string;
  onChange: (value: string | null) => void;
  label?: string;
  tooltip?: string;
};

// Flare's direction ids: SW=0, W=1, NW=2, N=3, NE=4, E=5, SE=6, S=7.
const directions = [
  { value: 2, label: 'NW', facing: 'Facing northwest', icon: ArrowUpLeft },
  { value: 3, label: 'N', facing: 'Facing north', icon: ArrowUp },
  { value: 4, label: 'NE', facing: 'Facing northeast', icon: ArrowUpRight },
  { value: 1, label: 'W', facing: 'Facing west', icon: ArrowLeft },
  { value: 'center', label: '', facing: '', icon: null },
  { value: 5, label: 'E', facing: 'Facing east', icon: ArrowRight },
  { value: 0, label: 'SW', facing: 'Facing southwest', icon: ArrowDownLeft },
  { value: 7, label: 'S', facing: 'Facing south', icon: ArrowDown },
  { value: 6, label: 'SE', facing: 'Facing southeast', icon: ArrowDownRight },
] as const;

const DirectionField = ({
  value,
  onChange,
  label = 'Direction',
  tooltip,
}: DirectionFieldProps) => {
  const selected = directionNumber(value);
  return (
    <div>
      {(label || tooltip) && (
        <div className="flex items-center gap-1 mb-1">
          {label ? <Label className="text-xs text-muted-foreground font-normal">{label}</Label> : null}
          {tooltip && (
            <HintIcon hint={tooltip} className="w-3 h-3 text-muted-foreground" />
          )}
        </div>
      )}
      <div className="grid grid-cols-3 gap-1 w-[fit-content]">
        {directions.map((dir) => {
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
            <Tooltip key={dir.value} content={dir.facing}>
              <Button
                type="button"
                variant="ghost"
                onClick={() => onChange(isSelected ? null : String(dir.value))}
                aria-label={dir.facing}
                aria-pressed={isSelected}
                className={`flex flex-col items-center justify-center w-9 h-9 p-0 gap-0.5 rounded text-[9px] font-medium ${
                  isSelected
                    ? 'bg-orange-500/20 text-orange-600 dark:text-orange-400 border border-orange-500/50'
                    : 'bg-muted/50 text-muted-foreground border border-transparent hover:bg-muted'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{dir.label}</span>
              </Button>
            </Tooltip>
          );
        })}
      </div>
    </div>
  );
};

export default DirectionField;
