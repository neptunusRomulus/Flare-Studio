// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { savePortraitAsset, saveSpriteSheetAssets } from './spriteSheetSave';
import type { SpriteSheetSpec } from '@/editor/spriteSheet';

const spec: SpriteSheetSpec = {
  image: '',
  frameWidth: 32,
  frameHeight: 32,
  columns: 2,
  rows: 8,
  offsetX: 16,
  offsetY: 30,
  sections: [{ name: 'stance', frames: 2, duration: '400ms', type: 'looped' }],
};

const installApi = (options: { existing?: string[]; existingAnimation?: string; failImage?: boolean } = {}) => {
  const writes: Array<{ path: string; kind: 'image' | 'text'; content?: string }> = [];
  const existing = new Set(options.existing || []);
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    readFileAsDataURL: vi.fn(async (path: string) =>
      existing.has(path) ? 'data:image/png;base64,EXISTING' : 'data:image/png;base64,AAAA'),
    writeFileFromDataURL: vi.fn(async (path: string) => {
      if (options.failImage) return false;
      writes.push({ path, kind: 'image' });
      return true;
    }),
    fileExists: vi.fn(async (path: string) => existing.has(path)),
    createFolderIfNotExists: vi.fn(async () => true),
    readFile: vi.fn(async (path: string) =>
      path === '/proj/animations/enemies/goblin.txt' ? (options.existingAnimation ?? '') : ''),
    writeFile: vi.fn(async (path: string, content: string) => {
      writes.push({ path, kind: 'text', content });
      return true;
    }),
  };
  return writes;
};

afterEach(() => {
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

describe('spriteSheetSave', () => {
  it('copies the sheet and writes its animation under images/enemies and animations/enemies', async () => {
    const writes = installApi();
    const result = await saveSpriteSheetAssets({
      projectPath: '/proj', kind: 'enemy', sourcePath: '/tmp/goblin.png', spec, baseName: 'Goblin',
    });
    expect(result?.imageRel).toBe('images/enemies/goblin.png');
    expect(result?.animationRel).toBe('animations/enemies/goblin.txt');
    expect(writes.map((w) => w.path)).toContain('/proj/images/enemies/goblin.png');
    const animation = writes.find((w) => w.path.endsWith('animations/enemies/goblin.txt'));
    expect(animation?.content).toContain('image=images/enemies/goblin.png');
    expect(animation?.content).toContain('[stance]');
    expect(animation?.content?.split('\n').filter((line) => line.startsWith('frame='))).toHaveLength(16);
  });

  it('never overwrites an existing image', async () => {
    installApi({ existing: ['/proj/images/enemies/goblin.png'] });
    const result = await saveSpriteSheetAssets({
      projectPath: '/proj', kind: 'enemy', sourcePath: '/tmp/goblin.png', spec, baseName: 'Goblin',
    });
    expect(result?.imageRel).toBe('images/enemies/goblin_studio.png');
  });

  it('keeps a hand-made animation file and writes a _studio sibling', async () => {
    installApi({ existingAnimation: 'image=images/enemies/other.png\n[stance]\n' });
    const result = await saveSpriteSheetAssets({
      projectPath: '/proj', kind: 'enemy', sourcePath: '/tmp/goblin.png', spec, baseName: 'Goblin',
    });
    expect(result?.animationRel).toBe('animations/enemies/goblin_studio.txt');
  });

  it('does not overwrite a hand-made animation whose image line happens to match', async () => {
    installApi({
      existingAnimation: 'image=images/enemies/goblin.png\n[stance]\nframes=1\nduration=100ms\ntype=looped\n',
    });
    const result = await saveSpriteSheetAssets({
      projectPath: '/proj', kind: 'enemy', sourcePath: '/tmp/goblin.png', spec, baseName: 'Goblin',
    });
    expect(result?.animationRel).toBe('animations/enemies/goblin_studio.txt');
  });

  it('returns null when the image cannot be written', async () => {
    installApi({ failImage: true });
    await expect(saveSpriteSheetAssets({
      projectPath: '/proj', kind: 'enemy', sourcePath: '/tmp/goblin.png', spec, baseName: 'Goblin',
    })).resolves.toBeNull();
  });

  it('copies a portrait into images/portraits', async () => {
    const writes = installApi();
    const rel = await savePortraitAsset('/proj', '/tmp/hero.png');
    expect(rel).toBe('images/portraits/hero.png');
    expect(writes.some((w) => w.path === '/proj/images/portraits/hero.png')).toBe(true);
  });
});
