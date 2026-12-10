/**
 * Sprite-sheet specifications shared by the NPC and enemy import flows.
 *
 * A spec is the explicit grid the user confirmed in the import dialog. It is
 * stored on the actor as JSON (`spriteSheet`) and turned into a Flare
 * animation file on save. Keeping the spec (instead of guessing from image
 * dimensions) is what makes 8-row directional sheets work.
 */

export type SpriteSheetSectionSpec = {
  /** Engine animation section, e.g. `stance`, `run`, `swing`. */
  name: string;
  /** Frames per direction (columns actually used). */
  frames: number;
  /** First sheet column this section uses (template layout: stance 0, run 4). */
  startColumn?: number;
  /** Engine duration string, e.g. `800ms` or `1s`. */
  duration: string;
  /** Engine animation type, e.g. `looped`, `back_forth`, `on_once`. */
  type: string;
};

export type SpriteSheetSpec = {
  /** Project-relative image path, e.g. `images/enemies/goblin.png`. */
  image: string;
  frameWidth: number;
  frameHeight: number;
  /** Frames per direction. */
  columns: number;
  /** Direction rows: 8 for a full directional sheet, 1 for a single facing. */
  rows: number;
  offsetX: number;
  offsetY: number;
  sections: SpriteSheetSectionSpec[];
};

export const ANIMATION_SECTION_NAMES = [
  'stance',
  'run',
  'swing',
  'cast',
  'shoot',
  'block',
  'hit',
  'die',
  'critdie',
  'spawn',
] as const;

export const DEFAULT_SECTION: SpriteSheetSectionSpec = {
  name: 'stance',
  frames: 4,
  duration: '800ms',
  type: 'looped',
};

/** Studio words that are not Flare animation names; always write the engine name. */
const SECTION_NAME_ALIASES: Record<string, string> = {
  walk: 'run',
  attack: 'swing',
};

export function engineSectionName(name: string): string {
  return SECTION_NAME_ALIASES[name] ?? name;
}

/** Sections an actor repeats; everything else plays once (swing, cast, hit…). */
export function defaultSectionType(name: string): string {
  return name === 'stance' || name === 'run' || name === 'block' ? 'looped' : 'play_once';
}

