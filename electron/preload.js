const { contextBridge, ipcRenderer, webUtils } = require("electron");

// Ack every close request at once so main knows the renderer is alive.
// handled=false (no screen listening, e.g. welcome) lets main close directly.
// Only the latest handler runs, so a double-registered listener can't open two prompts.
let beforeCloseHandler = null;
let saveAndCloseHandler = null;
let beforeQuitHandler = null;
ipcRenderer.on("before-close", () => {
  ipcRenderer.send("before-close-ack", !!beforeCloseHandler);
  if (beforeCloseHandler) beforeCloseHandler();
});
ipcRenderer.on("save-and-close", () => {
  if (saveAndCloseHandler) saveAndCloseHandler();
});
ipcRenderer.on("app-before-quit", () => {
  if (beforeQuitHandler) beforeQuitHandler();
});

// Expose protected methods that allow the renderer process to use
// the ipcRenderer without exposing the entire object
contextBridge.exposeInMainWorld("electronAPI", {
  getPathForFile: (file) => {
    try {
      return webUtils.getPathForFile(file) || null;
    } catch {
      return null;
    }
  },
  findTilesetDef: (imagePath, flarePath) => ipcRenderer.invoke("find-tileset-def", imagePath, flarePath),
  fileExists: (filePath) => ipcRenderer.invoke("file-exists", filePath),
  minimize: () => ipcRenderer.send("window-minimize"),
  maximize: () => ipcRenderer.send("window-maximize"),
  close: () => ipcRenderer.send("window-close"),
  confirmClose: (decision) =>
    ipcRenderer.invoke("confirm-close", decision),
  onBeforeClose: (callback) => {
    beforeCloseHandler = typeof callback === "function" ? callback : null;
  },
  onSaveAndClose: (callback) => {
    saveAndCloseHandler = typeof callback === "function" ? callback : null;
  },
  closeAfterSave: () => ipcRenderer.send("close-after-save"),
  selectDirectory: () => ipcRenderer.invoke("select-directory"),
  selectTilesetFile: () => ipcRenderer.invoke("select-tileset-file"),
  selectProjectFile: (options) => ipcRenderer.invoke("select-project-file", options),
  importIntoProject: (options) => ipcRenderer.invoke("import-into-project", options),
  importIconFiles: (options) => ipcRenderer.invoke("import-icon-files", options),
  createMapProject: (config) =>
    ipcRenderer.invoke("create-map-project", config),
  createDefaultMenus: (projectPath) =>
    ipcRenderer.invoke("create-default-menus", projectPath),
  openMapProject: (projectPath, mapName) =>
    ipcRenderer.invoke("open-map-project", projectPath, mapName),
  saveMapProject: (projectPath, mapData) =>
    ipcRenderer.invoke("save-map-project", projectPath, mapData),
  deleteMap: (projectPath, mapName) =>
    ipcRenderer.invoke("delete-map", projectPath, mapName),
  saveExportFiles: (projectPath, projectName, mapTxt, tilesetDef, options) =>
    ipcRenderer.invoke(
      "save-export-files",
      projectPath,
      projectName,
      mapTxt,
      tilesetDef,
      options
    ),
  discoverTilesetImages: (projectPath) =>
    ipcRenderer.invoke("discover-tileset-images", projectPath),
  readFileAsDataURL: (filePath) =>
    ipcRenderer.invoke("read-file-dataurl", filePath),
  listMaps: (projectPath) => ipcRenderer.invoke("list-maps", projectPath),
  readMapFile: (projectPath, filename) =>
    ipcRenderer.invoke("read-map-file", projectPath, filename),
  updateSpawnFile: (projectPath, content) =>
    ipcRenderer.invoke("update-spawn-file", projectPath, content),
  readSpawnFile: (projectPath) =>
    ipcRenderer.invoke("read-spawn-file", projectPath),
  resolvePathRelative: (fromPath, toPath) =>
    ipcRenderer.invoke("resolve-path-relative", fromPath, toPath),
  getProjectThumbnail: (projectPath) =>
    ipcRenderer.invoke("get-project-thumbnail", projectPath),
  checkProjectExists: (projectPath) =>
    ipcRenderer.invoke("check-project-exists", projectPath),
  // Session management (per-project)
  readSession: (projectPath) => ipcRenderer.invoke("read-session", projectPath),
  writeSession: (projectPath, sessionData) =>
    ipcRenderer.invoke("write-session", projectPath, sessionData),
  saveCrashBackup: (projectPath, backupData) =>
    ipcRenderer.invoke("save-crash-backup", projectPath, backupData),
  readCrashBackup: (projectPath) =>
    ipcRenderer.invoke("read-crash-backup", projectPath),
  clearCrashBackup: (projectPath) =>
    ipcRenderer.invoke("clear-crash-backup", projectPath),
  // NPC file management
  createNpcFile: (projectPath, npcData) =>
    ipcRenderer.invoke("create-npc-file", projectPath, npcData),
  writeNpcFile: (projectPath, filename, content) =>
    ipcRenderer.invoke("write-npc-file", projectPath, filename, content),
  // Item file management
  createItemFile: (projectPath, itemData) =>
    ipcRenderer.invoke("create-item-file", projectPath, itemData),
  getItemCategories: (projectPath) =>
    ipcRenderer.invoke("get-item-categories", projectPath),
  createItemCategory: (projectPath, categoryName) =>
    ipcRenderer.invoke("create-item-category", projectPath, categoryName),
  ensureItemsFolders: (projectPath) =>
    ipcRenderer.invoke("ensure-items-folders", projectPath),
  getNextItemId: (projectPath) =>
    ipcRenderer.invoke("get-next-item-id", projectPath),
  listItems: (projectPath) => ipcRenderer.invoke("list-items", projectPath),
  readFile: (filePath) => ipcRenderer.invoke("read-file", filePath),
  getFileStats: (filePath) => ipcRenderer.invoke("get-file-stats", filePath),
  readItemFile: (filePath) => ipcRenderer.invoke("read-item-file", filePath),
  writeItemFile: (filePath, itemData) =>
    ipcRenderer.invoke("write-item-file", filePath, itemData),
  deleteItemFile: (filePath) =>
    ipcRenderer.invoke("delete-item-file", filePath),
  createFolderIfNotExists: (folderPath) =>
    ipcRenderer.invoke("create-folder-if-not-exists", folderPath),
  writeFile: (filePath, content) =>
    ipcRenderer.invoke("write-file", filePath, content),
  writeFileFromDataURL: (filePath, dataUrl) =>
    ipcRenderer.invoke("write-file-dataurl", filePath, dataUrl),
  deleteProjectFile: (filePath) =>
    ipcRenderer.invoke("delete-project-file", filePath),
  renameProjectFile: (fromPath, toPath) =>
    ipcRenderer.invoke("rename-project-file", fromPath, toPath),
  readDir: (dirPath) => ipcRenderer.invoke("read-dir", dirPath),
  getProjectFolder: () => ipcRenderer.invoke("get-project-folder"),
  // Menu event listeners
  onMenuNewMap: (callback) =>
    ipcRenderer.on("menu-new-map", (_e) => callback && callback()),
  onMenuOpenMap: (callback) =>
    ipcRenderer.on("menu-open-map", (_e) => callback && callback()),
  onMenuSaveMap: (callback) =>
    ipcRenderer.on("menu-save-map", (_e) => callback && callback()),
  onMenuUndo: (callback) =>
    ipcRenderer.on("menu-undo", (_e) => callback && callback()),
  onMenuRedo: (callback) =>
    ipcRenderer.on("menu-redo", (_e) => callback && callback()),
  // Show folder in system file explorer
  showItemInFolder: (folderPath) =>
    ipcRenderer.invoke("show-item-in-folder", folderPath),
  // Restart the application
  restartApp: () => ipcRenderer.send("restart-app"),
  // Copy project to a new folder
  copyProject: (sourcePath, destPath) =>
    ipcRenderer.invoke("copy-project", sourcePath, destPath),
  // Graceful shutdown handlers
  onAppBeforeQuit: (callback) => {
    beforeQuitHandler = typeof callback === "function" ? callback : null;
  },
  appShutdownComplete: () =>
    ipcRenderer.send("app-shutdown-complete"),
  // Flare engine launcher
  selectFlareExe: () =>
    ipcRenderer.invoke("select-flare-exe"),
  ensureFlareModLink: (options) =>
    ipcRenderer.invoke("ensure-flare-mod-link", options),
  prepareFlareQuickLaunch: (options) =>
    ipcRenderer.invoke("prepare-flare-quick-launch", options),
  writeFlareTestSave: (options) =>
    ipcRenderer.invoke("write-flare-test-save", options),
  restoreSpawnBackup: (options) =>
    ipcRenderer.invoke("restore-spawn-backup", options),
  launchFlareEngine: (options) =>
    ipcRenderer.invoke("launch-flare-engine", options),
  isFlareRunning: () =>
    ipcRenderer.invoke("is-flare-running"),
  installFlare: (variant) => ipcRenderer.invoke("install-flare", variant),
  cancelInstallFlare: (variant) => ipcRenderer.invoke("cancel-install-flare", variant),
  onInstallFlareProgress: (callback) => {
    const listener = (_event, payload) => callback && callback(payload);
    ipcRenderer.on("install-flare-progress", listener);
    return () => ipcRenderer.removeListener("install-flare-progress", listener);
  },
  listTemplateTilesets: (flarePath) => ipcRenderer.invoke("list-template-tilesets", flarePath),
  listTemplateActors: (flarePath) => ipcRenderer.invoke("list-template-actors", flarePath),
  listProjectAssetRoots: (projectPath, flarePath) => ipcRenderer.invoke("project-asset-roots", projectPath, flarePath),
  openExternal: (url) => ipcRenderer.invoke("open-external", url),
  onFlareEngineExited: (callback) =>
    ipcRenderer.on("flare-engine-exited", (_event, payload) => callback && callback(payload)),
  getDisplaySettings: () => ipcRenderer.invoke("get-display-settings"),
  setDisplaySettings: (settings) => ipcRenderer.invoke("set-display-settings", settings),
  setZoomFactor: (factor) => ipcRenderer.invoke("set-zoom-factor", factor),
  onInterfaceScaleMenu: (callback) => {
    const listener = (_event, kind) => callback && callback(kind);
    ipcRenderer.on("interface-scale", listener);
    return () => ipcRenderer.removeListener("interface-scale", listener);
  },
});
