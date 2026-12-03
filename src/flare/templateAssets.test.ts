import { describe, expect, it, vi } from 'vitest';
import {
  TEMPLATE_ENEMY_LOOKS,
  importTemplateActorArt,
  type TemplateActorApi,
} from './templateAssets';

const MOD = '/flare/mods/fantasycore';
const PROJECT = '/projects/pawn';

type Entry = { key: string; animation: string; image: string };

function look(name: string, kind: 'npcs' | 'enemies'): Entry {
  return { key: name, animation: `animations/${kind}/${name}.txt`, image: `images/${kind}/${name}.png` };
}

function makeApi(overrides: Partial<TemplateActorApi> = {}, options: { missing?: string[]; existing?: string[] } = {}) {
  const writes: Array<{ path: string; kind: 'text' | 'image' }> = [];
  const existing = new Set(options.existing ?? []);
  const missing = new Set(options.missing ?? []);
  const api: TemplateActorApi = {
    listTemplateActors: vi.fn(async () => ({
      ok: true,
      modDir: MOD,
      npcLooks: [look('peasant_man1', 'npcs'), look('knight', 'npcs')],
      enemyLooks: [look('goblin', 'enemies'), look('wyvern', 'enemies')],
      portraits: [
        { key: 'male01', path: 'images/portraits/male01.png' },
        { key: 'female01', path: 'images/portraits/female01.png' },
      ],
    })),
    readFile: vi.fn(async (p: string) => (p.startsWith(MOD) ? `image=${p}\n` : null)),
    readFileAsDataURL: vi.fn(async (p: string) => (p.startsWith(MOD) ? `data:image/png;base64,${p}` : null)),
    fileExists: vi.fn(async (p: string) => existing.has(p) || (p.startsWith(MOD) && !missing.has(p))),
    writeFile: vi.fn(async (p: string) => { writes.push({ path: p, kind: 'text' }); return true; }),
    writeFileFromDataURL: vi.fn(async (p: string) => { writes.push({ path: p, kind: 'image' }); return true; }),
    ...overrides,
  };
  return { api, writes };
}

describe('importTemplateActorArt', () => {
  it('copies every npc look and the curated enemy looks into the project', async () => {
    const { api, writes } = makeApi();
    const result = await importTemplateActorArt(api, '/flare', PROJECT);
    expect(TEMPLATE_ENEMY_LOOKS).toContain('goblin');
    expect(writes.map((w) => w.path)).toEqual(expect.arrayContaining([
      `${PROJECT}/animations/npcs/peasant_man1.txt`,
      `${PROJECT}/images/npcs/peasant_man1.png`,
      `${PROJECT}/animations/enemies/goblin.txt`,
      `${PROJECT}/images/enemies/goblin.png`,
    ]));
    expect(writes.map((w) => w.path)).not.toContain(`${PROJECT}/images/enemies/wyvern.png`);
    expect(result.characters).toBe(3);
  });

  it('copies portraits and the starter sounds', async () => {
    const { api, writes } = makeApi();
    const result = await importTemplateActorArt(api, '/flare', PROJECT);
    expect(writes.map((w) => w.path)).toEqual(expect.arrayContaining([
      `${PROJECT}/images/portraits/male01.png`,
      `${PROJECT}/images/portraits/female01.png`,
      `${PROJECT}/soundfx/level_up.ogg`,
    ]));
    expect(result.portraits).toBe(2);
    expect(result.sounds).toBeGreaterThan(0);
  });

  it('does not overwrite files the project already has', async () => {
    const { api, writes } = makeApi({}, { existing: [`${PROJECT}/animations/npcs/knight.txt`] });
    await importTemplateActorArt(api, '/flare', PROJECT);
    expect(writes.map((w) => w.path)).not.toContain(`${PROJECT}/animations/npcs/knight.txt`);
  });

  it('skips sounds the install does not ship', async () => {
    const { api } = makeApi({}, { missing: [`${MOD}/soundfx/level_up.ogg`] });
    const result = await importTemplateActorArt(api, '/flare', PROJECT);
    expect(result.skipped).toBeGreaterThan(0);
    expect(result.sounds).toBeLessThan(5);
  });

  it('counts write failures instead of throwing', async () => {
    const { api } = makeApi({ writeFileFromDataURL: vi.fn(async () => false) });
    const result = await importTemplateActorArt(api, '/flare', PROJECT);
    expect(result.failed).toBeGreaterThan(0);
    expect(result.characters).toBe(0);
  });
});
