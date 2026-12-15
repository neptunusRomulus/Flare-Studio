/**
 * Flare collision layer contract (MapCollision.h). One source for the palette,
 * tooltip legend, canvas overlay and minimap so values 1-6 stay in step.
 */
export type CollisionMinimapKind = 'wall' | 'obstacle' | null;

export type CollisionOverlayStyle = {
  fill: string | null;
  stroke: string;
  dash: number[];
};

export type CollisionValueInfo = {
  value: number;
  label: string;
  key: string;
  description: string;
  /** Paintable with the built-in collision palette (1-6). */
  authorable: boolean;
  /** True for runtime-only values 7-8 that map data never stores. */
  runtimeOnly: boolean;
  minimap: CollisionMinimapKind;
  overlay: CollisionOverlayStyle;
};

const WHITE = 'rgba(255, 255, 255, 1)';
const WHITE_HALF = 'rgba(255, 255, 255, 0.5)';
const WHITE_FILL = 'rgba(255, 255, 255, 0.3)';
const AMBER_STROKE = 'rgba(245, 158, 11, 0.9)';
const AMBER_FILL = 'rgba(245, 158, 11, 0.18)';
const SKY_STROKE = 'rgba(56, 189, 248, 0.9)';
const SKY_FILL = 'rgba(56, 189, 248, 0.18)';
const DASH = [6, 4];

export const COLLISION_VALUES: CollisionValueInfo[] = [
  {
    value: 0,
    label: 'None',
    key: 'BLOCKS_NONE',
    description: '0 None · BLOCKS_NONE — empty cell (erase)',
    authorable: false,
    runtimeOnly: false,
    minimap: null,
    overlay: { fill: null, stroke: WHITE_HALF, dash: [] },
  },
  {
    value: 1,
    label: 'Full',
    key: 'BLOCKS_ALL',
    description: '1 Full · BLOCKS_ALL — blocks walking and flying; minimap wall',
    authorable: true,
    runtimeOnly: false,
    minimap: 'wall',
    overlay: { fill: WHITE_FILL, stroke: WHITE, dash: [] },
  },
  {
    value: 2,
    label: 'Ground',
    key: 'BLOCKS_MOVEMENT',
    description: '2 Ground · BLOCKS_MOVEMENT — blocks walking, flying passes; minimap obstacle',
    authorable: true,
    runtimeOnly: false,
    minimap: 'obstacle',
    overlay: { fill: WHITE_FILL, stroke: WHITE, dash: DASH },
  },
  {
    value: 3,
    label: 'Hidden full',
    key: 'BLOCKS_ALL_HIDDEN',
    description: '3 Hidden full · BLOCKS_ALL_HIDDEN — blocks walking and flying; hidden on map and minimap',
    authorable: true,
    runtimeOnly: false,
    minimap: null,
    overlay: { fill: null, stroke: WHITE_HALF, dash: [] },
  },
  {
    value: 4,
    label: 'Hidden ground',
    key: 'BLOCKS_MOVEMENT_HIDDEN',
    description: '4 Hidden ground · BLOCKS_MOVEMENT_HIDDEN — blocks walking, flying passes; hidden on map and minimap',
    authorable: true,
    runtimeOnly: false,
    minimap: null,
    overlay: { fill: null, stroke: WHITE_HALF, dash: DASH },
  },
  {
    value: 5,
    label: 'Map-only wall',
    key: 'MAP_ONLY',
    description: '5 Map-only wall · MAP_ONLY — walkable with normal movement, minimap wall',
    authorable: true,
    runtimeOnly: false,
    minimap: 'wall',
    overlay: { fill: AMBER_FILL, stroke: AMBER_STROKE, dash: [] },
  },
  {
    value: 6,
    label: 'Map-only obstacle',
    key: 'MAP_ONLY_ALT',
    description: '6 Map-only obstacle · MAP_ONLY_ALT — walkable with normal movement, minimap obstacle',
    authorable: true,
    runtimeOnly: false,
    minimap: 'obstacle',
    overlay: { fill: SKY_FILL, stroke: SKY_STROKE, dash: DASH },
  },
  {
    value: 7,
    label: 'Entity',
    key: 'BLOCKS_ENTITIES',
    description: '7 Entity · BLOCKS_ENTITIES — runtime only, another entity occupies the tile',
    authorable: false,
    runtimeOnly: true,
    minimap: null,
    overlay: { fill: null, stroke: WHITE_HALF, dash: [] },
  },
  {
    value: 8,
    label: 'Ally',
    key: 'BLOCKS_ENEMIES',
    description: '8 Ally · BLOCKS_ENEMIES — runtime only, an ally occupies the tile',
    authorable: false,
    runtimeOnly: true,
    minimap: null,
    overlay: { fill: null, stroke: WHITE_HALF, dash: [] },
  },
];

export const AUTHORABLE_COLLISION_VALUES = COLLISION_VALUES.filter((entry) => entry.authorable);

const BY_VALUE = new Map(COLLISION_VALUES.map((entry) => [entry.value, entry]));

export function collisionValue(value: number): CollisionValueInfo | undefined {
  return BY_VALUE.get(value);
}

export function collisionLegend(): string {
  return AUTHORABLE_COLLISION_VALUES
    .map((entry) => `${entry.value} ${entry.label} · ${entry.key}`)
    .join('\n');
}

export function collisionPaletteDescription(gid: number): string | undefined {
  const entry = collisionValue(gid);
  return entry && entry.value > 0 ? entry.description : undefined;
}

export function collisionMinimapKind(gid: number): CollisionMinimapKind {
  return collisionValue(gid)?.minimap ?? null;
}

export function collisionOverlayStyle(gid: number): CollisionOverlayStyle {
  return collisionValue(gid)?.overlay ?? { fill: null, stroke: WHITE_HALF, dash: [] };
}
