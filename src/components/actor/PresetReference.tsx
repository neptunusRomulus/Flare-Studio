import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { ExternalLink, Trash2, Unlink } from 'lucide-react';

export default function PresetReference({
  name,
  kind,
  onEditPreset,
  onMakeUnique,
  onDeletePreset,
}: {
  name: string;
  kind: 'NPC' | 'Enemy' | 'Event';
  onEditPreset?: () => void;
  onMakeUnique?: () => void;
  onDeletePreset?: () => void;
}) {
  return (
    <div className="rounded-md border border-border bg-muted/30 p-3 space-y-2">
      <Label className="text-xs text-muted-foreground font-normal">{kind === 'Event' ? 'Action preset' : `${kind} preset`}</Label>
      <Input value={name} readOnly className="h-8" aria-label={`${kind} preset name`} />
      <div className="flex flex-wrap gap-2">
        {onEditPreset && (
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onEditPreset}>
            <ExternalLink className="w-3.5 h-3.5 mr-1" /> Edit preset
          </Button>
        )}
        {onMakeUnique && (
          <Button type="button" variant="outline" size="sm" className="h-7 text-xs" onClick={onMakeUnique}>
            <Unlink className="w-3.5 h-3.5 mr-1" /> Make unique
          </Button>
        )}
        {onDeletePreset && (
          <Button type="button" variant="ghost" size="sm" className="h-7 text-xs text-destructive hover:text-destructive" onClick={onDeletePreset}>
            <Trash2 className="w-3.5 h-3.5 mr-1" /> Delete preset
          </Button>
        )}
      </div>
      <p className="text-[11px] text-muted-foreground">
        Preset edits affect every placement. Use Make unique to give this one its own copy.
      </p>
    </div>
  );
}
