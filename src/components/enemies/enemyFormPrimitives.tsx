import React from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { FieldHint } from '@/components/ui/field-hint';
import { enemyPropertyTooltips } from './enemyModel';

export const enemyInputCls = 'h-7 text-xs';
/** Orange accent for controls whose definition field the engine requires. */
export const enemyRequiredControlCls = 'border-orange-500/70 shadow-[0_0_10px_rgba(249,115,22,0.35)]';
/** Wrapper glow for grouped required controls such as the category chips. */
export const enemyRequiredAreaCls = 'rounded-md border border-orange-500/60 shadow-[0_0_14px_rgba(249,115,22,0.25)]';

export const LabelWithTooltip = ({ field, children, className, required = false }: { field: string; children: React.ReactNode; className?: string; required?: boolean }) => {
  const hint = enemyPropertyTooltips[field];
  return (
    <FieldHint hint={hint}>
      <Label className={`text-xs font-normal flex items-center gap-1 ${required ? 'text-orange-600 dark:text-orange-400 drop-shadow-[0_0_6px_rgba(249,115,22,0.55)]' : 'text-muted-foreground'} ${className || ''}`}>
        {children}
        {required ? <span className="text-orange-500 drop-shadow-[0_0_6px_rgba(249,115,22,0.9)]" aria-hidden="true">*</span> : null}
      </Label>
    </FieldHint>
  );
};

export const MoreToggle = ({ open, onToggle, children }: { open: boolean; onToggle: () => void; children: React.ReactNode }) => (
  <div className="space-y-2">
    <Button type="button" variant="ghost" className="h-auto p-0 text-[10px] text-muted-foreground underline underline-offset-2 hover:bg-transparent hover:text-muted-foreground" onClick={onToggle}>
      {open ? 'Less' : 'More'}
    </Button>
    {open ? children : null}
  </div>
);

export const EditorSection = ({ title, children }: { title: React.ReactNode; children: React.ReactNode }) => (
  <section className="space-y-2">
    <h4 className="text-sm font-semibold">{title}</h4>
    {children}
  </section>
);

export const Flag = ({ checked, onChange, label, tip }: { checked: boolean; onChange: (on: boolean) => void; label: string; tip?: string }) => (
  <FieldHint hint={tip}>
    <Label className="flex items-center gap-2 cursor-pointer font-normal">
      <Checkbox checked={checked} onCheckedChange={(value) => onChange(value === true)} className="h-3.5 w-3.5" />
      <span className="text-xs">{label}</span>
    </Label>
  </FieldHint>
);
