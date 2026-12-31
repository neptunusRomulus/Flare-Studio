/**
 * Map pawns drawn with the game's own art.
 *
 * NPCs and enemies are drawn from the stance frame for their placement facing
 * (the same image, sprite rect and "virtual floor point" the engine uses), and
 * the hero is drawn as the default avatar composition (feet, legs, hands, chest,
 * head from animations/avatar/<base>/*.txt, in the order engine/hero_layers.txt
 * gives for the south direction).
 *
 * Resolution is lazy: the canvas keeps drawing the old vector placeholder until
 * a sprite image has loaded, then asks for one redraw. Every miss is cached so a
 * missing asset is not re-read on every frame.
 */
import type { MapObject } from '@/types';
import type { TemplateActorListing } from '@/flare/templateActors';
import { directionNumber } from '@/editor/directions';

export interface SpriteFrame {
  x: number;
  y: number;
  w: number;
  h: number;
  /** Distance from the sprite's top-left to the virtual floor point (engine frame offsets). */
  ox: number;
  oy: number;
}

export interface SpriteLayer<TImage = HTMLImageElement> {
  image: TImage;
  frame: SpriteFrame;
}

export type SpriteLayers<TImage = HTMLImageElement> = SpriteLayer<TImage>[];

/** Flare's direction for south, the one a map pawn faces. */
export const SOUTH_DIRECTION = 7;
export const DEFAULT_NPC_LOOK = 'peasant_man1';

const HERO_PART_FILES: Record<string, string> = {
  feet: 'default_feet',
  legs: 'default_legs',
  hands: 'default_hands',
  chest: 'default_chest',
};

const HERO_LAYER_FALLBACK = ['feet', 'legs', 'hands', 'chest', 'head'];

function frameFromParts(parts: number[]): SpriteFrame | null {
  if (parts.length < 6) return null;
  const [index, direction, x, y, w, h] = parts;
  if (![index, direction, x, y, w, h].every(Number.isFinite)) return null;
  if (!Number.isInteger(index) || index < 0) return null;
  if (!Number.isInteger(direction) || direction < 0 || direction > 7) return null;
  if (w <= 0 || h <= 0) return null;
  const ox = parts.length >= 8 && Number.isFinite(parts[6]) ? parts[6] : Math.floor(w / 2);
  const oy = parts.length >= 8 && Number.isFinite(parts[7]) ? parts[7] : h;
  return { x, y, w, h, ox, oy };
}

/** `frame=index,direction,x,y,w,h,offsetX,offsetY` lines, keyed by direction. */
export function parseAnimationFrames(text: string): Map<number, SpriteFrame[]> {
  const byDirection = new Map<number, SpriteFrame[]>();
  let section = '';
  let sawStance = false;

  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const heading = line.match(/^\[([^\]]+)\]$/);
    if (heading) {
      section = heading[1].trim().toLowerCase();
      if (section === 'stance') sawStance = true;
      continue;
    }
    if (!line.startsWith('frame=')) continue;
    if (sawStance && section !== 'stance') continue;
    const parts = line.slice(6).split(',').map((p) => Number(p.trim()));
    const frame = frameFromParts(parts);
    if (!frame) continue;
    const direction = parts[1];
    const list = byDirection.get(direction) ?? [];
    list.push(frame);
    byDirection.set(direction, list);
  }
  return byDirection;
}

/** The frame a standing actor shows: the first stance frame of the requested direction. */
export function firstStanceFrame(
  frames: Map<number, SpriteFrame[]>,
  direction = SOUTH_DIRECTION,
): SpriteFrame | null {
  const preferred = frames.get(direction) ?? frames.get(0);
  if (preferred && preferred.length > 0) return preferred[0];
  for (const list of frames.values()) if (list.length > 0) return list[0];
  return null;
}

/**
 * `image=` path of an animation file, relative to the mod root. Multi-part
 * animations (`image=path,part` + a part id on each frame) use the stance
 * frame's part image, falling back to the first image.
 */
