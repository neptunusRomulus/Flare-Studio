import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test, expect } from '@playwright/test';
import { launchElectronApp, stopViteServer, getAppWindow } from '../electron-utils';

test.setTimeout(120_000);

test('left-clicking a placed NPC opens its instance menu', async () => {
  const projectRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'playwright-context-menu-'));
  const projectName = `Context Menu ${Date.now()}`;
  const projectPath = path.join(projectRoot, projectName);
  const mapFileName = `${projectName}.json`;
  fs.mkdirSync(projectPath, { recursive: true });
  fs.writeFileSync(path.join(projectPath, 'settings.txt'), 'description=test\ngame=flare-game\nversion=1.14\nengine_version_min=1.13.01\n');
  fs.writeFileSync(path.join(projectPath, mapFileName), JSON.stringify({
    name: projectName,
    width: 16,
    height: 16,
    tileSize: 16,
    layers: [
      { id: 1, name: 'Ground', type: 'background', data: Array(16 * 16).fill(0), visible: true },
      { id: 2, name: 'NPC', type: 'npc', data: Array(16 * 16).fill(0), visible: true },
    ],
    tilesets: [],
    version: '1.0',
  }, null, 2));

  const { app, viteProcess } = await launchElectronApp();
  try {
    await app.evaluate(async ({ dialog }, selectedPath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selectedPath] });
    }, projectPath);
    const window = await getAppWindow(app);
    await window.waitForLoadState('domcontentloaded');
    await window.waitForLoadState('load');

    await expect(window.getByRole('button', { name: /Open Existing Project/i })).toBeVisible({ timeout: 15_000 });
    await window.getByRole('button', { name: /Open Existing Project/i }).click();
    await expect(window.locator('canvas').first()).toBeVisible({ timeout: 15_000 });

    const showSidebarButton = window.getByRole('button', { name: /Show sidebar/i });
    if (await showSidebarButton.count() > 0) await showSidebarButton.click();
    const npcLayer = window.locator('aside[aria-label="Sidebar"] [aria-label="NPC"]').first();
    await expect(npcLayer).toBeVisible({ timeout: 15_000 });
    await npcLayer.click();

    await window.getByRole('button', { name: 'Add NPC' }).click();
    const nameInput = window.getByLabel('New NPC name');
    await expect(nameInput).toBeVisible({ timeout: 15_000 });
    await nameInput.fill('Right Click NPC');
    await window.getByRole('button', { name: 'Create NPC' }).click();
    await expect(nameInput).toHaveCount(0, { timeout: 15_000 });

    const npcEntry = window.locator('div.w-full.box-border.rounded-md', { hasText: 'Right Click NPC' }).first();
    await expect(npcEntry).toBeVisible({ timeout: 15_000 });
    const canvas = window.locator('canvas').first();
    await npcEntry.dragTo(canvas, { force: true });
    await expect(npcEntry).toHaveClass(/bg-background\/50/, { timeout: 15_000 });
    await window.keyboard.press('Control+s');
    await window.waitForTimeout(1_200);

    const box = await canvas.boundingBox();
    if (!box) throw new Error('Map canvas has no bounding box');
    const menu = window.getByRole('menu', { name: /NPC instance menu/i });

    // Right-click over an instance is inert, and must not open the editor.
    await window.mouse.click(box.x + box.width / 2, box.y + box.height / 2, { button: 'right' });
    await expect(menu).toHaveCount(0);
    await expect(window.getByText('NPC Instance', { exact: true })).toHaveCount(0);

    // Left-click opens the menu; it must not open the editor directly.
    await window.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await expect(menu).toBeVisible({ timeout: 5_000 });
    await expect(window.getByText('NPC Instance', { exact: true })).toHaveCount(0);
    await expect(menu.getByRole('menuitem', { name: 'Edit instance' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Clone on this map' })).toBeVisible();
    await expect(menu.getByRole('menuitem', { name: 'Remove placement' })).toBeVisible();

    // The explicit Edit instance item still opens the inspector.
    await menu.getByRole('menuitem', { name: 'Edit instance' }).click();
    await expect(window.getByText('NPC Instance', { exact: true })).toBeVisible({ timeout: 5_000 });
  } finally {
    await app.close();
    await stopViteServer(viteProcess);
    fs.rmSync(projectRoot, { recursive: true, force: true });
  }
});