const clampInt = (value: unknown, min: number, max: number, fallback: number): number => {
  const parsed = Math.floor(Number(value));
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

const text = (value: unknown, fallback = ''): string =>
  typeof value === 'string' ? value.trim() : fallback;

export function normalizeSection(value: unknown): SpriteSheetSectionSpec | null {
  if (!value || typeof value !== 'object') return null;
  const raw = value as Record<string, unknown>;
  const name = engineSectionName(text(raw.name));
  if (!name) return null;
  // The dialog stores these as free text; keep generated animation files
  // single-line and syntactically valid even for a hand-edited project file.
  const rawDuration = text(raw.duration, DEFAULT_SECTION.duration);
  const duration = /^\d+(?:\.\d+)?(?:ms|s)?$/.test(rawDuration) ? rawDuration : DEFAULT_SECTION.duration;
  const rawType = text(raw.type, DEFAULT_SECTION.type);
  const type = /^[a-z][a-z_]*$/.test(rawType) ? rawType : DEFAULT_SECTION.type;
  return {
    name,
    startColumn: clampInt(raw.startColumn, 0, 63, 0),
    frames: clampInt(raw.frames, 1, 64, DEFAULT_SECTION.frames),
    duration,
    type,
  };
}

/** Parse a stored `spriteSheet` property (JSON text or already-parsed object). */
export function parseSpriteSheetSpec(value: unknown): SpriteSheetSpec | null {
  let raw: unknown = value;
  if (typeof value === 'string') {
    if (!value.trim()) return null;
    try { raw = JSON.parse(value); } catch { return null; }
  }
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const image = text(obj.image).replace(/\\/g, '/');
  if (!image) return null;
  const frameWidth = clampInt(obj.frameWidth, 0, 4096, 0);
  const frameHeight = clampInt(obj.frameHeight, 0, 4096, 0);
  if (!frameWidth || !frameHeight) return null;
  const sections = Array.isArray(obj.sections)
    ? obj.sections.slice(0, 12).map(normalizeSection).filter((s): s is SpriteSheetSectionSpec => !!s)
    : [];
  return {
    image,
    frameWidth,
    frameHeight,
    columns: clampInt(obj.columns, 1, 64, 1),
    rows: clampInt(obj.rows, 1, 8, 8),
    offsetX: clampInt(obj.offsetX, -4096, 4096, Math.floor(frameWidth / 2)),
    offsetY: clampInt(obj.offsetY, -4096, 4096, frameHeight - 2),
    sections: sections.length ? sections : [{ ...DEFAULT_SECTION }],
  };
}

/** Stable JSON for the `spriteSheet` property. */
export function spriteSheetSpecJson(spec: SpriteSheetSpec): string {
  const normalized = parseSpriteSheetSpec(spec);
  return JSON.stringify(normalized ?? spec);
}

/** Frame rectangle inside the sheet for the preview grid. */
export function frameRectAt(spec: Pick<SpriteSheetSpec, 'frameWidth' | 'frameHeight'>, column: number, row: number) {
  return {
    x: column * spec.frameWidth,
    y: row * spec.frameHeight,
    w: spec.frameWidth,
    h: spec.frameHeight,
  };
}

/**
 * Flare animation text for a sheet. Frame lines carry the direction and the
 * source rectangle, so the engine does not need to guess the layout.
 */
export function buildSpriteSheetAnimationText(spec: SpriteSheetSpec): string {
  const s = parseSpriteSheetSpec(spec);
  if (!s) return '';
  const lines: string[] = [`image=${s.image}`, ''];
  for (const section of s.sections) {
    lines.push(`[${section.name}]`);
    lines.push(`frames=${section.frames}`);
    lines.push(`duration=${section.duration}`);
    lines.push(`type=${section.type}`);
    const start = section.startColumn ?? 0;
    for (let frame = 0; frame < section.frames; frame += 1) {
      for (let row = 0; row < s.rows; row += 1) {
        lines.push(
          `frame=${frame},${row},${(start + frame) * s.frameWidth},${row * s.frameHeight},` +
          `${s.frameWidth},${s.frameHeight},${s.offsetX},${s.offsetY}`
        );
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}

/** True when the data URL is really a PNG (not just labelled as one). */
export function isPngDataUrl(dataUrl: string): boolean {
  return pngColorType(dataUrl) !== null;
}

/** PNG IHDR colour type: 4/6 carry an alpha channel, 0/2/3 may not. */
export function pngColorType(dataUrl: string): number | null {
  const match = /^data:image\/png;base64,(.*)$/is.exec(dataUrl);
  if (!match) return null;
  try {
    const binary = atob(match[1]);
    if (binary.length < 26) return null;
    const signature = [137, 80, 78, 71, 13, 10, 26, 10];
    for (let i = 0; i < signature.length; i += 1) {
      if (binary.charCodeAt(i) !== signature[i]) return null;
    }
    return binary.charCodeAt(25);
  } catch {
    return null;
  }
}

/** First `portrait_he`/`portrait_you` rectangle in a talker definition. */
export function parsePortraitRect(textContent: string): { width: number; height: number } | null {
  for (const raw of textContent.split(/\r?\n/)) {
    const match = /^\s*portrait_(?:he|you|him|her)\s*=\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(raw);
    if (match) return { width: Number(match[3]), height: Number(match[4]) };
  }
  return null;
}

export function portraitRectWarning(
  portrait: { width: number; height: number },
  expected: { width: number; height: number } | null
): string | null {
  if (!expected) return null;
  if (portrait.width === expected.width && portrait.height === expected.height) return null;
  return `Portrait is ${portrait.width}×${portrait.height}; this mod's talker expects ${expected.width}×${expected.height}.`;
}

/** Browser-side image dimension reader for a data URL. */
export async function readImageDimensions(dataUrl: string): Promise<{ width: number; height: number } | null> {
  if (typeof Image === 'undefined') return null;
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight });
    image.onerror = () => resolve(null);
    image.src = dataUrl;
  });
}

