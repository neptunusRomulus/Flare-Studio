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

/**
 * Human-readable warnings for the import dialog. Errors are returned too; the
 * dialog blocks the confirm while any `error` exists.
 */
export function validateSpriteSheet(
  spec: SpriteSheetSpec,
  image?: { width: number; height: number } | null
): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!spec.sections.length) errors.push('Pick at least one animation section.');
  if (spec.columns < 1) errors.push('Frames must be at least 1.');
  if (spec.rows < 1) errors.push('Rows must be at least 1.');
  for (const section of spec.sections) {
    if (section.frames < 1) errors.push(`[${section.name}] needs at least one frame.`);
    if (section.frames > spec.columns) {
      warnings.push(`[${section.name}] uses ${section.frames} of ${spec.columns} columns.`);
    }
  }
  if (image && image.width > 0 && image.height > 0) {
    const needW = spec.frameWidth * spec.columns;
    const needH = spec.frameHeight * spec.rows;
    if (needW > image.width) errors.push(`Grid is ${needW}px wide but the image is ${image.width}px.`);
    if (needH > image.height) errors.push(`Grid is ${needH}px tall but the image is ${image.height}px.`);
    if (needW < image.width) warnings.push(`${image.width - needW}px of the sheet width is unused.`);
    if (needH < image.height) warnings.push(`${image.height - needH}px of the sheet height is unused.`);
    if (spec.rows === 1) warnings.push('One row means one facing; Flare expects 8 rows for full directions.');
  } else {
    warnings.push('Could not read the image dimensions.');
  }
  return { errors, warnings };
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

/** Warning for a selected file that is not a PNG (the dialog only lists PNG, this is a guard). */
export function imageFormatError(pathOrName: string): string | null {
  const name = pathOrName.split(/[\\/]/).pop() || pathOrName;
  return /\.png$/i.test(name) ? null : 'Pick a PNG file with transparency.';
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

/** Fixed actor-sheet layout published as the beginner template. */
export const ACTOR_TEMPLATE_CELL = 64;
export const ACTOR_TEMPLATE_ROWS = 8;
export const ACTOR_TEMPLATE_HEIGHT = ACTOR_TEMPLATE_CELL * ACTOR_TEMPLATE_ROWS; // 512

export type ActorTemplateId = 'starter' | 'standard';

export type ActorTemplate = {
  id: ActorTemplateId;
  label: string;
  width: number;
  height: number;
  sections: SpriteSheetSectionSpec[];
};

const templateSections = (withWalk: boolean): SpriteSheetSectionSpec[] => [
  { name: 'stance', startColumn: 0, frames: 4, duration: '800ms', type: 'looped' },
  ...(withWalk ? [{ name: 'run', startColumn: 4, frames: 8, duration: '800ms', type: 'looped' } as SpriteSheetSectionSpec] : []),
];

export const ACTOR_TEMPLATES: ActorTemplate[] = [
  { id: 'starter', label: 'Starter — standing only', width: 256, height: 512, sections: templateSections(false) },
  { id: 'standard', label: 'Standard — standing + walking', width: 768, height: 512, sections: templateSections(true) },
];

/** The template whose exact dimensions match, or null for a custom sheet. */
export function actorTemplateForSize(width: number, height: number): ActorTemplate | null {
  return ACTOR_TEMPLATES.find((t) => t.width === width && t.height === height) ?? null;
}

export type ActorTemplateCheck = {
  template: ActorTemplate | null;
  errors: string[];
  warnings: string[];
  ok: boolean;
};

/**
 * Verify a PNG against the published template. Plain-language messages only:
 * this is the first screen a beginner sees.
 */
export function checkActorTemplate(input: {
  width: number;
  height: number;
  fileName?: string;
  dataUrl: string;
}): ActorTemplateCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isPngDataUrl(input.dataUrl)) {
    errors.push('This file is not a PNG. Export the sheet as a PNG with a transparent background.');
  } else {
    const type = pngColorType(input.dataUrl);
    if (type === 0 || type === 2) {
      errors.push('This PNG has no transparency. The empty space around the character would show as a black box in game.');
    }
  }
  if (input.height !== ACTOR_TEMPLATE_HEIGHT) {
    errors.push(
      `Template sheets are ${ACTOR_TEMPLATE_HEIGHT}px tall — 8 rows of ${ACTOR_TEMPLATE_CELL}px. ` +
      `This one is ${input.height}px tall.`
    );
  }
  if (input.width % ACTOR_TEMPLATE_CELL !== 0) {
    errors.push(
      `Each frame must be ${ACTOR_TEMPLATE_CELL}px wide, so the sheet width must be a multiple of ` +
      `${ACTOR_TEMPLATE_CELL}px. This one is ${input.width}px wide.`
    );
  }
  const template = actorTemplateForSize(input.width, input.height);
  if (!template && input.height === ACTOR_TEMPLATE_HEIGHT && input.width % ACTOR_TEMPLATE_CELL === 0) {
    warnings.push(
      `This is a ${input.width / ACTOR_TEMPLATE_CELL}-frame-wide custom sheet. ` +
      'Use the Advanced grid to say which columns are which animation.'
    );
  }
  if (template?.id === 'starter') {
    warnings.push('Starter sheet: only standing is used. Add walking later with the Standard template.');
  }
  return { template, errors, warnings, ok: errors.length === 0 };
}
