import { useCallback, useState, useRef, useEffect } from 'react';
import type { MapObject, FlareNPC } from '@/types';
import type { TileMapEditor } from '@/editor/TileMapEditor';
import { buildSpawnContent, computeIntermapTarget, STARTING_MAP_INVALID_NAMES } from '@/editor/mapSpawnUtils';
import { legacyMapFileName, slugFileName } from '../adapters/flare/flareAdapter.cjs';
import { npcFileUpdate, npcFileContent, npcFileBase } from '@/utils/npcFileUpdate';
import { writeEnemyDefinition } from '@/utils/enemyFileWrite';
import { askConfirm } from '@/components/ui/inline-confirm';

type ProjectIOOptions = {
  editor: TileMapEditor | null;
  currentProjectPath: string | null;
  mapName: string;
  startingMapIntermap: string | null;
  mapObjects: MapObject[];
  buildConstantStockString: (items: Record<number, number>) => string;
  toast: (opts: { title: string; description: string; variant?: 'destructive' }) => void;
  // Callbacks from App for map handling
  handleManualSave?: () => Promise<void>;
  updateLayersList?: () => void;
  syncMapObjects?: () => void;
  setMapInitialized?: (v: boolean) => void;
  setMapName?: (n: string) => void;
};

const useProjectIO = ({
  editor,
  currentProjectPath,
  mapName,
  startingMapIntermap,
  mapObjects,
  buildConstantStockString,
  toast,
  handleManualSave,
  updateLayersList,
  syncMapObjects,
  setMapInitialized,
  setMapName
}: ProjectIOOptions) => {
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [showExportSuccess, setShowExportSuccess] = useState(false);
  const [showOverwriteDialog, setShowOverwriteDialog] = useState(false);
  const [pendingExport, setPendingExport] = useState<null | (() => void)>(null);
  // The overwrite retry runs performExport again from inside performExport. Go through a ref: a
  // self-reference in the callback body makes React Compiler think the variable is used before its
  // declaration (react-hooks/immutability). The ref is filled in an effect right after it is created.
  const performExportRef = useRef<null | ((_options: { silent?: boolean; forceOverwrite?: boolean }) => Promise<boolean>)>(null);

  const checkExportFilesExist = useCallback(async (targetMapName: string) => {
    if (!window.electronAPI?.resolvePathRelative || !currentProjectPath) return false;
    const names = Array.from(new Set([slugFileName(targetMapName), legacyMapFileName(targetMapName)]));
    try {
      for (const sanitizedMapName of names) {
        const mapFilePath = `${currentProjectPath}/maps/${sanitizedMapName}.txt`;
        const tilesetFilePath = `${currentProjectPath}/tilesetdefs/tileset_${sanitizedMapName}.txt`;
        const mapExists = await window.electronAPI.fileExists?.(mapFilePath);
        const tilesetExists = await window.electronAPI.fileExists?.(tilesetFilePath);
        if (mapExists || tilesetExists) return true;
      }
      return false;
    } catch {
      return false;
    }
  }, [currentProjectPath]);

  const performExport = useCallback(async ({ silent = false, forceOverwrite = false }: { silent?: boolean, forceOverwrite?: boolean } = {}) => {
    if (!editor || !currentProjectPath) {
      toast({
        title: 'Export Failed',
        description: 'No project loaded or editor not initialized.',
        variant: 'destructive',
      });
      return false;
    }
    const trimmedName = mapName.trim();
    if (!trimmedName || STARTING_MAP_INVALID_NAMES.has(trimmedName.toLowerCase())) {
      if (!silent) {
        toast({
          title: 'Export Skipped',
          description: 'Please create and name your map before exporting.',
          variant: 'destructive',
        });
      }
      return false;
    }

    if (!startingMapIntermap) {
      if (!silent) {
        toast({
          title: 'Export Failed',
          description: 'No starting map selected.',
          variant: 'destructive',
        });
      }
      return false;
    }

    if (!silent) {
      setIsExporting(true);
      setExportProgress(0);
    }

    // Build spawn.txt content with hero coordinates.
    // If the currently loaded map IS the starting map, use its live hero position.
    // Otherwise, read the existing spawn.txt (which was written with correct coords
    // by writeSpawnFile) to preserve the hero position.
    let spawnContent: string;
    const currentIntermapTarget = computeIntermapTarget(true, mapName);
    const isCurrentMapStarting = Boolean(
      currentIntermapTarget && startingMapIntermap && currentIntermapTarget === startingMapIntermap
    );
    if (isCurrentMapStarting && editor) {
      const heroPos = (editor as unknown as { getHeroPosition?: () => { x: number; y: number } }).getHeroPosition?.();
      spawnContent = buildSpawnContent(startingMapIntermap, heroPos);
    } else if (currentProjectPath && window.electronAPI?.readSpawnFile) {
      const existingSpawn = await window.electronAPI.readSpawnFile(currentProjectPath);
      spawnContent = existingSpawn ?? buildSpawnContent(startingMapIntermap);
    } else {
      spawnContent = buildSpawnContent(startingMapIntermap);
    }

    const tilesetExportInfo = editor.getTilesetExportInfo();
    let pathOverrides: Record<string, string> | undefined;
    if (tilesetExportInfo.length > 0) {
      const overrides: Record<string, string> = {};
      for (const info of tilesetExportInfo) {
        const keys = [info.id];
        if (info.sourcePath) keys.push(info.sourcePath);
        if (info.fileName) keys.push(info.fileName);
        let candidate = info.sourcePath ?? null;
        if (currentProjectPath && info.sourcePath && window.electronAPI?.resolvePathRelative) {
          try {
            const relative = await window.electronAPI.resolvePathRelative(currentProjectPath, info.sourcePath);
            if (relative && relative.trim()) {
              candidate = relative;
            }
          } catch (error) {
            console.warn('Failed to resolve tileset path relative to project:', error);
          }
        }
        if (!candidate && info.fileName) {
          candidate = info.fileName;
        }
        if (candidate) {
          const normalized = candidate.replace(/\\/g, '/');
          for (const key of keys) {
            if (key) {
              overrides[key] = normalized;
            }
          }
        }
      }
      if (Object.keys(overrides).length > 0) {
        pathOverrides = overrides;
      }
    }

    try {
      if (!forceOverwrite && !silent) {
        const exists = await checkExportFilesExist(mapName);
        if (exists) {
          setPendingExport(() => () => {
            void performExportRef.current?.({ silent, forceOverwrite: true });
          });
          setShowOverwriteDialog(true);
          return false;
        }
      }
      if (!silent) {
        setExportProgress(25);
      }

      const mapTxt = editor.generateFlareMapTxt({ pathOverrides, mapName });

      if (!silent) {
        setExportProgress(50);
      }

      const tilesetDef = editor.generateFlareTilesetDef({ pathOverrides });

      if (!silent) {
        setExportProgress(75);
      }

      if (window.electronAPI?.saveExportFiles) {
        const tilesetImages: Record<string, string> = {};
        type MaybeTilesetEntry = { fileName?: string; image?: HTMLImageElement | null };
        try {
          const exportInfo = editor.getTilesetExportInfo();
          for (const info of exportInfo) {
            let matchedEntry: MaybeTilesetEntry | undefined;
            if (editor['layerTilesets'] && typeof editor['layerTilesets'].forEach === 'function') {
              editor['layerTilesets'].forEach((val: unknown) => {
                const candidate = val as MaybeTilesetEntry | undefined;
                if (candidate?.fileName === info.fileName) {
                  matchedEntry = candidate;
                }
              });
            }
            let imgEl: HTMLImageElement | null = null;
            const entryImage = matchedEntry?.image ?? null;
            if (entryImage) {
              imgEl = entryImage;
            }
            if (!imgEl && editor['tilesetFileName'] === info.fileName) {
              const editorImage = editor['tilesetImage'] as HTMLImageElement | null | undefined;
              if (editorImage) {
                imgEl = editorImage;
              }
            }
            if (imgEl) {
              try {
                const dataUrl = editor['canvasToDataURL'](imgEl);
                tilesetImages[info.fileName] = dataUrl;
              } catch (imgErr) {
                console.warn('Failed to serialize tileset image', info.fileName, imgErr);
              }
            }
          }
        } catch (err) {
          console.warn('Failed to collect tileset images for export:', err);
        }

        const npcFiles: Array<{ filename: string; content: string }> = [];
        try {
          const npcObjects = mapObjects.filter(obj => obj.type === 'npc');
          for (const npc of npcObjects) {
            const npcName = npc.name || `npc_${npc.id}`;
            const sanitizedName = slugFileName(npcName);
            const asText = (value: string | string[] | undefined): string | undefined =>
              Array.isArray(value) ? value[0] : value;

            const filename = `${sanitizedName}.txt`;
            const talker = asText(npc.properties?.talker);
            const vendor = asText(npc.properties?.vendor);
            const questGiver = asText(npc.properties?.questGiver);
            const direction = asText(npc.properties?.direction);
            const dialogueTrees = asText(npc.properties?.dialogueTrees);
            const statusStock = asText(npc.properties?.status_stock_entries);

            const flareNpc: FlareNPC = {
              id: npc.id,
              x: npc.x,
              y: npc.y,
              filename: asText(npc.properties?.npcFilename) || `npcs/${sanitizedName}.txt`,
              name: npcName,
              talker: talker === 'true' || vendor === 'true' || questGiver === 'true',
              vendor: vendor === 'true',
              gfx: asText(npc.properties?.tilesetPath),
              portrait: asText(npc.properties?.portraitPath),
              constant_stock: asText(npc.properties?.constant_stock),
              random_stock: asText(npc.properties?.random_stock),
              random_stock_count: asText(npc.properties?.random_stock_count),
              vendor_requires_status: asText(npc.properties?.vendor_requires_status),
              vendor_requires_not_status: asText(npc.properties?.vendor_requires_not_status),
              direction: direction ? parseInt(direction, 10) as FlareNPC['direction'] : undefined,
              customProperties: {
                ...(dialogueTrees ? { dialogueTrees } : {}),
                ...(statusStock ? { status_stock_entries: statusStock } : {}),
              },
            };

            // Merge into the existing NPC file (keeps keys/sections/dialog order Studio doesn't model)
            const npcBase = npcFileBase(flareNpc.filename);
            let existingNpcText: string | null = null;
            try { existingNpcText = (await window.electronAPI?.readFile?.(`${currentProjectPath.replace(/\\/g, '/')}/npcs/${npcBase}`)) ?? null; } catch { /* new file */ }
            const gfx = flareNpc.gfx && !flareNpc.gfx.startsWith('data:') && !/^([a-z]:|\/)/i.test(flareNpc.gfx) ? flareNpc.gfx : undefined;
            const portrait = flareNpc.portrait && !flareNpc.portrait.startsWith('data:') && !/^([a-z]:|\/)/i.test(flareNpc.portrait) ? flareNpc.portrait : undefined;
            const content = npcFileContent(existingNpcText, npcFileUpdate(npcName, npc.properties as Record<string, unknown> | undefined, { animations: gfx, portrait }));
            void filename;
            npcFiles.push({ filename: npcBase, content });
          }
        } catch (npcErr) {
          console.warn('Failed to collect NPC files for export:', npcErr);
        }

        try {
          if (currentProjectPath) {
            for (const enemy of mapObjects.filter((obj) => obj.type === 'enemy')) {
              const wrote = await writeEnemyDefinition(currentProjectPath, enemy);
              if (!wrote) console.warn('Failed to write enemy file for', enemy.name || enemy.id);
            }
          }
        } catch (enemyErr) {
          console.warn('Failed to write enemy files for export:', enemyErr);
        }

        const result = await window.electronAPI.saveExportFiles(
          currentProjectPath,
          mapName,
          mapTxt,
          tilesetDef,
          {
            spawn: {
              enabled: true,
              content: spawnContent,
              filename: 'spawn.txt'
            },
            tilesetImages,
            npcFiles
          }
        );

        if (!result?.success) {
          const validationDetails = result?.validation?.fileResults
            ?.map((r) => `${r.filePath}: ${[...r.errors, ...r.warnings].join('; ')}`)
            .filter(Boolean)
            .join(' | ');
          throw new Error(result?.message || validationDetails || 'Failed to save export files');
        }

        if (!silent) {
          setExportProgress(100);
          setTimeout(() => {
            setShowExportSuccess(true);
          }, 1500);
        }
      } else {
        editor.exportFlareMap();
        console.warn('Spawn file creation skipped: Electron API unavailable.');
        if (!silent) {
          setExportProgress(100);
        }
      }

      return true;
    } catch (error) {
      console.error('Export failed:', error);
      toast({
        title: 'Export Failed',
        description: 'An error occurred while exporting the map.',
        variant: 'destructive',
      });
      return false;
    } finally {
      if (!silent) {
        setTimeout(() => {
          setIsExporting(false);
          setExportProgress(0);
        }, 1000);
      }
    }
  }, [editor, currentProjectPath, mapName, startingMapIntermap, toast, checkExportFilesExist, buildConstantStockString, mapObjects]);

  useEffect(() => {
    performExportRef.current = performExport;
  }, [performExport]);

  const handleExportMap = useCallback(async () => {
    await performExport();
  }, [performExport]);

  // Project maps state and helpers
  const [projectMaps, setProjectMaps] = useState<string[]>([]);

  const refreshProjectMaps = useCallback(async () => {
    if (!currentProjectPath || !window.electronAPI?.listMaps) {
      setProjectMaps([]);
      return;
    }
    try {
      const maps: string[] = await window.electronAPI.listMaps(currentProjectPath);
      setProjectMaps([...maps]);
    } catch (e) {
      console.warn('Failed to list maps:', e);
      setProjectMaps([]);
    }
  }, [currentProjectPath]);

  useEffect(() => {
    if (!currentProjectPath) {
      setProjectMaps([]);
      return;
    }
    void refreshProjectMaps();
  }, [currentProjectPath, refreshProjectMaps]);

  // Keep refs to external callbacks so we don't force consumers to create
  // new functions and cause unnecessary callback re-creations.
  const handleManualSaveRef = useRef<typeof handleManualSave | undefined>(undefined);
  const updateLayersListRef = useRef<typeof updateLayersList | undefined>(undefined);
  const syncMapObjectsRef = useRef<typeof syncMapObjects | undefined>(undefined);
  const setMapInitializedRef = useRef<typeof setMapInitialized | undefined>(undefined);
  const setMapNameRef = useRef<typeof setMapName | undefined>(undefined);

  // update refs when inputs change
  useEffect(() => { handleManualSaveRef.current = handleManualSave; }, [handleManualSave]);
  useEffect(() => { updateLayersListRef.current = updateLayersList; }, [updateLayersList]);
  useEffect(() => { syncMapObjectsRef.current = syncMapObjects; }, [syncMapObjects]);
  useEffect(() => { setMapInitializedRef.current = setMapInitialized; }, [setMapInitialized]);
  useEffect(() => { setMapNameRef.current = setMapName; }, [setMapName]);

  const handleOpenMapFromMapsFolder = useCallback(async (filename: string) => {
    if (!currentProjectPath) return;
    try {
      const shouldExport = await askConfirm('Export current map first?');
      if (shouldExport) {
        const exported = await performExport({ silent: true });
        if (!exported) {
          toast({ title: 'Export failed', description: 'Failed to export current map before opening a new one.', variant: 'destructive' });
          return;
        }
        if (typeof handleManualSaveRef.current === 'function') await handleManualSaveRef.current();
      }

      const content = await window.electronAPI.readMapFile(currentProjectPath, filename);
      if (!content) {
        toast({ title: 'Open failed', description: `Failed to read map file ${filename}`, variant: 'destructive' });
        return;
      }

      if (editor && typeof editor.loadFlareMapTxt === 'function') {
        editor.loadFlareMapTxt!(content);
        await editor.restoreImportedLayerTilesets?.(currentProjectPath);
        await editor.applyPresetRegistry?.(currentProjectPath);
        if (typeof editor.setMapName === 'function') editor.setMapName(filename.replace(/\.txt$/i, ''));
        updateLayersListRef.current?.();
        syncMapObjectsRef.current?.();
        setMapInitializedRef.current?.(true);
        setMapNameRef.current?.(filename.replace(/\.txt$/i, ''));
        toast({ title: 'Map opened', description: `Opened ${filename}` });
      } else {
        toast({ title: 'Map loaded (raw)', description: 'Map content loaded but no parser available in the editor. Implement loadFlareMapTxt to parse it.' });
      }
    } catch (e) {
      console.error('Open map error:', e);
      toast({ title: 'Open failed', description: 'An unexpected error occurred while opening the map.', variant: 'destructive' });
    }
  }, [currentProjectPath, editor, performExport, toast]);

  

  const handleOverwriteConfirm = useCallback(() => {
    setShowOverwriteDialog(false);
    if (pendingExport) {
      pendingExport();
      setPendingExport(null);
    }
  }, [pendingExport]);

  const handleOverwriteCancel = useCallback(() => {
    setShowOverwriteDialog(false);
    setPendingExport(null);
  }, []);

  return {
    isExporting,
    exportProgress,
    showExportSuccess,
    setShowExportSuccess,
    showOverwriteDialog,
    handleOverwriteConfirm,
    handleOverwriteCancel,
    performExport,
    handleExportMap
    ,
    projectMaps,
    refreshProjectMaps,
    handleOpenMapFromMapsFolder
  };
};

export default useProjectIO;
