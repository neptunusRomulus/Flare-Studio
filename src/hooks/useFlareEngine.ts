import { useCallback, useEffect, useRef, useState } from 'react';
import { FLARE_PATH_EVENT, getStoredFlarePath, setStoredFlarePath } from '@/flare/flarePathStore';

export type FlareLaunchMode = 'current-map' | 'new-game' | 'main-menu';

interface UseFlareEngineArgs {
  currentProjectPath?: string | null;
  mapName?: string | null;
  onBeforeLaunch?: () => Promise<void>;
}

export default function useFlareEngine({ currentProjectPath, mapName, onBeforeLaunch }: UseFlareEngineArgs) {
  const [isRunning, setIsRunning] = useState(false);
  const [lastError, setLastError] = useState<string | null>(null);
  const [flarePath, setFlarePath] = useState<string | null>(getStoredFlarePath);
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const exitHandlerRef = useRef<(() => void) | null>(null);

  // The Welcome screen installer (or another window) can change the saved path.
  useEffect(() => {
    const sync = () => setFlarePath(getStoredFlarePath());
    window.addEventListener(FLARE_PATH_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(FLARE_PATH_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  // Listen for the exit event from main process
  useEffect(() => {
    const api = (window as unknown as { electronAPI?: { onFlareEngineExited?: (cb: (payload?: { error?: string }) => void) => void } }).electronAPI;
    if (api?.onFlareEngineExited) {
      api.onFlareEngineExited((payload) => {
        setIsRunning(false);
        if (payload?.error) setLastError(payload.error);
        // Run any registered exit handler (restore the playtest save and misc.txt)
        if (exitHandlerRef.current) {
          exitHandlerRef.current();
          exitHandlerRef.current = null;
        }
      });
    }
    const poll = pollRef.current;
    return () => {
      if (poll) clearInterval(poll);
    };
  }, []);

  // Prompt user to pick the engine folder or flare.exe via a native dialog.
  // The main process resolves the selection and reports why it was refused.
  const promptSelectFlareExe = useCallback(
    async (): Promise<{ path: string | null; error: string | null }> => {
      const api = (window as unknown as { electronAPI?: typeof window.electronAPI }).electronAPI;
      if (!api?.selectFlareExe) return { path: null, error: null };
      let selection: { path: string | null; error?: string } | null = null;
      try {
        selection = await api.selectFlareExe();
      } catch {
        return { path: null, error: 'Could not open the Flare location picker.' };
      }
      if (selection?.path) {
        setFlarePath(selection.path);
        setStoredFlarePath(selection.path);
      }
      return { path: selection?.path ?? null, error: selection?.error ?? null };
    },
    []
  );

  // Allow re-configuring the path from the UI (e.g. "Set Flare Location..." menu item)
  const configureFlarePath = useCallback(async () => {
    setLastError(null);
    const selection = await promptSelectFlareExe();
    if (selection.error) setLastError(selection.error);
    return selection.path;
  }, [promptSelectFlareExe]);

  const launch = useCallback(async (mode: FlareLaunchMode, launchOpts?: { mapName?: string }) => {
    const api = (window as unknown as { electronAPI?: typeof window.electronAPI }).electronAPI;
    if (!api?.launchFlareEngine) {
      setLastError('Flare engine launcher not available (not running in Electron)');
      return;
    }

    setLastError(null);

    // If flarePath is not set, prompt user to pick it now
    let activeFlarePath = flarePath || getStoredFlarePath();
    if (!activeFlarePath) {
      const selection = await promptSelectFlareExe();
      activeFlarePath = selection.path;
      if (!activeFlarePath) {
        setLastError(selection.error || 'No Flare engine selected.');
        return;
      }
    }

    // Auto-save before launching
    if (onBeforeLaunch) {
      try {
        await onBeforeLaunch();
      } catch (err) {
        console.warn('[FlareEngine] Pre-launch save failed:', err);
      }
    }

    // data-path is the directory that contains the executable (mods/ lives there).
    // A legacy stored folder is kept as-is; the main process confirms with stat.
    // The main process resolves the stored path itself (folder or executable).
    const options: {
      flarePath: string;
      projectPath?: string;
      mods?: string[];
      loadSlot?: string;
    } = {
      flarePath: activeFlarePath,
    };

    if (currentProjectPath) {
      options.projectPath = currentProjectPath;
      const normalized = currentProjectPath.replace(/\\/g, '/').replace(/\/$/, '');
      const modName = normalized.split('/').pop() || '';

      if (api.ensureFlareModLink) {
        const linkResult = await api.ensureFlareModLink({
          flarePath: activeFlarePath,
          projectPath: currentProjectPath,
        });
        if (!linkResult.success) {
          setLastError(linkResult.error || 'Failed to link project into the Flare mods folder');
          return;
        }
        if (linkResult.missingMods && linkResult.missingMods.length > 0) {
          setLastError(
            `Missing Flare mods: ${linkResult.missingMods.join(', ')}. Install them where Flare looks for mods, or remove them from settings.txt requires=.`
          );
          return;
        }
        options.mods = linkResult.mods && linkResult.mods.length > 0 ? linkResult.mods : [modName];
      } else if (modName) {
        options.mods = [modName];
      }

      // current-map and new-game skip the title screen via a temporary test save.
      if ((mode === 'current-map' || mode === 'new-game') && api.prepareFlareQuickLaunch) {
        const prepResult = await api.prepareFlareQuickLaunch({
          flarePath: activeFlarePath,
          projectPath: currentProjectPath,
          mapName: launchOpts?.mapName || mapName || '',
          mode,
        });
        if (!prepResult.success) {
          setLastError(prepResult.error || 'Failed to prepare quick-launch files');
          return;
        }
        if (prepResult.mods && prepResult.mods.length > 0) {
          options.mods = prepResult.mods;
        }
        const slot = prepResult.loadSlot ?? prepResult.slotNum;
        if (slot != null) {
          options.loadSlot = String(slot);
          console.log(`[FlareEngine] Quick-launch prepared: load-slot ${slot}`);
        }
      }
    }

    try {
      const result = await api.launchFlareEngine(options);
      if (result.success) {
        setIsRunning(true);

        // When Flare exits, restore the original spawn.txt from backup
        if ((mode === 'current-map' || mode === 'new-game') && currentProjectPath && api.restoreSpawnBackup) {
          const restoreOnExit = () => {
            api.restoreSpawnBackup!({ projectPath: currentProjectPath! }).catch((err: unknown) => {
              console.warn('[FlareEngine] Failed to restore spawn.txt backup:', err);
            });
          };
          // Set exit handler — will be called by the effect's onFlareEngineExited listener
          const originalHandler = exitHandlerRef.current;
          exitHandlerRef.current = () => {
            restoreOnExit();
            if (originalHandler) originalHandler();
          };
        }
      } else {
        setLastError(result.error || 'Failed to launch Flare engine');
      }
    } catch (err: unknown) {
      setLastError(err instanceof Error ? err.message : 'Unexpected error launching Flare');
    }
  }, [currentProjectPath, mapName, onBeforeLaunch, flarePath, promptSelectFlareExe]);

  return { launch, isRunning, lastError, flarePath, configureFlarePath };
}
