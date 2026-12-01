import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { launchElectronApp, stopViteServer } from '../electron-utils';

// A tiny opaque PNG: one real pixel tile, so the template import succeeds without
// depending on a Flare install on the machine running the test.
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAEUlEQVR42mM4EWCDFTEMLQkAWbdVARfTRo8AAAAASUVORK5CYII=',
  'base64',
);

/** Minimal Flare data root: flare executable + fantasycore template tilesets. */
function makeFakeEngineRoot(): { root: string; flarePath: string } {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'flare-engine-'));
  fs.mkdirSync(path.join(root, 'mods', 'default'), { recursive: true });
  const tilesets = path.join(root, 'mods', 'fantasycore', 'images', 'tilesets');
  fs.mkdirSync(tilesets, { recursive: true });
  fs.writeFileSync(path.join(tilesets, 'tileset_grassland.png'), TINY_PNG);
  const flarePath = path.join(root, 'flare');
  fs.writeFileSync(flarePath, '');
  return { root, flarePath };
}

/** Wait for the welcome screen; the window navigates once Electron loads the app. */
async function waitForWelcome(app: ElectronApplication): Promise<Page> {
  const deadline = Date.now() + 45_000;
  while (Date.now() < deadline) {
    for (const candidate of app.windows()) {
      const text = await candidate.locator('body').innerText().catch(() => '');
      if (text.includes('Create New Project')) return candidate;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error('welcome screen did not appear');
}

test('starting from template and creating the first map never writes an untitled phantom map', async () => {
  test.setTimeout(240_000);
  const engine = makeFakeEngineRoot();
  const location = fs.mkdtempSync(path.join(os.tmpdir(), 'flare-project-'));
  const projectName = `phantom${Date.now()}`;
  const projectPath = path.join(location, projectName);
  const launched = await launchElectronApp();
  const app = launched.app;
  let window = await waitForWelcome(app);

  try {
    await window.evaluate((value) => localStorage.setItem('flarePath', value), engine.flarePath);
    await window.reload();
    await window.waitForLoadState('domcontentloaded');

    await window.getByRole('button', { name: /Create New Project/i }).click();
    await expect(window.getByRole('heading', { name: /Create a New Flare Project/i })).toBeVisible();

    await window.locator('input[placeholder="Enter map name"]').fill(projectName);
    // Native folder picker cannot be driven from the renderer; answer it from the main process.
    await app.evaluate(async ({ dialog }, dir) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [dir] });
    }, location);
    await window.locator('input[placeholder="Select folder for your project"] + button').click({ force: true });
    await expect(window.locator('input[placeholder="Select folder for your project"]')).toHaveValue(location);

    // The template option lights up once the fake engine's tilesets are listed.
    await expect(window.getByTestId('project-start-template')).toHaveAttribute('aria-checked', 'true', { timeout: 15_000 });
    await window.getByRole('button', { name: /Confirm/i }).click();

    await expect.poll(() => fs.existsSync(projectPath), { timeout: 60_000 }).toBe(true);
    // The success toast proves the template import ran on the blank pre-map editor.
    await expect(window.getByText('Template tilesets imported', { exact: true }).first()).toBeVisible({ timeout: 60_000 });

    // Tileset writes are fire-and-forget, so give them a moment to land, and stay on
    // the blank pre-map editor long enough for its auto-save (8 s) to record a draft:
    // that leftover draft is what Play/close used to export as untitled_map.
    await new Promise((resolve) => setTimeout(resolve, 9_500));
    const phantom = path.join(projectPath, 'untitled_map.json');
    expect(fs.existsSync(phantom), 'template import must not save the blank pre-map editor').toBe(false);
    expect(await window.evaluate((dir) => window.electronAPI.listMaps(dir), projectPath)).toEqual([]);

    // First real map creation must still save that map, and still must not write the phantom.
    const overlay = window.locator('div.absolute.inset-0').filter({ hasText: 'Create a map' }).last();
    await overlay.getByRole('button').click();
    await expect(window.getByRole('heading', { name: 'Create Map' })).toBeVisible();
    await window.getByPlaceholder('Enter map name').fill('field');
    await window.getByRole('button', { name: 'Create', exact: true }).click();

    await expect.poll(() => fs.existsSync(path.join(projectPath, 'field.json')), { timeout: 60_000 }).toBe(true);
    expect(fs.existsSync(phantom), 'first map creation must not write untitled_map.json').toBe(false);
    const maps = await window.evaluate((dir) => window.electronAPI.listMaps(dir), projectPath);
    expect(maps).toEqual(['field.json']);

    // Play Current Map runs saveAll before launching. The pre-map auto-save left an
    // "Untitled Map" draft behind; exporting it here is what used to create the phantom.
    // Answer the launch IPC so the test does not spawn an engine.
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('launch-flare-engine');
      ipcMain.handle('launch-flare-engine', () => ({ success: true }));
    });
    await window.getByRole('button', { name: 'Play Current Map' }).click();
    await new Promise((resolve) => setTimeout(resolve, 3_000));
    expect(fs.existsSync(path.join(projectPath, 'maps', 'untitled_map.txt'))).toBe(false);
    expect(fs.existsSync(path.join(projectPath, 'tilesetdefs', 'tileset_untitled_map.txt'))).toBe(false);
    expect(fs.existsSync(phantom)).toBe(false);
    expect(await window.evaluate((dir) => window.electronAPI.listMaps(dir), projectPath)).toEqual(['field.json']);
  } finally {
    await app.close();
    await stopViteServer(launched.viteProcess);
    fs.rmSync(engine.root, { recursive: true, force: true });
    fs.rmSync(location, { recursive: true, force: true });
  }
});
