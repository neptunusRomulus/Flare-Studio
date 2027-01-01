import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, ImagePlus, Search, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import Tooltip from '@/components/ui/tooltip';
import { usePowerIconAtlas, type IconLibraryEntry } from '@/context/PowerIconAtlasContext';

const PAGE_SIZE = 64;

export default function IconLibraryDialog({
  open,
  onOpenChange,
  onSelect,
  title = 'Icon Library',
  selectedIndex,
  zIndex,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect?: (index: number, entry: IconLibraryEntry) => void;
  title?: string;
  selectedIndex?: number | null;
  zIndex?: number;
}) {
  const { libraryEntries, previewIcon, importLibraryIcons, iconSize } = usePowerIconAtlas();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState(false);
  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return libraryEntries;
    return libraryEntries.filter((entry) => {
      return (
        String(entry.index).includes(needle) ||
        entry.name.toLowerCase().includes(needle) ||
        entry.source.toLowerCase().includes(needle)
      );
    });
  }, [libraryEntries, query]);
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visible = filtered.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setPage(0);
    }
  }, [open]);

  useEffect(() => {
    if (page !== safePage) setPage(safePage);
  }, [page, safePage]);

  const onImport = async () => {
    setBusy(true);
    try {
      const imported = await importLibraryIcons();
      if (imported.length > 0) {
        const last = imported[imported.length - 1];
        const nextFiltered = libraryEntries.concat(imported);
        const index = nextFiltered.findIndex((entry) => entry.index === last.index);
        if (index >= 0) setPage(Math.floor(index / PAGE_SIZE));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange} zIndex={zIndex}>
      <DialogContent className="max-w-3xl p-5 flex flex-col max-h-[82vh] gap-3">
        <DialogHeader className="flex-row items-start justify-between gap-3 space-y-0">
          <div className="space-y-1">
            <DialogTitle className="text-base">{title}</DialogTitle>
            <DialogDescription className="text-xs">
              Pick an icon from the project and required mods, or import PNGs. Imports are packed into paged atlases under images/icons/studio on save.
            </DialogDescription>
          </div>
          <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" onClick={() => onOpenChange(false)} aria-label="Close icon library">
            <X className="h-4 w-4" />
          </Button>
        </DialogHeader>
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(event) => { setQuery(event.target.value); setPage(0); }}
              placeholder="Search by name or icon ID"
              className="h-8 pl-7 text-xs"
              aria-label="Search icons"
            />
          </div>
          <Tooltip content={`Import PNG files. Studio scales them to ${iconSize}×${iconSize} and packs them into project-owned icon pages on save.`}>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-xs shrink-0"
              disabled={busy}
              onClick={() => void onImport()}
            >
              <ImagePlus className="mr-1 h-3.5 w-3.5" />{busy ? 'Importing…' : 'Import PNGs'}
            </Button>
          </Tooltip>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto rounded-md border border-border p-2">
          {visible.length === 0 ? (
            <p className="py-10 text-center text-xs text-muted-foreground">
              {query.trim() ? 'No icons match that search.' : 'No icons found. Import a PNG to start the project icon library.'}
            </p>
          ) : (
            <div className="grid grid-cols-8 gap-1.5">
              {visible.map((entry) => {
                const preview = previewIcon(entry.index);
                const selected = selectedIndex === entry.index;
                return (
                  <button
                    key={`${entry.index}-${entry.name}`}
                    type="button"
                    onClick={() => {
                      onSelect?.(entry.index, entry);
                      onOpenChange(false);
                    }}
                    title={`${entry.name} · ID ${entry.index}${entry.pending ? ' · pending' : ''}`}
                    aria-label={`${entry.name}, icon ID ${entry.index}`}
                    aria-pressed={selected}
                    className={`flex min-w-0 flex-col items-center gap-1 rounded-md border p-1.5 text-center transition-colors hover:bg-accent ${selected ? 'border-primary bg-primary/10' : 'border-transparent'}`}
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-sm border border-border bg-background">
                      {preview ? (
                        <img src={preview} alt="" className="h-10 w-10 object-contain" style={{ imageRendering: 'pixelated' }} />
                      ) : (
                        <span className="text-[10px] text-muted-foreground">No image</span>
                      )}
                    </span>
                    <span className="w-full truncate text-[10px] leading-tight">{entry.name}</span>
                    <span className="text-[9px] text-muted-foreground">#{entry.index}{entry.pending ? ' · new' : ''}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>{filtered.length} icon{filtered.length === 1 ? '' : 's'}</span>
          <div className="flex items-center gap-1">
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={safePage === 0} onClick={() => setPage((value) => Math.max(0, value - 1))} aria-label="Previous icon page">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span>Page {safePage + 1} / {pageCount}</span>
            <Button type="button" variant="ghost" size="icon" className="h-7 w-7" disabled={safePage >= pageCount - 1} onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} aria-label="Next icon page">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
