/**
 * The three Flare map layers Studio treats as first-class drawing targets.
 * Engine layer types remain arbitrary strings; these are just the fixed core set.
 */
export const CORE_TILE_LAYER_TYPES = ['background', 'object', 'collision'] as const;
export type CoreTileLayerType = (typeof CORE_TILE_LAYER_TYPES)[number];

export const CORE_TILE_LAYER_LABELS: Record<CoreTileLayerType, string> = {
  background: 'Ground',
  object: 'Object',
  collision: 'Collision',
};

export const CORE_TILE_LAYER_CURSOR: Record<CoreTileLayerType, string> = {
  background: '#000000',
  object: 'hsl(25, 95%, 53%)',
  collision: '#ffffff',
};

export function isCoreTileLayerType(type: string | null | undefined): type is CoreTileLayerType {
  return !!type && (CORE_TILE_LAYER_TYPES as readonly string[]).includes(type);
}

/** Authoring/display priority for editor layers; unknown Flare layer types sort last. */
export const LAYER_TYPE_PRIORITY: Record<string, number> = {
  rules: 0,
  actions: 1,
  items: 2,
  skills: 2,
  npc: 3,
  enemy: 4,
  event: 5,
  background: 6,
  object: 7,
  collision: 8,
};