export function animationImagePath(text: string): string | null {
  const images: Array<{ path: string; part: string }> = [];
  let section = '';
  let stancePart: string | null = null;
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const heading = line.match(/^\[([^\]]+)\]$/);
    if (heading) {
      section = heading[1].trim().toLowerCase();
      continue;
    }
    if (/^image\s*=/.test(line)) {
      const value = line.slice(line.indexOf('=') + 1).trim();
      const comma = value.indexOf(',');
      const path = (comma >= 0 ? value.slice(0, comma) : value).trim().replace(/\\/g, '/');
      const part = comma >= 0 ? value.slice(comma + 1).trim() : '';
      if (path) images.push({ path, part });
    } else if (section === 'stance' && line.startsWith('frame=')) {
      const parts = line.slice(6).split(',').map((part) => part.trim());
      if (!stancePart && parts.length >= 9 && parts[8]) stancePart = parts[8];
    }
  }
  if (images.length === 0) return null;
  if (stancePart) {
    const match = images.find((image) => image.part && image.part.toLowerCase() === stancePart!.toLowerCase());
    if (match) return match.path;
  }
  const stanceImage = images.find((image) => image.part.toLowerCase() === 'stance');
  return (stanceImage ?? images[0]).path;
}

/** Layer types in draw order for a direction, from engine/hero_layers.txt. */
export function heroLayerTypes(text: string, direction = 'S'): string[] | null {
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line.toLowerCase().startsWith('layer=')) continue;
    const [dir, ...types] = line.slice(6).split(',').map((p) => p.trim());
    if (dir.toUpperCase() !== direction.toUpperCase()) continue;
    const named = types.filter(Boolean);
    if (named.length > 0) return named;
  }
  return null;
}

/** Default hero body and head from the first option in engine/hero_options.txt. */
export function heroBaseAndHead(text: string): { base: string; head: string } | null {
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!/^option\s*=/.test(line)) continue;
    const parts = line.slice(line.indexOf('=') + 1).split(',').map((p) => p.trim());
    if (parts.length < 3 || parts[0] !== '0' || !parts[1] || !parts[2]) continue;
    return { base: parts[1], head: parts[2] };
  }
  return null;
}

/** Animation file names for an avatar layer list, skipping weapons (main/off). */
export function heroPartFiles(types: string[], head: string): string[] {
  const files: string[] = [];
  for (const type of types) {
    const lower = type.toLowerCase();
    if (lower === 'head') {
      if (head) files.push(head);
      continue;
    }
    const file = HERO_PART_FILES[lower];
    if (file) files.push(file);
  }
  return files;
}

function firstString(value: unknown): string | null {
  if (typeof value === 'string') {
    const trimmed = value.trim();
    return trimmed || null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstString(item);
      if (found) return found;
    }
  }
  return null;
}

/** The look path an actor object refers to: animations first (enemies), then the thumbnail source. */
export function actorLookPath(object: MapObject): string | null {
  const properties = (object.properties || {}) as Record<string, unknown>;
  return firstString(properties.animations) ?? firstString(properties.tilesetPath) ?? firstString(properties.gfx);
}

/**
 * The direction a map pawn faces. On a placement, `direction` is the engine's
 * map-facing key (Flare's [npc]/[enemy] direction). Older Studio projects kept
 * the same value in map_direction or spawn_direction, so those remain fallbacks.
 */
export function actorDirection(kind: 'npc' | 'enemy', object: MapObject): number {
  const properties = (object.properties || {}) as Record<string, unknown>;
  const candidates = kind === 'npc'
    ? [properties.direction, properties.map_direction, properties.spawn_direction]
    : [properties.direction];
  for (const candidate of candidates) {
    const direction = directionNumber(candidate);
    if (direction != null) return direction;
  }
  return SOUTH_DIRECTION;
}

export interface ActorSpriteApi<TImage> {
  readFile: (path: string) => Promise<string | null>;
  readFileAsDataURL: (path: string) => Promise<string | null>;
  loadImage: (dataUrl: string) => Promise<TImage | null>;
  imageSize: (image: TImage) => { width: number; height: number };
  listTemplateActors: (flarePath: string) => Promise<TemplateActorListing | null>;
  getFlarePath: () => string | null;
  listProjectAssetRoots?: (projectPath: string, flarePath?: string | null) => Promise<string[]>;
  readDir?: (dir: string) => Promise<Array<{ name: string; isDirectory?: boolean }> | null>;
}

