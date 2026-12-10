import { describe, expect, it } from 'vitest';
import {
  buildSpriteSheetAnimationText,
  frameRectAt,
  normalizeSection,
  parsePortraitRect,
  parseSpriteSheetSpec,
  portraitRectWarning,
  spriteSheetSpecFromImage,
  spriteSheetSpecJson,
  fullSheetEnabled,
  hasFullAnimationSet,
  type SpriteSheetSpec,
} from './spriteSheet';
import { parseAnimationFile } from './animationFile';

const spec: SpriteSheetSpec = {
  image: 'images/enemies/goblin.png',
  frameWidth: 32,
  frameHeight: 32,
  columns: 4,
  rows: 8,
  offsetX: 16,
  offsetY: 30,
  sections: [{ name: 'stance', frames: 4, duration: '800ms', type: 'looped' }],
};

describe('spriteSheet', () => {
  it('parses and clamps a stored spec', () => {
    const parsed = parseSpriteSheetSpec(JSON.stringify({ ...spec, columns: 999, rows: 99 }));
    expect(parsed?.columns).toBe(64);
    expect(parsed?.rows).toBe(8);
    expect(parsed?.sections[0].name).toBe('stance');
  });

  it('rejects a spec without an image or frame size', () => {
    expect(parseSpriteSheetSpec('{}')).toBeNull();
    expect(parseSpriteSheetSpec({ ...spec, frameWidth: 0 })).toBeNull();
  });

  it('serializes a stable JSON property', () => {
    expect(JSON.parse(spriteSheetSpecJson(spec))).toMatchObject({ frameWidth: 32, columns: 4 });
  });

  it('builds packed frame lines for every column and row', () => {
    const text = buildSpriteSheetAnimationText(spec);
    expect(text).toContain('image=images/enemies/goblin.png');
    expect(text).toContain('[stance]');
    expect(text).toContain('frames=4');
    expect(text).toContain('frame=0,0,0,0,32,32,16,30');
    expect(text).toContain('frame=3,7,96,224,32,32,16,30');
    expect(text.split('\n').filter((line) => line.startsWith('frame='))).toHaveLength(32);
  });

  it('writes one section per selected animation', () => {
    const text = buildSpriteSheetAnimationText({
      ...spec,
      sections: [
        { name: 'stance', frames: 4, duration: '800ms', type: 'looped' },
        { name: 'walk', frames: 4, duration: '600ms', type: 'looped' },
      ],
    });
    expect(text).toContain('[stance]');
    expect(text).toContain('[run]');
  });

  it('computes frame rectangles', () => {
    expect(frameRectAt(spec, 2, 3)).toEqual({ x: 64, y: 96, w: 32, h: 32 });
  });

  it('reads the first talker portrait rectangle', () => {
    const text = 'some=value\nportrait_he=13,51,320,320\nportrait_you=0,0,160,160\n';
    expect(parsePortraitRect(text)).toEqual({ width: 320, height: 320 });
    expect(parsePortraitRect('nothing')).toBeNull();
  });

  it('warns about a portrait that does not match the mod', () => {
    expect(portraitRectWarning({ width: 320, height: 320 }, { width: 320, height: 320 })).toBeNull();
    expect(portraitRectWarning({ width: 160, height: 160 }, { width: 320, height: 320 })).toContain('320×320');
  });

  it('keeps unknown section names but rejects nameless ones', () => {
    expect(normalizeSection({ name: 'cast_alt', frames: 2 })).toMatchObject({ name: 'cast_alt' });
    expect(normalizeSection({ frames: 2 })).toBeNull();
  });
});

describe('spriteSheet hardening', () => {
  it('drops newline/equals injection from duration and type', () => {
    const spec = parseSpriteSheetSpec({
      image: 'images/enemies/x.png', frameWidth: 32, frameHeight: 32, columns: 1, rows: 1,
      sections: [{ name: 'stance', frames: 1, duration: '800ms\nimage=evil.png', type: 'looped\nframe=9' }],
    });
    expect(spec?.sections[0].duration).toBe('800ms');
    expect(spec?.sections[0].type).toBe('looped');
    const text = buildSpriteSheetAnimationText(spec!);
    expect(text).not.toContain('evil.png');
    expect(text).not.toContain('frame=9');
  });

  it('caps stored sections so a project file cannot blow up a save', () => {
    const sections = Array.from({ length: 40 }, (_, i) => ({ name: 'stance', frames: 1, duration: '100ms', type: 'looped', i }));
    const spec = parseSpriteSheetSpec({ image: 'images/npcs/x.png', frameWidth: 8, frameHeight: 8, columns: 1, rows: 1, sections });
    expect(spec?.sections).toHaveLength(12);
  });
});


