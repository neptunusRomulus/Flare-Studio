import fs from 'fs';
import os from 'os';
import path from 'path';
import { test, expect } from '@playwright/test';
import { launchElectronApp, stopViteServer, getAppWindow } from './electron-utils';

test.setTimeout(60000);

test('item creation and item editing work from the items sidebar', async () => {
  const projectRoot = path.join(os.tmpdir(), 'PlaywrightItemEnemyTests');
  const projectName = `Playwright Item Test ${Date.now()}`;
  const projectPath = path.join(projectRoot, projectName);
  const mapFileName = `${projectName}.json`;

  if (!fs.existsSync(projectPath)) {
    fs.mkdirSync(projectPath, { recursive: true });
  }

  fs.writeFileSync(
    path.join(projectPath, 'settings.txt'),
    'description=Playwright item flow test\ngame=flare-game\nversion=1.14\nengine_version_min=1.13.01\n',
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
        name: 'Items',
        type: 'items',
        data: Array(16 * 16).fill(0),
        visible: true,
      },
      {
        id: 3,
        name: 'NPC',
        type: 'npc',
        data: Array(16 * 16).fill(0),
        visible: true,
      },
      {
        id: 4,
        name: 'Enemy',
        type: 'enemy',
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

    // A leftover crash backup can pop the recovery modal mid-test; dismiss it so it never blocks clicks.
    await window.evaluate(() => {
      const timer = window.setInterval(() => {
        const discard = Array.from(document.querySelectorAll('button'))
          .find((button) => button.textContent?.trim() === 'Discard');
        if (discard) (discard as HTMLButtonElement).click();
      }, 400);
      (window as unknown as { __recoveryTimer?: number }).__recoveryTimer = timer;
    });

    const showSidebarButton = window.getByRole('button', { name: /Show sidebar/i });
    if (await showSidebarButton.count() > 0) {
      await showSidebarButton.click();
    }

    const itemsLayer = window.locator('aside[aria-label="Sidebar"] [aria-label="Items"]').first();
    await expect(itemsLayer).toBeVisible({ timeout: 15000 });
    await itemsLayer.click();

    const addItemButton = window.getByRole('button', { name: 'Add Item' });
    await expect(addItemButton).toBeVisible({ timeout: 15000 });
    await addItemButton.click();

    await expect(window.getByRole('heading', { name: /Add Item/i })).toBeVisible({ timeout: 15000 });
    const itemNameInput = window.getByPlaceholder('ex. Iron Helmet').first();
    await expect(itemNameInput).toBeVisible({ timeout: 15000 });
    await itemNameInput.fill('Test Item');

    const saveItemButton = window.getByRole('button', { name: 'Save item' });
    await expect(saveItemButton).toBeVisible({ timeout: 5000 });
    await saveItemButton.click();
    await expect(window.getByRole('heading', { name: /Add Item/i })).toHaveCount(0, { timeout: 15000 });

    const equipmentCategory = window.getByText('Equipment').first();
    await expect(equipmentCategory).toBeVisible({ timeout: 15000 });
    await equipmentCategory.click();

    const itemCard = window.getByText('Test Item').first();
    await expect(itemCard).toBeVisible({ timeout: 15000 });
    await itemCard.click();

    await expect(window.getByRole('heading', { name: /Edit Item:/i })).toBeVisible({ timeout: 15000 });
    const editNameInput = window.locator('div:has(label:text("Name")) input').first();
    await expect(editNameInput).toBeVisible({ timeout: 15000 });
    await editNameInput.fill('Test Item Edited');

    const editSaveButton = window.getByRole('button', { name: 'Save Item', exact: true });
    await expect(editSaveButton).toBeVisible({ timeout: 5000 });
    await editSaveButton.click();

    await expect.poll(async () => {
      return await window.evaluate(() => document.body.innerText.includes('Test Item Edited'));
    }, { timeout: 15000 }).toBe(true);
    // Flush pending edits so the close guard does not block teardown.
    await window.keyboard.press('Control+s');
    await window.waitForTimeout(1500);
  } finally {
    await electronApp.close();
    await stopViteServer(viteProcess);
  }
});

test('enemy creation and enemy editing work from the enemy sidebar', async () => {
  const projectRoot = path.join(os.tmpdir(), 'PlaywrightItemEnemyTests');
  const projectName = `Playwright Enemy Test ${Date.now()}`;
  const projectPath = path.join(projectRoot, projectName);
  const mapFileName = `${projectName}.json`;

  if (!fs.existsSync(projectPath)) {
    fs.mkdirSync(projectPath, { recursive: true });
  }

  fs.writeFileSync(
    path.join(projectPath, 'settings.txt'),
    'description=Playwright enemy flow test\ngame=flare-game\nversion=1.14\nengine_version_min=1.13.01\n',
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
        name: 'Enemy',
        type: 'enemy',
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

    const enemyLayer = window.locator('aside[aria-label="Sidebar"] [aria-label="Enemy"]').first();
    await expect(enemyLayer).toBeVisible({ timeout: 15000 });
    await enemyLayer.click();

    const addEnemyButton = window.getByRole('button', { name: 'Add Enemy' });
    await expect(addEnemyButton).toBeVisible({ timeout: 15000 });
    await addEnemyButton.click();

    // Same inline draft row as NPCs: name first, then edit the created enemy.
    const draftInput = window.getByLabel('New enemy name');
    await expect(draftInput).toBeVisible({ timeout: 15000 });
    await draftInput.fill('Test Enemy');

    const createEnemyButton = window.getByRole('button', { name: 'Create enemy' });
    await expect(createEnemyButton).toBeVisible({ timeout: 5000 });
    await createEnemyButton.click();
    await expect(draftInput).toHaveCount(0, { timeout: 15000 });

    const enemyCard = window.getByText('Test Enemy').first();
    await expect(enemyCard).toBeVisible({ timeout: 15000 });
    await enemyCard.click();

    const enemyNameInput = window.getByPlaceholder('Enemy name').first();
    await expect(enemyNameInput).toBeVisible({ timeout: 15000 });
    await enemyNameInput.fill('Test Enemy Edited');

    const editSaveButton = window.locator('button[title="Save"]').first();
    await expect(editSaveButton).toBeVisible({ timeout: 5000 });
    await editSaveButton.scrollIntoViewIfNeeded();
    await editSaveButton.evaluate((button) => (button as HTMLButtonElement).click());

    await expect.poll(async () => {
      return await window.evaluate(() => document.body.innerText.includes('Test Enemy Edited'));
    }, { timeout: 15000 }).toBe(true);

    // The whole enemy row is a map-placement drag source, like NPCs.
    const placedEnemy = window.locator('div.w-full.box-border.rounded-md', { hasText: 'Test Enemy Edited' }).first();
    const canvas = window.locator('canvas').first();
    await placedEnemy.dragTo(canvas, { force: true });
    await expect(placedEnemy).toHaveClass(/bg-background\/50/, { timeout: 15000 });
    // Flush pending edits so the close guard does not block teardown.
    await window.keyboard.press('Control+s');
    await window.waitForTimeout(1500);
  } finally {
    await electronApp.close();
    await stopViteServer(viteProcess);
  }
});
