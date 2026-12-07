import { describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import type { TemplateActorListing } from '@/flare/templateActors';
import {
  ActorSpriteLoader,
  actorDirection,
  actorLookPath,
  animationImagePath,
  firstStanceFrame,
  heroBaseAndHead,
  heroLayerTypes,
  heroPartFiles,
  parseAnimationFrames,
} from './actorSprites';

const STANCE_TEXT = [
  'image=images/npcs/knight.png',
  '[stance]',
  'frames=4',
  'duration=800ms',
  'frame=0,7,10,20,30,40,15,38',
  'frame=1,7,50,60,31,41',
  'frame=0,3,70,80,32,42,16,39',
  'frame=0,0,1,2,3,4',
  '[run]',
  'frame=0,7,99,99,9,9,9,9',
].join('\n');

const EIGHT_WAY_STANCE = [
  'image=images/npcs/peasant_woman1.png',
  '[stance]',
  ...Array.from({ length: 8 }, (_, direction) => `frame=0,${direction},${direction * 10},0,10,10`),
].join('\n');

const HERO_OPTIONS = [
  '# option=index,base,head,portrait,name',
  'option=0,male,head_short,images/portraits/male01.png,Delrek',
  'option=1,male,head_bald,images/portraits/male02.png,Anthem',
].join('\n');

const HERO_LAYERS = [
  'layer=SW,main,feet,legs,hands,chest,off,head',
  'layer=S,main,feet,legs,hands,chest,head,off',
].join('\n');

function listing(overrides: Partial<TemplateActorListing> = {}): TemplateActorListing {
  return {
    ok: true,
    mod: 'fantasycore',
    modDir: '/mod',
    npcLooks: [
      {
        key: 'peasant_man1',
        animation: 'animations/npcs/peasant_man1.txt',
        image: 'images/npcs/peasant_man1.png',
        imagePath: '/mod/images/npcs/peasant_man1.png',
      },
    ],
    enemyLooks: [
      {
        key: 'goblin',
        animation: 'animations/enemies/goblin.txt',
        image: 'images/enemies/goblin.png',
        imagePath: '/mod/images/enemies/goblin.png',
        frame: { x: 0, y: 0, w: 20, h: 20 },
      },
    ],
    portraits: [],
    npcs: [],
    enemies: [],
    missing: [],
    ...overrides,
  };
}

function makeApi(files: Record<string, string>, actorListing: TemplateActorListing | null = listing()) {
  const reads: string[] = [];
  return {
    reads,
    api: {
      readFile: async (path: string) => {
        reads.push(path);
        return files[path] !== undefined && path.endsWith('.txt') ? files[path] : null;
      },
      readFileAsDataURL: async (path: string) => (files[path] !== undefined ? `data:${path}` : null),
      loadImage: async (dataUrl: string) => ({ src: dataUrl }),
      imageSize: () => ({ width: 1, height: 1 }),
      listTemplateActors: async () => actorListing,
      getFlarePath: () => '/flare',
    },
  };
}

const sleep = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function settle(): Promise<void> {
  await sleep();
  await sleep();
  await sleep();
}

function actor(properties: Record<string, string | string[]> = {}): MapObject {
  return { id: 1, name: 'Guard', type: 'npc', x: 2, y: 3, width: 1, height: 1, properties };
}

describe('parseAnimationFrames', () => {
  it('keeps only stance frames and parses engine frame offsets', () => {
    const frames = parseAnimationFrames(STANCE_TEXT);
    expect([...frames.keys()].sort()).toEqual([0, 3, 7]);
    expect(frames.get(7)).toEqual([
      { x: 10, y: 20, w: 30, h: 40, ox: 15, oy: 38 },
      { x: 50, y: 60, w: 31, h: 41, ox: 15, oy: 41 },
    ]);
    expect(frames.get(3)?.[0]).toEqual({ x: 70, y: 80, w: 32, h: 42, ox: 16, oy: 39 });
  });

  it('defaults the floor point to bottom-center for frames without offsets', () => {
    const frames = parseAnimationFrames(STANCE_TEXT);
    expect(frames.get(0)?.[0]).toEqual({ x: 1, y: 2, w: 3, h: 4, ox: 1, oy: 4 });
  });

  it('keys packed stance frames by their direction field, not their frame index', () => {
    const frames = parseAnimationFrames(EIGHT_WAY_STANCE);
    expect([...frames.keys()].sort((a, b) => a - b)).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(firstStanceFrame(frames, 5)?.x).toBe(50);
  });

  it('returns an empty map for text without frames', () => {
    expect(parseAnimationFrames('image=x.png\n')).toEqual(new Map());
  });
});

describe('firstStanceFrame', () => {
  it('prefers the requested direction, then south/0', () => {
    const frames = parseAnimationFrames(STANCE_TEXT);
    expect(firstStanceFrame(frames)?.x).toBe(10);
    expect(firstStanceFrame(frames, 3)?.x).toBe(70);
    expect(firstStanceFrame(frames, 0)?.x).toBe(1);
  });
});

describe('actorDirection', () => {
  it('uses the placement direction, then legacy map keys', () => {
    expect(actorDirection('npc', actor({ direction: '3' }))).toBe(3);
    expect(actorDirection('npc', actor({ direction: 'N' }))).toBe(3);
    expect(actorDirection('npc', actor({ direction: 'n' }))).toBe(3);
    expect(actorDirection('npc', actor({ direction: '5', map_direction: '3' }))).toBe(5);
    expect(actorDirection('npc', actor({ direction: 'invalid', map_direction: '6' }))).toBe(6);
    expect(actorDirection('npc', actor({ map_direction: '3' }))).toBe(3);
    expect(actorDirection('npc', actor({ spawn_direction: '0' }))).toBe(0);
    expect(actorDirection('npc', actor({ map_direction: '3', spawn_direction: '0' }))).toBe(3);
    expect(actorDirection('npc', actor())).toBe(7);
  });

  it('uses the enemy placement direction', () => {
    expect(actorDirection('enemy', actor({ direction: '0' }))).toBe(0);
    expect(actorDirection('enemy', actor({ direction: 'SW' }))).toBe(0);
    expect(actorDirection('enemy', actor({ map_direction: '5' }))).toBe(7);
  });
});

describe('animationImagePath', () => {
  it('reads the image key and normalizes slashes', () => {
    expect(animationImagePath('image=images\\npcs\\knight.png\n')).toBe('images/npcs/knight.png');
    expect(animationImagePath('frames=4')).toBeNull();
  });
});

describe('hero definition helpers', () => {
  it('reads the default base and head from the first hero option', () => {
    expect(heroBaseAndHead(HERO_OPTIONS)).toEqual({ base: 'male', head: 'head_short' });
    expect(heroBaseAndHead('option=1,female,head_long,portrait,x')).toBeNull();
  });

  it('reads the layer order for a direction', () => {
    expect(heroLayerTypes(HERO_LAYERS, 'S')).toEqual(['main', 'feet', 'legs', 'hands', 'chest', 'head', 'off']);
    expect(heroLayerTypes(HERO_LAYERS, 'N')).toBeNull();
  });

  it('maps layer types to avatar part files and skips hand weapons', () => {
    expect(heroPartFiles(['main', 'feet', 'legs', 'hands', 'chest', 'head', 'off'], 'head_long')).toEqual([
      'default_feet',
      'default_legs',
      'default_hands',
      'default_chest',
      'head_long',
    ]);
  });
});

describe('actorLookPath', () => {
  it('prefers the enemy animations key, then the thumbnail source', () => {
    expect(actorLookPath(actor({ animations: 'animations/enemies/goblin.txt', tilesetPath: 'x.txt' }))).toBe(
      'animations/enemies/goblin.txt',
    );
    expect(actorLookPath(actor({ tilesetPath: 'animations/npcs/knight.txt' }))).toBe('animations/npcs/knight.txt');
    expect(actorLookPath(actor())).toBeNull();
  });
});

describe('ActorSpriteLoader', () => {
  it('loads the assigned look from the project and draws its south stance frame', async () => {
    const { api } = makeApi({
      'proj/animations/npcs/knight.txt': STANCE_TEXT,
      'proj/images/npcs/knight.png': 'png',
    });
    const loader = new ActorSpriteLoader(api);
    const onLoaded = vi.fn();
    const object = actor({ animations: 'animations/npcs/knight.txt' });

    expect(loader.getActor('npc', object, 'proj', onLoaded)).toBeNull();
    await settle();

    const layers = loader.getActor('npc', object, 'proj', onLoaded);
    expect(layers).toHaveLength(1);
    expect(layers?.[0].frame).toEqual({ x: 10, y: 20, w: 30, h: 40, ox: 15, oy: 38 });
    expect(layers?.[0].image).toEqual({ src: 'data:proj/images/npcs/knight.png' });
    expect(onLoaded).toHaveBeenCalledTimes(1);
  });

  it('draws the stance frame for the placement direction and caches per direction', async () => {
    const { api } = makeApi({
      'proj/animations/npcs/knight.txt': STANCE_TEXT,
      'proj/images/npcs/knight.png': 'png',
    });
    const loader = new ActorSpriteLoader(api);
    const north = actor({ animations: 'animations/npcs/knight.txt', direction: '3' });
    const south = actor({ animations: 'animations/npcs/knight.txt' });

    expect(loader.getActor('npc', north, 'proj', () => undefined)).toBeNull();
    expect(loader.getActor('npc', south, 'proj', () => undefined)).toBeNull();
    await settle();

    expect(loader.getActor('npc', north, 'proj', () => undefined)?.[0].frame.x).toBe(70);
    expect(loader.getActor('npc', south, 'proj', () => undefined)?.[0].frame.x).toBe(10);
  });

  it('draws an enemy in its placement direction', async () => {
    const { api } = makeApi({
      'proj/animations/enemies/goblin.txt': STANCE_TEXT,
      'proj/images/npcs/knight.png': 'png',
    });
    const loader = new ActorSpriteLoader(api);
    const enemy = { ...actor({ animations: 'animations/enemies/goblin.txt', direction: '3' }), type: 'enemy' as const };

    expect(loader.getActor('enemy', enemy, 'proj', () => undefined)).toBeNull();
    await settle();

    expect(loader.getActor('enemy', enemy, 'proj', () => undefined)?.[0].frame.x).toBe(70);
  });

  it('falls back to the fantasycore default look when the actor has none', async () => {
    const { api } = makeApi({
      '/mod/animations/npcs/peasant_man1.txt': STANCE_TEXT,
      '/mod/images/npcs/knight.png': 'png',
    });
    const loader = new ActorSpriteLoader(api);

    expect(loader.getActor('npc', actor(), null, () => undefined)).toBeNull();
    await settle();

    const layers = loader.getActor('npc', actor(), null, () => undefined);
    expect(layers?.[0].image).toEqual({ src: 'data:/mod/images/npcs/knight.png' });
  });

  it('resolves the animation relative to the installed mod when the project has no copy', async () => {
    const { api } = makeApi({
      '/mod/animations/npcs/knight.txt': STANCE_TEXT,
      '/mod/images/npcs/knight.png': 'png',
    });
    const loader = new ActorSpriteLoader(api);
    const object = actor({ tilesetPath: 'animations/npcs/knight.txt' });

    expect(loader.getActor('npc', object, 'proj', () => undefined)).toBeNull();
    await settle();

    expect(loader.getActor('npc', object, 'proj', () => undefined)?.[0].frame.w).toBe(30);
  });

  it('stays on the fallback when no look can be resolved', async () => {
    const { api } = makeApi({}, listing({ npcLooks: [], enemyLooks: [] }));
    const loader = new ActorSpriteLoader(api);

    expect(loader.getActor('npc', actor({ animations: 'animations/npcs/missing.txt' }), null, () => undefined)).toBeNull();
    await settle();
    expect(loader.getActor('npc', actor({ animations: 'animations/npcs/missing.txt' }), null, () => undefined)).toBeNull();
  });

  it('composes the default hero avatar in hero_layers order', async () => {
    const parts = ['default_feet', 'default_legs', 'default_hands', 'default_chest', 'head_short'];
    const files: Record<string, string> = {
      '/mod/engine/hero_options.txt': HERO_OPTIONS,
      '/mod/engine/hero_layers.txt': HERO_LAYERS,
    };
    parts.forEach((part, index) => {
      files[`/mod/animations/avatar/male/${part}.txt`] = [
        `image=images/avatar/male/${part}.png`,
        '[stance]',
        `frame=7,0,${index * 10},0,10,10,5,10`,
      ].join('\n');
      files[`/mod/images/avatar/male/${part}.png`] = 'png';
    });
    const { api } = makeApi(files);
    const loader = new ActorSpriteLoader(api);
    const onLoaded = vi.fn();

    expect(loader.getHero(null, onLoaded)).toBeNull();
    await settle();

    const layers = loader.getHero(null, onLoaded);
    expect(layers).toHaveLength(5);
    expect(layers?.map((layer) => layer.frame.x)).toEqual([0, 10, 20, 30, 40]);
    expect(onLoaded).toHaveBeenCalledTimes(1);
  });

  it('does not compose a hero without an installed Flare mod', async () => {
    const { api } = makeApi({}, null);
    const loader = new ActorSpriteLoader(api);

    expect(loader.getHero('proj', () => undefined)).toBeNull();
    await settle();
    expect(loader.getHero('proj', () => undefined)).toBeNull();
  });
});