/** One enemies/*.txt definition as the engine's category picker sees it. */
interface EnemyDefinitionEntry {
  path: string;
  categories: string[];
  level: number | null;
  look: string | null;
}

/** A parsed NPC/enemy definition, with its INCLUDE chain already merged in. */
interface ActorDefinition {
  look: string | null;
  categories: string[];
  level: number | null;
  includes: string[];
}

function parseActorDefinition(text: string): ActorDefinition {
  let animations: string | null = null;
  let tilesetPath: string | null = null;
  let gfx: string | null = null;
  let categories: string[] = [];
  let level: number | null = null;
  const includes: string[] = [];
  let section = '';
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const heading = line.match(/^\[([^\]]+)\]$/);
    if (heading) { section = heading[1].trim().toLowerCase(); continue; }
    if (section) continue;
    const inc = line.match(/^INCLUDE\s+(.+)$/i);
    if (inc) {
      const path = inc[1].trim().replace(/\\/g, '/');
      if (path) includes.push(path);
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim().toLowerCase();
    const value = line.slice(eq + 1).trim();
    if (!value) continue;
    if (key === 'animations') animations = value;
    else if (key === 'tilesetpath') tilesetPath = value;
    else if (key === 'gfx') gfx = value;
    else if (key === 'categories') categories = value.split(',').map((c) => c.trim()).filter(Boolean);
    else if (key === 'level') {
      const n = parseInt(value.split(',')[0].trim(), 10);
      if (Number.isFinite(n)) level = n;
    }
  }
  return { look: animations ?? tilesetPath ?? gfx, categories, level, includes };
}

function definitionKey(kind: 'npc' | 'enemy', object: MapObject, lookPath: string | null): string {
  if (lookPath) return lookPath;
  const properties = (object.properties || {}) as Record<string, unknown>;
  if (kind === 'npc') {
    return `def:${firstString(properties.npcFilename) ?? firstString(properties.filename) ?? firstString(properties.sourcePath) ?? ''}`;
  }
  const level = firstString(properties.map_level) ?? firstString(properties.level) ?? (typeof object.level === 'number' ? String(object.level) : '');
  return `def:${firstString(properties.enemyFilename) ?? firstString(properties.sourcePath) ?? ''}|${firstString(properties.category) ?? firstString(object.category) ?? ''}|${level}`;
}

type LoadedSprite<TImage> = { layers: SpriteLayers<TImage> | null };

function normalize(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '');
}

function isAbsolute(path: string): boolean {
  return /^[a-zA-Z]:\//.test(path) || path.startsWith('/');
}

