// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearProjectReferenceCache, loadProjectList, type ReferenceApi } from './projectReferences';
import { STORY_FLAG_LIST_ID } from './powers/storyFlags';

const api = (files: Record<string, Array<{ name: string; isDirectory: boolean }>>, texts: Record<string, string> = {}): ReferenceApi => ({
  listItems: async () => ({ success: true, items: [
    { id: 7, name: 'Potion' },
    { id: 9, name: 'Loot group', role: 'loot_groups' },
  ] }),
  readDir: async (dir) => files[dir.replace(/\\/g, '/')] || [],
  readFile: async (file) => texts[file.replace(/\\/g, '/')] ?? null,
});

beforeEach(() => {
  clearProjectReferenceCache();
  document.body.innerHTML = `<datalist id="${STORY_FLAG_LIST_ID}"><option value="quest_started">Started</option></datalist>`;
});

describe('projectReferences', () => {
  it('lists items without loot groups', async () => {
    const options = await loadProjectList('/p', 'items', api({}));
    expect(options.map((option) => option.value)).toEqual(['7']);
  });

  it('lists statuses from the shared datalist', async () => {
    const options = await loadProjectList('/p', 'statuses', api({}));
    expect(options).toEqual([{ value: 'quest_started', label: 'quest_started', hint: 'Started' }]);
  });

  it('walks a project directory and turns files into prefixed options', async () => {
    const options = await loadProjectList('/p', 'lootTables', api({
      '/p/loot': [
        { name: 'gold.txt', isDirectory: false },
        { name: 'rares', isDirectory: true },
      ],
      '/p/loot/rares': [{ name: 'sword.txt', isDirectory: false }],
    }));
    expect(options.map((option) => option.value)).toEqual(['loot/gold.txt', 'loot/rares/sword.txt']);
  });

  it('reads power and effect ids from powers files', async () => {
    const files = api({
      '/p/powers': [{ name: 'base.txt', isDirectory: false }],
    }, {
      '/p/powers/base.txt': '[power]\nid=fireball\nname=Fireball\n\n[effect]\nid=burn\n',
    });
    expect((await loadProjectList('/p', 'powers', files)).map((option) => option.value)).toEqual(['fireball']);
    expect((await loadProjectList('/p', 'effects', files)).map((option) => option.value)).toEqual(['burn']);
  });

  it('lists cutscenes, random map lists and images', async () => {
    const files = api({
      '/p/cutscenes': [{ name: 'intro.txt', isDirectory: false }],
      '/p/maps/random/lists': [{ name: 'forest.txt', isDirectory: false }],
      '/p/images': [{ name: 'hero.png', isDirectory: false }],
      '/p/music': [{ name: 'intro.ogg', isDirectory: false }],
    });
    expect((await loadProjectList('/p', 'cutscenes', files)).map((option) => option.value)).toEqual(['cutscenes/intro.txt']);
    expect((await loadProjectList('/p', 'mapLists', files)).map((option) => option.value)).toEqual(['maps/random/lists/forest.txt']);
    expect((await loadProjectList('/p', 'images', files)).map((option) => option.value)).toEqual(['images/hero.png']);
    expect((await loadProjectList('/p', 'music', files)).map((option) => option.value)).toEqual(['music/intro.ogg']);
  });

  it('lists hero class names from engine/classes.txt', async () => {
    const files = api({}, { '/p/engine/classes.txt': '[class]\nname=Warrior\n\n[class]\nname=Mage\n' });
    const options = await loadProjectList('/p', 'classes', files);
    expect(options.map((option) => option.value)).toEqual(['Mage', 'Warrior']);
  });

  it('lists primary stats with their display names', async () => {
    const files = api({}, {
      '/p/engine/primary_stats.txt': '[stat]\nid=physical\nname=Physical\n\n[stat]\nid=spirit\nname=Spirit\n',
    });
    const options = await loadProjectList('/p', 'primaryStats', files);
    expect(options).toEqual([
      { value: 'physical', label: 'Physical' },
      { value: 'spirit', label: 'Spirit' },
    ]);
  });

  it('caches a list per project and kind', async () => {
    const readDir = vi.fn(async () => []);
    await loadProjectList('/p', 'sounds', { readDir });
    await loadProjectList('/p', 'sounds', { readDir });
    expect(readDir).toHaveBeenCalledTimes(1);
  });
});
