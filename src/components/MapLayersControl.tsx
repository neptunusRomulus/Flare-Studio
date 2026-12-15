import React, { useCallback, useMemo, useState } from 'react';
import { Check, ChevronDown, ChevronUp, Eye, EyeOff, Pencil, Plus, Trash2, X } from 'lucide-react';
import { InlineConfirm } from '@/components/ui/inline-confirm';
import type { TileLayer } from '@/types';
import { isEditorOnlyLayerType } from '@/adapters/flare/flareAdapter.cjs';
import { CORE_TILE_LAYER_LABELS, isCoreTileLayerType } from '@/editor/layerTypes';

type Props = {
  layers: TileLayer[];
  activeLayerId: number | null;
  onSelectLayer?: (id: number) => void;
  onAddLayer?: (type: string) => boolean | void;
  onDeleteLayer?: (id: number) => boolean | void;
  onRenameLayer?: (id: number, newType: string) => boolean | void;
  onMoveLayer?: (id: number, direction: -1 | 1) => boolean | void;
  onToggleVisibility?: (id: number) => void;
};

const CORE_LABELS: Record<string, string> = CORE_TILE_LAYER_LABELS;

const isCoreLayerType = isCoreTileLayerType;

const rowButton = 'flex h-6 w-6 items-center justify-center rounded text-muted-foreground hover:bg-accent hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent';

const MapLayersControl: React.FC<Props> = ({
  layers,
  activeLayerId,
  onSelectLayer,
  onAddLayer,
  onDeleteLayer,
  onRenameLayer,
  onMoveLayer,
  onToggleVisibility,
}) => {
  const [newType, setNewType] = useState('');
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null);

  const tileLayers = useMemo(
    () => layers.filter((layer) => layer && layer.type && !isEditorOnlyLayerType(layer.type)),
    [layers],
  );

  const submitAdd = useCallback(() => {
    const type = newType.trim();
    if (!type) return;
    const result = onAddLayer?.(type);
    if (result !== false) setNewType('');
  }, [newType, onAddLayer]);

  const submitRename = useCallback(() => {
    if (editingId == null) return;
    const next = editDraft.trim();
    if (!next) return;
    const result = onRenameLayer?.(editingId, next);
    if (result !== false) setEditingId(null);
  }, [editDraft, editingId, onRenameLayer]);

  return (
    <div className="border-b border-border px-2 py-2" data-map-layers-control>
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium uppercase tracking-wide text-muted-foreground">Layers</span>
        <form
          className="flex items-center gap-1"
          onSubmit={(event) => {
            event.preventDefault();
            submitAdd();
          }}
        >
          <input
            value={newType}
            onChange={(event) => setNewType(event.target.value)}
            placeholder="New layer"
            aria-label="New layer name"
            className="h-6 w-28 rounded border border-border bg-background px-1.5 text-xs outline-none focus:border-primary"
          />
          <button
            type="submit"
            className={rowButton}
            title="Add layer"
            aria-label="Add layer"
            disabled={!newType.trim()}
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </form>
      </div>

      <div className="flex max-h-40 flex-col gap-0.5 overflow-y-auto pr-0.5">
        {tileLayers.map((layer, index) => {
          const active = layer.id === activeLayerId;
          const core = isCoreLayerType(layer.type);
          const editing = editingId === layer.id;
          const label = isCoreLayerType(layer.type)
            ? CORE_LABELS[layer.type]
            : (layer.name || layer.type);
          const previous = index > 0;
          const next = index < tileLayers.length - 1;
          return (
            <div
              key={layer.id}
              className={`flex h-7 shrink-0 items-center gap-0.5 rounded px-1 text-xs ${
                active ? 'bg-accent text-accent-foreground' : 'hover:bg-accent/50'
              }`}
              onClick={() => onSelectLayer?.(layer.id)}
            >
              {onToggleVisibility && (
                <button
                  type="button"
                  className={rowButton}
                  title={layer.visible === false ? 'Show layer' : 'Hide layer'}
                  aria-label={layer.visible === false ? 'Show layer' : 'Hide layer'}
                  onClick={(event) => {
                    event.stopPropagation();
                    onToggleVisibility(layer.id);
                  }}
                >
                  {layer.visible === false ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              )}

              {editing ? (
                <form
                  className="flex min-w-0 flex-1 items-center gap-0.5"
                  onSubmit={(event) => {
                    event.preventDefault();
                    submitRename();
                  }}
                  onClick={(event) => event.stopPropagation()}
                >
                  <input
                    value={editDraft}
                    onChange={(event) => setEditDraft(event.target.value)}
                    aria-label="Layer name"
                    autoFocus
                    className="h-6 min-w-0 flex-1 rounded border border-border bg-background px-1.5 text-xs outline-none focus:border-primary"
                  />
                  <button type="submit" className={rowButton} title="Save name" aria-label="Save layer name">
                    <Check className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className={rowButton}
                    title="Cancel"
                    aria-label="Cancel rename"
                    onClick={(event) => {
                      event.stopPropagation();
                      setEditingId(null);
                    }}
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </form>
              ) : (
                <span className="min-w-0 flex-1 truncate" title={layer.type}>
                  {label}
                </span>
              )}

              {!editing && (
                <>
                  <button
                    type="button"
                    className={rowButton}
                    title="Move layer down"
                    aria-label="Move layer down"
                    disabled={!previous}
                    onClick={(event) => {
                      event.stopPropagation();
                      onMoveLayer?.(layer.id, -1);
                    }}
                  >
                    <ChevronUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    className={rowButton}
                    title="Move layer up"
                    aria-label="Move layer up"
                    disabled={!next}
                    onClick={(event) => {
                      event.stopPropagation();
                      onMoveLayer?.(layer.id, 1);
                    }}
                  >
                    <ChevronDown className="h-3.5 w-3.5" />
                  </button>
                  {!core && (
                    <>
                      <button
                        type="button"
                        className={rowButton}
                        title="Rename layer"
                        aria-label="Rename layer"
                        onClick={(event) => {
                          event.stopPropagation();
                          setEditingId(layer.id);
                          setEditDraft(layer.type);
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <InlineConfirm
                        open={confirmDeleteId === layer.id}
                        message="Delete layer?"
                        onCancel={() => setConfirmDeleteId(null)}
                        onConfirm={() => {
                          setConfirmDeleteId(null);
                          onDeleteLayer?.(layer.id);
                        }}
                      >
                        <button
                          type="button"
                          className={rowButton}
                          title="Delete layer"
                          aria-label="Delete layer"
                          onClick={(event) => {
                            event.stopPropagation();
                            setConfirmDeleteId(layer.id);
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </InlineConfirm>
                    </>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default MapLayersControl;