function join(root: string, rel: string): string {
  const cleanRel = rel.replace(/^\.?\//, '');
  return `${normalize(root)}/${cleanRel}`;
}

export class ActorSpriteLoader<TImage> {
  private readonly api: ActorSpriteApi<TImage>;
  private readonly images = new Map<string, TImage>();
  private readonly animations = new Map<string, { frames: Map<number, SpriteFrame[]>; text: string } | null>();
  private readonly results = new Map<string, LoadedSprite<TImage>>();
  private readonly pending = new Set<string>();
  private listing: Promise<TemplateActorListing | null> | null = null;
  private listingPath: string | null | undefined;
  private readonly assetRoots = new Map<string, Promise<string[]>>();
  private readonly definitions = new Map<string, ActorDefinition | null>();
  private readonly expandedTexts = new Map<string, string | null>();
  private readonly enemyIndexes = new Map<string, Promise<EnemyDefinitionEntry[]>>();

  constructor(api: ActorSpriteApi<TImage>) {
    this.api = api;
  }

  clear(): void {
    this.images.clear();
    this.animations.clear();
    this.results.clear();
    this.pending.clear();
    this.listing = null;
    this.listingPath = undefined;
    this.assetRoots.clear();
    this.definitions.clear();
    this.expandedTexts.clear();
    this.enemyIndexes.clear();
  }

  /** Project + dependency mod roots, fetched once per project/flare path. */
  private projectAssetRoots(projectPath: string | null): Promise<string[]> {
    if (!projectPath) return Promise.resolve([]);
    const flarePath = this.api.getFlarePath();
    const key = `${normalize(projectPath)}|${flarePath ?? ''}`;
    const cached = this.assetRoots.get(key);
    if (cached) return cached;
    const pending = this.api.listProjectAssetRoots
      ? this.api.listProjectAssetRoots(projectPath, flarePath).catch(() => [projectPath])
      : Promise.resolve([projectPath]);
    this.assetRoots.set(key, pending);
    return pending;
  }

  /** Sprite layers for an actor, or null while loading / when the look cannot be resolved. */
  getActor(
    kind: 'npc' | 'enemy',
    object: MapObject,
    projectPath: string | null,
    onLoaded: () => void,
  ): SpriteLayers<TImage> | null {
    const lookPath = actorLookPath(object);
    const direction = actorDirection(kind, object);
    const key = `${kind}|${definitionKey(kind, object, lookPath)}|${direction}|${projectPath ?? ''}|${this.api.getFlarePath() ?? ''}`;
    const cached = this.results.get(key);
    if (cached) return cached.layers;
    if (this.pending.has(key)) return null;
    this.pending.add(key);
    void this.loadActor(kind, lookPath, projectPath, direction, object)
      .then((layers) => {
        this.results.set(key, { layers });
        if (layers) onLoaded();
      })
      .catch(() => this.results.set(key, { layers: null }))
      .finally(() => this.pending.delete(key));
    return null;
  }

  /** Composed default hero avatar (5 layers), or null while loading / without Flare assets. */
  getHero(projectPath: string | null, onLoaded: () => void): SpriteLayers<TImage> | null {
    const key = `hero|${projectPath ?? ''}|${this.api.getFlarePath() ?? ''}`;
    const cached = this.results.get(key);
    if (cached) return cached.layers;
    if (this.pending.has(key)) return null;
    this.pending.add(key);
    void this.loadHero(projectPath)
      .then((layers) => {
        this.results.set(key, { layers });
        if (layers) onLoaded();
      })
      .catch(() => this.results.set(key, { layers: null }))
      .finally(() => this.pending.delete(key));
    return null;
  }

  private getListing(): Promise<TemplateActorListing | null> {
    const flarePath = this.api.getFlarePath();
    if (this.listing && this.listingPath === flarePath) return this.listing;
    this.listingPath = flarePath;
    this.listing = flarePath
      ? this.api.listTemplateActors(flarePath).catch(() => null)
      : Promise.resolve(null);
    return this.listing;
  }

  private async readWithRoot(
    relPath: string,
    roots: Array<string | null>,
  ): Promise<{ text: string; root: string } | null> {
    const clean = relPath.replace(/\\/g, '/');
    const candidates: string[] = [];
    if (isAbsolute(clean)) {
      candidates.push(clean);
    } else {
      for (const root of roots) {
        if (root) candidates.push(join(root, clean));
      }
    }
    for (const candidate of candidates) {
      try {
        const text = await this.api.readFile(candidate);
        if (text != null) return { text, root: candidate.slice(0, candidate.length - clean.length - 1) };
      } catch {
        /* try the next root */
      }
    }
    return null;
  }

  private async loadImage(paths: string[]): Promise<TImage | null> {
    for (const path of paths) {
      const cached = this.images.get(path);
      if (cached) return cached;
      try {
        const dataUrl = await this.api.readFileAsDataURL(path);
        if (!dataUrl) continue;
        const image = await this.api.loadImage(dataUrl);
        if (image) {
          this.images.set(path, image);
          return image;
        }
      } catch {
        /* try the next path */
      }
    }
    return null;
  }

  /** A text asset with every INCLUDE line replaced by its target (Flare's wrapper animations). */
  private async readExpanded(
    relPath: string,
    roots: Array<string | null>,
    stack: Set<string> = new Set(),
  ): Promise<string | null> {
    const clean = relPath.replace(/\\/g, '/');
    const key = `${clean}|${roots.join('|')}`;
    if (this.expandedTexts.has(key)) return this.expandedTexts.get(key) ?? null;
    if (stack.has(key)) return null;
    stack.add(key);
    const read = await this.readWithRoot(clean, roots);
    if (!read) {
      stack.delete(key);
      this.expandedTexts.set(key, null);
      return null;
    }
    const lines: string[] = [];
    for (const raw of read.text.split(/\r?\n/)) {
      const include = raw.trim().match(/^INCLUDE\s+(.+)$/i);
      if (!include) {
        lines.push(raw);
        continue;
      }
      const childPath = include[1].trim().replace(/\\/g, '/');
      if (!childPath) continue;
      const child = await this.readExpanded(childPath, roots, stack);
      if (child != null) lines.push(child);
    }
    stack.delete(key);
    const merged = lines.join('\n');
    this.expandedTexts.set(key, merged);
    return merged;
  }

  private async animationFrames(
    relPath: string,
    roots: Array<string | null>,
  ): Promise<{ frames: Map<number, SpriteFrame[]>; text: string } | null> {
    const cachedKey = `${relPath}|${roots.join('|')}`;
    const cached = this.animations.get(cachedKey);
    if (cached) return cached;
    const text = await this.readExpanded(relPath, roots);
    if (text == null) {
      this.animations.set(cachedKey, null);
      return null;
    }
    const parsed = { frames: parseAnimationFrames(text), text };
    this.animations.set(cachedKey, parsed);
    return parsed;
  }

  /** Read an actor definition and merge its INCLUDE chain (child keys first, own keys override). */
  private async readDefinition(
    relPath: string,
    roots: Array<string | null>,
    stack: Set<string> = new Set(),
  ): Promise<ActorDefinition | null> {
    const clean = relPath.replace(/\\/g, '/');
    const cacheKey = `${clean}|${roots.join('|')}`;
    if (this.definitions.has(cacheKey)) return this.definitions.get(cacheKey) ?? null;
    if (stack.has(cacheKey)) return null;
    stack.add(cacheKey);
    const read = await this.readWithRoot(clean, roots);
    if (!read) {
      this.definitions.set(cacheKey, null);
      return null;
    }
    const own = parseActorDefinition(read.text);
    const merged: ActorDefinition = { look: null, categories: [], level: null, includes: [] };
    for (const include of own.includes) {
      const child = await this.readDefinition(include, roots, stack);
      if (!child) continue;
      if (child.look) merged.look = child.look;
      if (child.categories.length) merged.categories = child.categories;
      if (child.level != null) merged.level = child.level;
    }
    if (own.look) merged.look = own.look;
    if (own.categories.length) merged.categories = own.categories;
    if (own.level != null) merged.level = own.level;
    stack.delete(cacheKey);
    this.definitions.set(cacheKey, merged);
    return merged;
  }

  /** Every enemies definition file across the project and its dependency mods, in root override order. */
  private async listEnemyFiles(roots: Array<string | null>): Promise<string[]> {
    const readDir = this.api.readDir;
    if (!readDir) return [];
    const files: string[] = [];
    const seen = new Set<string>();
    for (const root of roots) {
      if (!root) continue;
      const found: string[] = [];
      const queue = ['enemies'];
      while (queue.length > 0) {
        const rel = queue.shift() as string;
        let entries: Array<{ name: string; isDirectory?: boolean }> | null = null;
        try {
          entries = await readDir(join(root, rel));
        } catch {
          continue;
        }
        for (const entry of entries || []) {
          if (!entry?.name) continue;
          const childRel = `${rel}/${entry.name.replace(/\\/g, '/')}`;
          if (entry.isDirectory) queue.push(childRel);
          else if (entry.name.toLowerCase().endsWith('.txt')) found.push(childRel);
        }
      }
      found.sort();
      for (const rel of found) {
        if (seen.has(rel)) continue;
        seen.add(rel);
        files.push(rel);
      }
    }
    return files;
  }

  private getEnemyIndex(roots: Array<string | null>): Promise<EnemyDefinitionEntry[]> {
    const key = roots.join('|');
    const cached = this.enemyIndexes.get(key);
    if (cached) return cached;
    const pending = (async () => {
      const files = await this.listEnemyFiles(roots);
      const entries: EnemyDefinitionEntry[] = [];
      for (const rel of files) {
        const definition = await this.readDefinition(rel, roots);
        if (!definition) continue;
        entries.push({ path: rel, categories: definition.categories, level: definition.level, look: definition.look });
      }
      return entries;
    })();
    this.enemyIndexes.set(key, pending);
    return pending;
  }

  /** An enemy placement's look, from its definition file or the category the engine picks by. */
  private async resolveEnemyLook(object: MapObject, roots: Array<string | null>): Promise<string | null> {
    const properties = (object.properties || {}) as Record<string, unknown>;
    const explicit = firstString(properties.enemyFilename) ?? firstString(properties.sourcePath)
      ?? (typeof properties.filename === 'string' && properties.filename.trim().toLowerCase().startsWith('enemies/')
        ? properties.filename.trim()
        : null);
    if (explicit) {
      const definition = await this.readDefinition(explicit, roots);
      if (definition?.look) return definition.look;
    }
    const category = firstString(properties.category) ?? firstString(object.category)
      ?? (typeof properties.categories === 'string' ? properties.categories.split(',')[0]?.trim() || null : null);
    if (!category) return null;
    const index = await this.getEnemyIndex(roots);
    let candidates = index.filter((entry) => entry.look && entry.categories.includes(category));
    if (candidates.length === 0) return null;
    const rawLevel = firstString(properties.map_level) ?? firstString(properties.level)
      ?? (typeof object.level === 'number' ? String(object.level) : null);
    if (rawLevel) {
      const range = rawLevel.split(',').map((part) => parseInt(part.trim(), 10)).filter((n) => Number.isFinite(n));
      if (range.length > 0) {
        const min = range[0];
        const max = range.length > 1 ? Math.max(range[0], range[1]) : min;
        const inRange = candidates.filter((entry) => entry.level != null && entry.level >= min && entry.level <= max);
        if (inRange.length > 0) candidates = inRange;
      }
    }
    return candidates[0]?.look ?? null;
  }

  private async loadActor(
    kind: 'npc' | 'enemy',
    lookPath: string | null,
    projectPath: string | null,
    direction: number,
    object?: MapObject,
  ): Promise<SpriteLayers<TImage> | null> {
    const listing = await this.getListing();
    const modDir = listing?.modDir ?? null;
    const dependencyRoots = await this.projectAssetRoots(projectPath);
    const roots = [...new Set([...(dependencyRoots.length ? dependencyRoots : projectPath ? [projectPath] : []), modDir].filter((r): r is string => !!r))];

    let animationPath = lookPath;
    if (!animationPath && object) {
      // Legacy Flare map placements only name their definition (NPC filename)
      // or spawn category (enemy); the look lives in npcs/*.txt / enemies/*.txt.
      if (kind === 'npc') {
        const properties = (object.properties || {}) as Record<string, unknown>;
        const definitionPath = firstString(properties.npcFilename) ?? firstString(properties.filename)
          ?? firstString(properties.sourcePath);
        if (definitionPath) {
          const definition = await this.readDefinition(definitionPath, roots);
          animationPath = definition?.look ?? null;
        }
      } else {
        animationPath = await this.resolveEnemyLook(object, roots);
      }
    }
    if (!animationPath) {
      // Only NPCs get a fallback appearance. An enemy without an assigned
      // animation must stay blank so the editor never invents a look for it.
      if (kind === 'enemy') return null;
      const defaults = listing?.npcLooks;
      const look = defaults?.find((l) => l.key === DEFAULT_NPC_LOOK) ?? defaults?.[0];
      animationPath = look?.animation ?? `animations/npcs/${DEFAULT_NPC_LOOK}.txt`;
    }
    if (!animationPath) return null;

    const extension = animationPath.split('.').pop()?.toLowerCase();
    if (extension !== 'txt') return null;

    const animation = await this.animationFrames(animationPath, roots);
    if (!animation) return null;

    const imageRel = animationImagePath(animation.text);
    if (!imageRel) return null;

    const image = await this.loadImage(roots.map((root) => join(root, imageRel)));
    if (!image) return null;

    const frame = firstStanceFrame(animation.frames, direction);
    if (!frame) return null;

    return [{ image, frame }];
  }

  private async loadHero(projectPath: string | null): Promise<SpriteLayers<TImage> | null> {
    const listing = await this.getListing();
    const modDir = listing?.modDir ?? null;
    if (!modDir) return null;
    const dependencyRoots = await this.projectAssetRoots(projectPath);
    const roots = [...new Set([...(dependencyRoots.length ? dependencyRoots : projectPath ? [projectPath] : []), modDir].filter((r): r is string => !!r))];

    const optionsText = (await this.readWithRoot('engine/hero_options.txt', roots))?.text ?? '';
    const baseAndHead = heroBaseAndHead(optionsText) ?? { base: 'male', head: 'head_short' };
    const layersText = (await this.readWithRoot('engine/hero_layers.txt', roots))?.text ?? '';
    const types = heroLayerTypes(layersText) ?? HERO_LAYER_FALLBACK;
    const partFiles = heroPartFiles(types, baseAndHead.head);

    const layers: SpriteLayers<TImage> = [];
    for (const part of partFiles) {
      const rel = `animations/avatar/${baseAndHead.base}/${part}.txt`;
      const animation = await this.animationFrames(rel, roots);
      if (!animation) continue;
      const imageRel = animationImagePath(animation.text);
      if (!imageRel) continue;
      const image = await this.loadImage(roots.map((root) => join(root, imageRel)));
      if (!image) continue;
      const frame = firstStanceFrame(animation.frames);
      if (!frame) continue;
      layers.push({ image, frame });
    }
    return layers.length > 0 ? layers : null;
  }
}

/** Draws layered sprite frames anchored on the virtual floor point (engine semantics). */
export function drawSpriteLayers(
  ctx: CanvasRenderingContext2D,
  layers: SpriteLayers,
  centerX: number,
  centerY: number,
  zoom: number,
): void {
  for (const { image, frame } of layers) {
    ctx.drawImage(
      image,
      frame.x,
      frame.y,
      frame.w,
      frame.h,
      centerX - frame.ox * zoom,
      centerY - frame.oy * zoom,
      frame.w * zoom,
      frame.h * zoom,
    );
  }
}

/** Browser side of the loader: Image elements and the Electron file APIs. */
export function createBrowserActorSpriteApi(): ActorSpriteApi<HTMLImageElement> | null {
  if (typeof window === 'undefined') return null;
  const api = window.electronAPI;
  if (!api?.readFile || !api.readFileAsDataURL || !api.listTemplateActors) return null;
  const listActors = api.listTemplateActors;
  return {
    readFile: (path) => api.readFile(path),
    readFileAsDataURL: (path) => api.readFileAsDataURL(path),
    loadImage: (dataUrl) =>
      new Promise<HTMLImageElement | null>((resolve) => {
        const image = new Image();
        image.onload = () => resolve(image);
        image.onerror = () => resolve(null);
        image.src = dataUrl;
      }),
    imageSize: (image) => ({ width: image.naturalWidth || image.width, height: image.naturalHeight || image.height }),
    listTemplateActors: async (flarePath) => {
      try {
        return await listActors(flarePath);
      } catch {
        return null;
      }
    },
    getFlarePath: () => {
      try {
        return localStorage.getItem('flarePath');
      } catch {
        return null;
      }
    },
    listProjectAssetRoots: api.listProjectAssetRoots
      ? (projectPath, flarePath) => api.listProjectAssetRoots(projectPath, flarePath)
      : undefined,
    readDir: api.readDir
      ? (dir) => api.readDir(dir)
      : undefined,
  };
}