describe('generated animation vs the Studio animation parser', () => {
  it('round-trips the sheet grid through parseAnimationFile', () => {
    const text = buildSpriteSheetAnimationText({
      image: 'images/enemies/goblin.png',
      frameWidth: 32,
      frameHeight: 48,
      columns: 4,
      rows: 8,
      offsetX: 16,
      offsetY: 44,
      sections: [
        { name: 'stance', frames: 4, duration: '800ms', type: 'looped' },
        { name: 'run', frames: 3, duration: '600ms', type: 'looped' },
      ],
    });
    const parsed = parseAnimationFile(text);
    expect(parsed.headerKeys.images[0]?.file).toBe('images/enemies/goblin.png');
    expect(parsed.sections.map((s) => s.name)).toEqual(['stance', 'run']);
    expect(parsed.sections[0].frames).toBe('4');
    expect(parsed.sections[0].duration).toBe('800ms');
    expect(parsed.sections[0].type).toBe('looped');
    expect(parsed.sections[0].packed).toHaveLength(32);
    expect(parsed.sections[0].packed[0]).toMatchObject({ index: '0', direction: '0', x: '0', y: '0', w: '32', h: '48' });
    expect(parsed.sections[0].packed[9]).toMatchObject({ index: '1', direction: '1', x: '32', y: '48' });
    expect(parsed.sections[1].packed).toHaveLength(24);
  });

  it('uses the section start column when writing packed frames', () => {
    const text = buildSpriteSheetAnimationText({
      ...spec,
      columns: 12,
      sections: [
        { name: 'stance', startColumn: 0, frames: 4, duration: '800ms', type: 'looped' },
        { name: 'run', startColumn: 4, frames: 8, duration: '800ms', type: 'looped' },
      ],
    });
    expect(text).toContain('[run]');
    expect(text).toContain('frame=0,0,128,0,32,32,16,30');
    expect(text).toContain('frame=7,7,352,224,32,32,16,30');
  });

  it('maps old Studio words to the engine animation names', () => {
    const parsed = parseSpriteSheetSpec({
      ...spec,
      sections: [
        { name: 'walk', frames: 4, duration: '800ms', type: 'looped' },
        { name: 'attack', frames: 2, duration: '400ms', type: 'play_once' },
      ],
    });
    expect(parsed?.sections.map((section) => section.name)).toEqual(['run', 'swing']);
    const text = buildSpriteSheetAnimationText({
      ...spec,
      sections: [{ name: 'walk', frames: 4, duration: '800ms', type: 'looped' }],
    });
    expect(text).toContain('[run]');
    expect(text).not.toContain('[walk]');
  });

  it('lays out a 12-column template as stance + run', () => {
    const result = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 768, height: 512 });
    if ('error' in result) throw new Error(result.error);
    expect(result.spec.frameWidth).toBe(64);
    expect(result.spec.columns).toBe(12);
    expect(result.spec.sections.map((section) => [section.name, section.startColumn, section.frames])).toEqual([
      ['stance', 0, 4],
      ['run', 4, 8],
    ]);
    expect(result.spec.offsetX).toBe(32);
    expect(result.spec.offsetY).toBe(58);
  });

  it('keeps a 4-column starter as stance only', () => {
    const result = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 256, height: 512 });
    if ('error' in result) throw new Error(result.error);
    expect(result.spec.columns).toBe(4);
    expect(result.spec.sections.map((section) => section.name)).toEqual(['stance']);
  });

  it('splits an 8-column pack into 4 stance + 4 run frames', () => {
    const result = spriteSheetSpecFromImage({ kind: 'enemy', fileName: 'goblin.png', width: 512, height: 512 });
    if ('error' in result) throw new Error(result.error);
    const run = result.spec.sections.find((section) => section.name === 'run');
    expect(run).toMatchObject({ startColumn: 4, frames: 4 });
    expect(result.spec.image).toBe('images/enemies/goblin.png');
  });

  it('accepts other square cell sizes as long as the sheet has 8 rows', () => {
    const result = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 768, height: 384 });
    if ('error' in result) throw new Error(result.error);
    expect(result.spec.frameWidth).toBe(48);
    expect(result.spec.columns).toBe(16);
  });

  it('reports a sheet that cannot be split into 8 rows or square cells', () => {
    expect(spriteSheetSpecFromImage({ kind: 'npc', fileName: 'x.png', width: 768, height: 500 })).toMatchObject({
      error: expect.stringContaining('8 equal direction rows'),
    });
    expect(spriteSheetSpecFromImage({ kind: 'npc', fileName: 'x.png', width: 770, height: 512 })).toMatchObject({
      error: expect.stringContaining('square'),
    });
  });
});


describe('full animation set', () => {
  it('maps the 44-column layout to all supported sections', () => {
    const result = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 2816, height: 512, full: true });
    if ('error' in result) throw new Error(result.error);
    expect(result.spec.columns).toBe(44);
    expect(result.spec.sections.map((section) => section.name)).toEqual([
      'stance', 'run', 'swing', 'cast', 'shoot', 'block', 'hit', 'die', 'critdie', 'spawn',
    ]);
    expect(result.spec.sections.map((section) => section.startColumn)).toEqual([0, 4, 12, 16, 20, 24, 26, 28, 34, 40]);
    expect(result.spec.sections.find((section) => section.name === 'block')?.type).toBe('looped');
    expect(result.spec.sections.find((section) => section.name === 'hit')?.type).toBe('play_once');
  });

  it('rejects a sheet narrower than 44 columns when full is requested', () => {
    const result = spriteSheetSpecFromImage({ kind: 'enemy', fileName: 'goblin.png', width: 768, height: 512, full: true });
    expect('error' in result && result.error).toContain('fighter set');
  });

  it('lets an explicit Fighter flag override the stored sheet', () => {
    const full = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 2816, height: 512, full: true });
    const simple = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 768, height: 512 });
    if ('error' in full || 'error' in simple) throw new Error('unexpected layout error');
    expect(fullSheetEnabled('false', full.spec)).toBe(false);
    expect(fullSheetEnabled('true', simple.spec)).toBe(true);
    expect(fullSheetEnabled(undefined, full.spec)).toBe(true);
    expect(fullSheetEnabled(undefined, simple.spec)).toBe(false);
  });

  it('detects an existing full set from its sections', () => {
    const result = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 2816, height: 512, full: true });
    if ('error' in result) throw new Error(result.error);
    expect(hasFullAnimationSet(result.spec)).toBe(true);
    const simple = spriteSheetSpecFromImage({ kind: 'npc', fileName: 'hero.png', width: 768, height: 512 });
    if ('error' in simple) throw new Error(simple.error);
    expect(hasFullAnimationSet(simple.spec)).toBe(false);
    expect(hasFullAnimationSet(null)).toBe(false);
  });
});
