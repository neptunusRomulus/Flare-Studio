import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MapObject } from '@/types';
import { slugFileName } from '@/adapters/flare/flareAdapter.cjs';
import {
  collectLivePresetInstances,
  presetInstancesFromMapProject,
  presetInstancesFromMapText,
  type PresetInstance,
} from '@/editor/presetUsage';
import { INSTANCES_CHANGED_EVENT } from '@/hooks/useNpcInstances';

type Params = {
  projectPath?: string | null;
  /** Current map name: its live objects are used instead of the saved file. */
  currentMapName?: string;
  /** Current map objects (the editor's live objects); unplaced ones are ignored. */
  objects?: MapObject[];
  /** Restrict the result to these kinds; omit for all of npc/enemy/event. */
  kinds?: Array<'npc' | 'enemy' | 'event'>;
};

/** Scans are per project; the map currently open in the editor stays live. */
const scanCache = new Map<string, PresetInstance[]>();

export default function usePresetInstances({
  projectPath,
  currentMapName = '',
  objects = [],
  kinds,
}: Params) {
  const [remote, setRemote] = useState<PresetInstance[]>([]);
  const [loading, setLoading] = useState(false);
  const [scanTick, setScanTick] = useState(0);
  const scanId = useRef(0);

  useEffect(() => {
    const api = typeof window !== 'undefined' ? window.electronAPI : undefined;
    if (!projectPath || !api?.listMaps || !api?.readFile) {
      setRemote([]);
      setLoading(false);
      return;
    }

    const cached = scanCache.get(projectPath);
    if (cached) {
      setRemote(cached);
      setLoading(false);
      return;
    }

    const id = ++scanId.current;
    let cancelled = false;
    setLoading(true);

    const scan = async () => {
      const collected: PresetInstance[] = [];
      try {
        const maps = await api.listMaps!(projectPath);
        for (const file of maps) {
          if (cancelled) return;
          try {
            if (/\.json$/i.test(file)) {
              const text = await api.readFile!(`${projectPath.replace(/\\/g, '/')}/${file}`);
              if (text) collected.push(...presetInstancesFromMapProject(text, file));
            } else if (/\.txt$/i.test(file) && api.readMapFile) {
              const text = await api.readMapFile(projectPath, file);
              if (text) collected.push(...presetInstancesFromMapText(text, file));
            }
          } catch {
            // A map Studio cannot read simply contributes no instances.
          }
          // Yield between maps so a large project does not block the UI while scanning.
          await new Promise((resolve) => setTimeout(resolve, 0));
        }
      } catch {
        // Listing failed; keep whatever was collected.
      }
      if (cancelled || id !== scanId.current) return;
      scanCache.set(projectPath, collected);
      setRemote(collected);
      setLoading(false);
    };

    void scan();
    return () => { cancelled = true; };
  }, [projectPath, scanTick]);

  const localInstances = useMemo(() => {
    if (!objects.length) return [] as PresetInstance[];
    return collectLivePresetInstances(currentMapName, objects as unknown as Array<Record<string, unknown>>);
  }, [objects, currentMapName]);

  const instances = useMemo(() => {
    const currentKey = currentMapName.trim() ? slugFileName(currentMapName) : '';
    // The saved copy of the open map is stale: its live objects above are the truth.
    const otherMaps = currentKey
      ? remote.filter((instance) => {
          const titleKey = slugFileName(instance.mapTitle);
          const fileKey = slugFileName(instance.mapFile.replace(/\.(json|txt)$/i, ''));
          return titleKey !== currentKey && fileKey !== currentKey;
        })
      : remote;
    const merged = [...otherMaps, ...localInstances];
    return kinds ? merged.filter((instance) => kinds.includes(instance.kind)) : merged;
  }, [remote, localInstances, currentMapName, kinds]);

  /** Re-read every project map (used after a write that changes placements). */
  const refresh = useCallback(() => {
    if (projectPath) scanCache.delete(projectPath);
    setScanTick((tick) => tick + 1);
  }, [projectPath]);

  useEffect(() => {
    const onChanged = (event: Event) => {
      const detail = (event as CustomEvent<{ projectPath?: string }>).detail;
      if (!detail?.projectPath || detail.projectPath === projectPath) refresh();
    };
    window.addEventListener(INSTANCES_CHANGED_EVENT, onChanged);
    return () => window.removeEventListener(INSTANCES_CHANGED_EVENT, onChanged);
  }, [projectPath, refresh]);

  return { instances, loading, refresh };
}
