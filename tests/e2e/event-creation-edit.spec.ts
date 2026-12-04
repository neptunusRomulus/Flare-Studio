import fs from 'fs';
import os from 'os';
import path from 'path';
import { test, expect } from '@playwright/test';
import { launchElectronApp, stopViteServer, getAppWindow } from './electron-utils';

test.setTimeout(60000);

test('event creation and opening work from the event sidebar', async () => {
  const projectRoot = path.join(os.tmpdir(), 'PlaywrightEventTests');
  const projectName = `Playwright Event Test ${Date.now()}`;
  const projectPath = path.join(projectRoot, projectName);
  const mapFileName = `${projectName}.json`;

  if (!fs.existsSync(projectPath)) {
    fs.mkdirSync(projectPath, { recursive: true });
  }

  fs.writeFileSync(
    path.join(projectPath, 'settings.txt'),
    'description=Playwright event flow test\ngame=flare-game\nversion=1.14\nengine_version_min=1.13.01\n',
    'utf8'
  );

  const mapData = {
    name: projectName,
    width: 16,
    height: 16,
    tileSize: 16,
    layers: [
      {
        id: 1,
        name: 'Ground',
        type: 'background',
        data: Array(16 * 16).fill(0),
        visible: true,
      },
      {
        id: 2,
        name: 'Event',
        type: 'event',
        data: Array(16 * 16).fill(0),
        visible: true,
      },
    ],
    tilesets: [],
    version: '1.0',
  };

  fs.writeFileSync(path.join(projectPath, mapFileName), JSON.stringify(mapData, null, 2), 'utf8');

  const { app: electronApp, viteProcess } = await launchElectronApp();

  try {
    await electronApp.evaluate(async ({ dialog }, selectedPath) => {
      dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selectedPath] });
    }, projectPath);

    const window = await getAppWindow(electronApp);
    await window.waitForLoadState('domcontentloaded');
    await window.waitForLoadState('load');

    await expect(window.getByRole('button', { name: /Open Existing Project/i })).toBeVisible({ timeout: 15000 });
    await window.getByRole('button', { name: /Open Existing Project/i }).click();
    await expect(window.locator('canvas').first()).toBeVisible({ timeout: 15000 });

    const showSidebarButton = window.getByRole('button', { name: /Show sidebar/i });
    if (await showSidebarButton.count() > 0) {
      await showSidebarButton.click();
    }

    const eventLayer = window.locator('aside[aria-label="Sidebar"] [aria-label="Event"]').first();
    await expect(eventLayer).toBeVisible({ timeout: 15000 });
    await eventLayer.click();

    const addEventButton = window.getByRole('button', { name: 'Add Event' });
    await expect(addEventButton).toBeVisible({ timeout: 15000 });
    await addEventButton.click();

    // Inline draft row: type the name, tick to create, then click the entry to edit it.
    const nameInput = window.getByLabel('New event name');
    await expect(nameInput).toBeVisible({ timeout: 15000 });
    await nameInput.fill('Test Event');

    const createButton = window.getByRole('button', { name: 'Create event' });
    await expect(createButton).toBeVisible({ timeout: 5000 });
    await createButton.click();
    await expect(nameInput).toHaveCount(0, { timeout: 15000 });

    const eventEntry = window.locator('div.w-full.box-border.rounded-md', { hasText: 'Test Event' }).first();
    await expect(eventEntry).toBeVisible({ timeout: 15000 });
    await eventEntry.click();

    // The reusable script opens in its own window, titled with the human name.
    await expect(window.locator('h3:has-text("Test Event")').first()).toBeVisible({ timeout: 15000 });
  } finally {
    await electronApp.close();
    await stopViteServer(viteProcess);
  }
});
