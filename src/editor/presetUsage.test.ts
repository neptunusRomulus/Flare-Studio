import { afterEach, describe, expect, it, vi } from 'vitest';
import { findPresetPlacements, presetImpactMessage } from './presetUsage';

const files: Record<string, string> = {
  'town.json': JSON.stringify({
    name: 'Town',
    objects: [
      { id: 1, type: 'enemy', x: 4, y: 5, category: 'goblin', properties: { enemyFilename: 'enemies/goblin.txt' } },
      { id: 2, type: 'event', x: 7, y: 8, properties: { script: 'scripts/quest.txt' } },
    ],
  }),
  'cave.txt': `[header]
width=10
height=10

[enemy]
category=goblin
location=2,3,1,1

[npc]
filename=npcs/guard.txt
location=6,6,1,1
`,
};

afterEach(() => {
  vi.unstubAllGlobals();
});

function stubApi() {
  vi.stubGlobal('window', {
    electronAPI: {
      listMaps: async () => Object.keys(files),
      readFile: async (path: string) => files[path.split('/').pop() || ''] ?? null,
      readMapFile: async (_project: string, file: string) => files[file] ?? null,
    },
  });
}

describe('findPresetPlacements', () => {
  it('finds every enemy placement of a category across JSON and txt maps', async () => {
    stubApi();
    const placements = await findPresetPlacements('/project', 'enemy', 'goblin');
    expect(placements).toEqual([
      { mapFile: 'town.json', mapTitle: 'Town', x: 4, y: 5 },
      { mapFile: 'cave.txt', mapTitle: 'cave', x: 2, y: 3 },
    ]);
  });

  it('uses live tab objects instead of the stale saved map', async () => {
    stubApi();
    const placements = await findPresetPlacements('/project', 'enemy', 'goblin', [
      { name: 'cave', objects: [{ id: 9, type: 'enemy', x: 9, y: 9, category: 'goblin' }] },
    ]);
    expect(placements).toEqual([
      { mapFile: 'town.json', mapTitle: 'Town', x: 4, y: 5 },
      { mapFile: 'live:cave', mapTitle: 'cave', x: 9, y: 9 },
    ]);
  });

  it('finds event scripts and NPC definition files', async () => {
    stubApi();
    await expect(findPresetPlacements('/project', 'event', 'scripts/quest.txt')).resolves.toEqual([
      { mapFile: 'town.json', mapTitle: 'Town', x: 7, y: 8 },
    ]);
    await expect(findPresetPlacements('/project', 'npc', 'npcs/guard.txt')).resolves.toEqual([
      { mapFile: 'cave.txt', mapTitle: 'cave', x: 6, y: 6 },
    ]);
  });
});

describe('presetImpactMessage', () => {
  it('counts placements and distinct maps', () => {
    expect(presetImpactMessage([
      { mapFile: 'a', mapTitle: 'A', x: 1, y: 1 },
      { mapFile: 'a', mapTitle: 'A', x: 2, y: 2 },
      { mapFile: 'b', mapTitle: 'B', x: 3, y: 3 },
    ])).toBe('This preset has 3 placements across 2 maps (A, B). Saving will update every one of them.');
  });
  it('is empty with no placements', () => {
    expect(presetImpactMessage([])).toBe('');
  });
});
