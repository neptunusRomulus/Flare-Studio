import React from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { ChevronRight, Copy, Map as MapIcon, Pencil, Trash2 } from 'lucide-react';
import type { MapObject } from '@/types';

type Props = {
  open: boolean;
  x: number;
  y: number;
  object: MapObject | null;
  maps: string[];
  currentMapName: string;
  onClose: () => void;
  onEdit: (objectId: number) => void;
  onCloneHere: (objectId: number) => void;
  onCloneToMap: (objectId: number, mapFile: string) => void;
  onDelete: (objectId: number) => void;
};

const ITEM = 'relative flex w-full cursor-default select-none items-center gap-1.5 rounded-sm px-2 py-1 h-6 text-xs outline-none hover:bg-accent hover:text-accent-foreground';

const label = (file: string) => file.replace(/\.(json|txt)$/i, '');

export default function MapInstanceContextMenu({
  open,
  x,
  y,
  object,
  maps,
  currentMapName,
  onClose,
  onEdit,
  onCloneHere,
  onCloneToMap,
  onDelete,
}: Props) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [mapsOpen, setMapsOpen] = React.useState(false);
  const [placement, setPlacement] = React.useState({ left: x, top: y, flip: false });

  React.useEffect(() => {
    if (!open) return;
    const maxLeft = Math.max(8, window.innerWidth - 240);
    setPlacement({ left: Math.min(x, maxLeft), top: Math.min(y, window.innerHeight - 230), flip: x > window.innerWidth - 460 });
    setMapsOpen(false);
  }, [open, x, y]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // Attach after the opening left-click finishes bubbling; otherwise the same
    // mousedown is seen as an outside click and closes the menu immediately.
    const timer = window.setTimeout(() => window.addEventListener('mousedown', onDown), 0);
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open || !object) return null;

  const kind = object.type === 'npc' ? 'NPC' : object.type === 'enemy' ? 'Enemy' : 'Event';
  const targets = Array.from(new Set(maps.map(label))).filter((name) => name.toLowerCase() !== currentMapName.toLowerCase());
  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  return createPortal(
    <div
      ref={ref}
      className="fixed z-[70] min-w-[190px] rounded-md border bg-popover p-0.5 text-popover-foreground shadow-md"
      style={{ left: placement.left, top: placement.top }}
      role="menu"
      aria-label={`${kind} instance menu`}
    >
      <div className="px-2 py-1 text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
        {kind} instance
      </div>
      <Button type="button" variant="ghost" className={`h-auto justify-start rounded-none ${ITEM}`} role="menuitem" onClick={() => run(() => onEdit(object.id))}>
        <Pencil className="w-3 h-3" /> Edit instance
      </Button>
      <Button type="button" variant="ghost" className={`h-auto justify-start rounded-none ${ITEM}`} role="menuitem" onClick={() => run(() => onCloneHere(object.id))}>
        <Copy className="w-3 h-3" /> Clone on this map
      </Button>
      <div
        className="relative"
        onMouseEnter={() => setMapsOpen(true)}
        onMouseLeave={() => setMapsOpen(false)}
      >
        <Button
          type="button"
          variant="ghost"
          className={`h-auto justify-start rounded-none ${ITEM}`}
          role="menuitem"
          aria-haspopup="menu"
          aria-expanded={mapsOpen}
          onClick={() => setMapsOpen((v) => !v)}
        >
          <MapIcon className="w-3 h-3" /> Clone to
          <ChevronRight className="ml-auto w-3 h-3" />
        </Button>
        {mapsOpen ? (
          <div
            className={`absolute top-0 z-[71] max-h-64 w-48 overflow-y-auto rounded-md border bg-popover p-0.5 shadow-md ${
              placement.flip ? 'right-full mr-0.5' : 'left-full ml-0.5'
            }`}
            role="menu"
            aria-label="Clone to map"
          >
            {targets.length === 0 ? (
              <div className="px-2 py-1.5 text-xs text-muted-foreground">No other maps</div>
            ) : (
              targets.map((name) => {
                const file = maps.find((entry) => label(entry).toLowerCase() === name.toLowerCase());
                if (!file) return null;
                return (
                  <Button
                    key={file}
                    type="button"
                    variant="ghost"
                    className={`h-auto justify-start rounded-none ${ITEM}`}
                    role="menuitem"
                    onClick={() => run(() => onCloneToMap(object.id, file))}
                  >
                    {name}
                  </Button>
                );
              })
            )}
          </div>
        ) : null}
      </div>
      <div className="my-0.5 h-px bg-border" />
      <Button
        type="button"
        variant="ghost"
        className={`h-auto justify-start rounded-none text-destructive focus:text-destructive ${ITEM}`}
        role="menuitem"
        onClick={() => run(() => onDelete(object.id))}
      >
        <Trash2 className="w-3 h-3" /> Remove placement
      </Button>
    </div>,
    document.body,
  );
}
