/**
 * launch-flare-engine handler: a saved engine folder must resolve to the
 * binary inside it before anything is spawned.
 *
 * Loads electron/main.cjs with stubbed `electron` and `child_process` modules
 * so the handler runs in Vitest without launching Flare.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Module from 'node:module';
import { createRequire } from 'node:module';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const repoRoot = path.resolve(__dirname, '../..');

const ipcHandlers = new Map<string, (...args: unknown[]) => unknown>();
const spawnCalls: { command: string; args: string[]; options: Record<string, unknown> }[] = [];

let userDataDir = '';

class FakeChild {
  pid = 424242;
  stdout = { on: () => {} };
  stderr = { on: () => {} };
  unref() {}
  on() {
    return this;
  }
}

const electronMock = {
  app: {
    isPackaged: true,
    whenReady: () => new Promise(() => {}),
    on: () => electronMock.app,
    quit: () => {},
    relaunch: () => {},
    exit: () => {},
    getPath: () => userDataDir,
  },
  BrowserWindow: class BrowserWindow {
    static getAllWindows() {
      return [];
    }
  },
  Menu: {
    buildFromTemplate: () => ({}),
    setApplicationMenu: () => {},
  },
  dialog: {
    showMessageBox: async () => ({ response: 1 }),
    showOpenDialog: async () => ({ canceled: true, filePaths: [] }),
  },
  shell: { openExternal: async () => {} },
  screen: {
    getPrimaryDisplay: () => ({ workAreaSize: { width: 1920, height: 1080 } }),
  },
  ipcMain: {
    handle: (channel: string, fn: (...args: unknown[]) => unknown) => {
      ipcHandlers.set(channel, fn);
    },
    on: () => {},
  },
};

const childProcessMock = {
  // The launch handler must only be reached through a resolved executable.
  spawn: (command: string, args: string[], options: Record<string, unknown>) => {
    spawnCalls.push({ command, args, options });
    return new FakeChild();
  },
  execFile: () => {},
};

const originalLoad = (Module as unknown as { _load: (...args: unknown[]) => unknown })._load;

function invoke<T = unknown>(channel: string, ...args: unknown[]): Promise<T> {
  const fn = ipcHandlers.get(channel);
  if (!fn) throw new Error(`No ipcMain handler registered for "${channel}"`);
  return Promise.resolve(fn({}, ...args) as T);
}

beforeAll(() => {
  userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-launch-userdata-'));
  (Module as unknown as { _load: (...args: unknown[]) => unknown })._load = function patchedLoad(
    request: unknown,
    parent: unknown,
    isMain: unknown,
  ) {
    if (request === 'electron') return electronMock;
    if (request === 'child_process') return childProcessMock;
    return originalLoad.call(this, request, parent, isMain);
  };
  require(path.join(repoRoot, 'electron/main.cjs'));
});

afterAll(() => {
  (Module as unknown as { _load: (...args: unknown[]) => unknown })._load = originalLoad;
  if (userDataDir) fs.rmSync(userDataDir, { recursive: true, force: true });
});

describe('launch-flare-engine', () => {
  it('launches build/flare when the saved path is the engine folder', async () => {
    const checkout = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-launch-checkout-'));
    try {
      fs.mkdirSync(path.join(checkout, 'mods', 'default'), { recursive: true });
      const exe = path.join(checkout, 'build', 'flare');
      fs.mkdirSync(path.dirname(exe), { recursive: true });
      fs.writeFileSync(exe, '');

      const result = await invoke<{ success: boolean; error?: string }>('launch-flare-engine', {
        flarePath: checkout,
      });

      expect(result).toMatchObject({ success: true });
      expect(spawnCalls).toHaveLength(1);
      expect(spawnCalls[0].command).toBe(exe);
      expect(spawnCalls[0].options.cwd).toBe(checkout);
      expect(spawnCalls[0].args[0]).toBe(`--data-path=${checkout}`);
    } finally {
      fs.rmSync(checkout, { recursive: true, force: true });
    }
  });

  it('refuses a path that is not a Flare engine without spawning', async () => {
    const base = fs.mkdtempSync(path.join(os.tmpdir(), 'fs-launch-empty-'));
    try {
      const before = spawnCalls.length;
      const result = await invoke<{ success: boolean; error?: string }>('launch-flare-engine', {
        flarePath: path.join(base, 'nowhere'),
      });
      expect(result.success).toBe(false);
      expect(result.error).toMatch(/not found/i);
      expect(spawnCalls).toHaveLength(before);
    } finally {
      fs.rmSync(base, { recursive: true, force: true });
    }
  });
});
