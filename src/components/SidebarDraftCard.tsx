import React, { useEffect, useRef } from 'react';
import { AlertTriangle, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export type DraftHeadsUp = { message: string; confirmLabel?: string };

type SidebarDraftCardProps = {
  icon: React.ReactNode;
  value: string;
  onValueChange: (value: string) => void;
  placeholder: string;
  inputAriaLabel: string;
  cancelAriaLabel: string;
  createAriaLabel: string;
  busy?: boolean;
  headsUp?: DraftHeadsUp | null;
  onCancel: () => void;
  onCreate: () => void;
  onDismissHeadsUp: () => void;
  onConfirmHeadsUp?: () => void;
};

/**
 * Inline name-first creation row shared by NPCs, enemies and events.
 * Enter confirms, Escape cancels; warnings stay inside the card.
 */
const SidebarDraftCard = ({
  icon,
  value,
  onValueChange,
  placeholder,
  inputAriaLabel,
  cancelAriaLabel,
  createAriaLabel,
  busy = false,
  headsUp = null,
  onCancel,
  onCreate,
  onDismissHeadsUp,
  onConfirmHeadsUp,
}: SidebarDraftCardProps) => {
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  return (
    <div className="rounded-md border border-dashed border-orange-500/60 bg-background px-2 py-2 space-y-2">
      <div className="flex items-center gap-2">
        <div className="shrink-0 w-10 h-10 rounded border border-dashed border-muted-foreground/40 bg-muted/50 flex items-center justify-center">
          {icon}
        </div>
        <Input
          ref={inputRef}
          className="h-7 text-sm flex-1 min-w-0"
          value={value}
          placeholder={placeholder}
          aria-label={inputAriaLabel}
          disabled={busy}
          onChange={(event) => onValueChange(event.target.value)}
          onKeyDown={(event) => {
            event.stopPropagation();
            if (event.key === 'Enter') {
              event.preventDefault();
              onCreate();
            }
            if (event.key === 'Escape') {
              event.preventDefault();
              onCancel();
            }
          }}
        />
        <div className="flex items-center gap-0.5 shrink-0">
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label={cancelAriaLabel}
            disabled={busy}
            onClick={onCancel}
          >
            <X className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7"
            aria-label={createAriaLabel}
            disabled={busy}
            onClick={onCreate}
          >
            <Check className="w-4 h-4 text-green-600 dark:text-green-400" />
          </Button>
        </div>
      </div>
      {headsUp && (
        <div className="rounded-md border border-amber-500/50 bg-muted/30 shadow-sm text-xs p-2 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 text-amber-500 mt-0.5 shrink-0" />
          <div className="flex-1 min-w-0 text-left">
            <div className="text-[13px] font-semibold text-foreground">Heads up</div>
            <div className="mt-0.5 text-[11px] text-muted-foreground leading-snug">{headsUp.message}</div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7"
              aria-label="Dismiss"
              onClick={onDismissHeadsUp}
            >
              <X className="w-3.5 h-3.5" />
            </Button>
            {headsUp.confirmLabel && onConfirmHeadsUp && (
              <Button
                variant="ghost"
                size="icon"
                className="h-7 w-7"
                aria-label={headsUp.confirmLabel}
                onClick={onConfirmHeadsUp}
              >
                <Check className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default SidebarDraftCard;