/** Column order of the 44-column full animation sheet: 4+8+4+4+4+2+2+6+6+4. */
const FULL_SHEET_LAYOUT: { name: string; frames: number; duration: string }[] = [
  { name: 'stance', frames: 4, duration: '800ms' },
  { name: 'run', frames: 8, duration: '533ms' },
  { name: 'swing', frames: 4, duration: '400ms' },
  { name: 'cast', frames: 4, duration: '400ms' },
  { name: 'shoot', frames: 4, duration: '400ms' },
  { name: 'block', frames: 2, duration: '66ms' },
  { name: 'hit', frames: 2, duration: '133ms' },
  { name: 'die', frames: 6, duration: '800ms' },
  { name: 'critdie', frames: 6, duration: '800ms' },
  { name: 'spawn', frames: 4, duration: '800ms' },
];

export const FULL_SHEET_COLUMNS = FULL_SHEET_LAYOUT.reduce((total, section) => total + section.frames, 0);

/** Stored Fighter flag wins; without one, a full stored sheet means on. */
export function fullSheetEnabled(flag: string | null | undefined, spec: SpriteSheetSpec | null | undefined): boolean {
  if (flag === 'true') return true;
  if (flag === 'false') return false;
  return hasFullAnimationSet(spec);
}

/** True when a stored spec carries sections beyond stance and run. */
export function hasFullAnimationSet(spec: SpriteSheetSpec | null | undefined): boolean {
  const extra = ['swing', 'cast', 'shoot', 'block', 'hit', 'die', 'critdie', 'spawn'];
  return Boolean(spec?.sections.some((section) => extra.includes(engineSectionName(section.name))));
}

/** Layout assumed for an imported 8-row sheet: square cells, 4 stance + rest run. */
export function spriteSheetSpecFromImage(input: {
  kind: 'npc' | 'enemy';
  fileName: string;
  width: number;
  height: number;
  full?: boolean;
}): { spec: SpriteSheetSpec } | { error: string } {
  const { width, height } = input;
  if (width <= 0 || height <= 0) return { error: 'Could not read the image size.' };
  if (height % 8 !== 0) {
    return { error: `A sheet needs 8 equal direction rows; ${height}px cannot be split into 8.` };
  }
  const cell = height / 8;
  if (width % cell !== 0) {
    return { error: `Frames must be square; ${width}px does not fit ${cell}px cells.` };
  }
  const columns = width / cell;
  if (input.full && columns < FULL_SHEET_COLUMNS) {
    return {
      error: 'This sheet is too small for the fighter set. Open the guide for the full layout, or turn Fighter off.',
    };
  }
  let sections: SpriteSheetSectionSpec[];
  if (input.full) {
    let startColumn = 0;
    sections = FULL_SHEET_LAYOUT.map((section) => {
      const next = {
        name: section.name,
        startColumn,
        frames: section.frames,
        duration: section.duration,
        type: defaultSectionType(section.name),
      };
      startColumn += section.frames;
      return next;
    });
  } else {
    const stanceFrames = Math.min(4, columns);
    sections = [
      { name: 'stance', startColumn: 0, frames: stanceFrames, duration: '800ms', type: 'looped' },
    ];
    const runFrames = Math.min(8, columns - stanceFrames);
    if (runFrames > 0) {
      sections.push({
        name: 'run',
        startColumn: stanceFrames,
        frames: runFrames,
        duration: '533ms',
        type: 'looped',
      });
    }
  }
  return {
    spec: {
      image: `images/${input.kind === 'npc' ? 'npcs' : 'enemies'}/${input.fileName}`,
      frameWidth: cell,
      frameHeight: cell,
      columns,
      rows: 8,
      offsetX: Math.floor(cell / 2),
      offsetY: Math.max(0, cell - 6),
      sections,
    },
  };
}
