import { useCallback } from 'react';
import type { MapObject } from '@/types';
import type { EditorProjectData, TileMapEditor } from '@/editor/TileMapEditor';
import { toast } from '@/hooks/use-toast';
import { deleteMapNpcInstanceAction, nearestFreeTile } from '@/editor/mapNpcActions';
import { appendMapInstanceToText } from '@/editor/mapInstanceClone';
import { importMapText } from '@/adapters/flare/flareAdapter.cjs';
import { invalidateNpcInstances } from '@/hooks/useNpcInstances';
import { enemyPresetIdentity } from '@/editor/actorPresetIdentity';
import { newStudioInstanceId, readStudioInstanceMeta, studioInstanceEntries, writeStudioInstanceMeta } from '@/editor/studioInstanceIds';
import { ensurePresetId, presetPathForObject } from '@/editor/presetRegistry';
import { normalizeEventScriptPath } from '@/editor/eventScripts';

type Options = {
  editor: TileMapEditor | null;
  currentProjectPath: string | null;
  currentMapName: string;
  openMapNames?: string[];
  onEdit: (objectId: number) => void;
};

type TargetMapData = EditorProjectData & { width?: number; height?: number; objects?: MapObject[] };

const clamp = (value: number, max: number) => Math.max(0, Math.min(Math.max(0, max - 1), value));

function nearbyTile(source: MapObject, mapWidth: number, mapHeight: number) {
  if (source.x + 1 < mapWidth) return { x: source.x + 1, y: source.y };
  if (source.y + 1 < mapHeight) return { x: source.x, y: source.y + 1 };
  return { x: clamp(source.x - 1, mapWidth), y: source.y };
}

function occupiedTiles(objects: MapObject[], exceptId?: number, movingType?: string): Set<string> {
  const tiles = new Set<string>();
  // Events are triggers: they may share a tile with an actor or another event.
  if (movingType === 'event') return tiles;
  for (const object of objects) {
    if (object.id === exceptId || object.x < 0 || object.y < 0) continue;
    if (object.type === 'event') continue;
    tiles.add(`${object.x},${object.y}`);
  }
  return tiles;
}

function enemyIdentity(object: MapObject): string {
  return enemyPresetIdentity(object);
}

function cloneObject(source: MapObject, id: number, x: number, y: number): MapObject {
  return {
    ...source,
    id,
    x,
    y,
    studioId: newStudioInstanceId(),
    width: Math.max(1, source.width || 1),
    height: Math.max(1, source.height || 1),
    properties: { ...(source.properties || {}) },
  };
}

export function useMapInstanceActions({ editor, currentProjectPath, currentMapName, openMapNames = [], onEdit }: Options) {
  const cloneHere = useCallback((objectId: number) => {
    if (!editor) return;
    const objects = editor.getMapObjects();
    const source = objects.find((obj) => obj.id === objectId);
    if (!source || source.x < 0 || source.y < 0) return;
    const preferred = nearbyTile(source, editor.getMapWidth(), editor.getMapHeight());
    const tile = nearestFreeTile(preferred.x, preferred.y, occupiedTiles(objects, undefined, source.type), editor.getMapWidth(), editor.getMapHeight());
    if (!tile) {
      toast({ title: 'No free tile', description: 'There is no room next to this instance.', variant: 'destructive' });
      return;
    }
    const created = editor.addMapObject(source.type as 'npc' | 'enemy' | 'event', tile.x, tile.y, source.width || 1, source.height || 1);
    if (!created) return;
    const { id: _id, x: _x, y: _y, ...copy } = cloneObject(source, created.id, tile.x, tile.y);
    editor.updateMapObject(created.id, copy);
    toast({ title: 'Instance cloned', description: `Placed next to ${source.name || source.type}.` });
  }, [editor]);

  const deleteInstance = useCallback((objectId: number) => {
    if (!editor) return;
    const objects = editor.getMapObjects();
    const source = objects.find((obj) => obj.id === objectId);
    if (!source) return;
    if (source.type === 'npc') {
      const action = deleteMapNpcInstanceAction(objects, objectId);
      if (action === 'remove') editor.removeMapObject(objectId);
      else if (action === 'unplace') {
        editor.updateMapObject(objectId, { x: -1, y: -1 });
        toast({ title: 'Placement removed', description: 'The preset stays in the rail so you can place it again.' });
      }
      return;
    }
    if (source.type === 'enemy') {
      const identity = enemyIdentity(source);
      const shared = objects.some((obj) => obj.id !== objectId && obj.type === 'enemy' && enemyIdentity(obj) === identity);
      if (shared) editor.removeMapObject(objectId);
      else {
        editor.updateMapObject(objectId, { x: -1, y: -1 });
        toast({ title: 'Placement removed', description: 'The preset stays in the rail so you can place it again.' });
      }
      return;
    }
    editor.removeMapObject(objectId);
  }, [editor]);

  const cloneToMap = useCallback(async (objectId: number, mapFile: string) => {
    if (!editor || !currentProjectPath) return;
    if (!mapFile || mapFile.replace(/\.(json|txt)$/i, '').toLowerCase() === currentMapName.toLowerCase()) return;
    const source = editor.getMapObjects().find((obj) => obj.id === objectId);
    if (!source || source.x < 0 || source.y < 0) return;
    const label = mapFile.replace(/^maps\//, '').replace(/\.(json|txt)$/i, '');
    if (openMapNames.some((name) => name.trim().toLowerCase() === label.toLowerCase())) {
      toast({
        title: 'Map is open',
        description: `Close ${label} before cloning into it, so the clone is not overwritten by its tab.`,
        variant: 'destructive',
      });
      return;
    }
    try {
      if (/\.txt$/i.test(mapFile)) {
        const file = mapFile.replace(/^maps\//, '');
        const text = await window.electronAPI.readMapFile(currentProjectPath, file);
        if (!text) throw new Error('Target map could not be read.');
        const parsed = importMapText(text) as { width?: number; height?: number; npcs?: MapObject[]; enemies?: MapObject[]; events?: MapObject[] };
        const width = Number(parsed.width) || 1;
        const height = Number(parsed.height) || 1;
        const targetObjects = [
          ...(parsed.npcs || []).map((npc, index) => ({ ...npc, id: -(index + 1), type: 'npc' as const })),
          ...(parsed.enemies || []).map((enemy, index) => ({ ...enemy, id: -(index + 1001), type: 'enemy' as const })),
          ...(parsed.events || []).map((event, index) => ({ ...event, id: -(index + 2001), type: 'event' as const })),
        ];
        const free = nearestFreeTile(clamp(source.x, width), clamp(source.y, height), occupiedTiles(targetObjects, undefined, source.type), width, height);
        if (!free) throw new Error('No free tile on the target map.');
        const { x, y } = free;
        const check = await window.electronAPI.readMapFile(currentProjectPath, file);
        if ((check ?? '') !== text) throw new Error('Target map changed while cloning; try again.');
        const presetId = await ensurePresetId(currentProjectPath, presetPathForObject(currentProjectPath, source), source.presetId);
        const studioId = newStudioInstanceId();
        let next = appendMapInstanceToText(text, source, x, y);
        const presetKey = source.type === 'event'
          ? normalizeEventScriptPath(String(source.properties?.script ?? ''))
          : presetPathForObject(currentProjectPath, source);
        next = writeStudioInstanceMeta(next, [
          ...readStudioInstanceMeta(next),
          { id: studioId, type: source.type, preset: presetKey, presetId, name: source.name || '' },
        ]);
        const targetPath = `${currentProjectPath.replace(/\\/g, '/').replace(/\/$/, '')}/maps/${file}`;
        const wrote = await window.electronAPI.writeFile(targetPath, next);
        if (!wrote) {
          // Restore the exact text we read so a partial write cannot leave a broken map.
          await window.electronAPI.writeFile(targetPath, text);
          throw new Error('Target map could not be written.');
        }
        invalidateNpcInstances(currentProjectPath);
        toast({ title: 'Cloned to map', description: `${source.name || source.type} → ${label} (${x}, ${y}).` });
        return;
      }

      const mapData = await window.electronAPI.openMapProject(currentProjectPath, label) as TargetMapData | null;
      if (!mapData) throw new Error('Target map could not be opened.');
      const width = Number(mapData.width) || 1;
      const height = Number(mapData.height) || 1;
      const targetObjects = Array.isArray(mapData.objects) ? mapData.objects : [];
      const recheck = await window.electronAPI.openMapProject(currentProjectPath, label) as TargetMapData | null;
      const recheckObjects = Array.isArray(recheck?.objects) ? recheck!.objects : [];
      if (JSON.stringify(recheckObjects) !== JSON.stringify(targetObjects)) {
        throw new Error('Target map changed while cloning; try again.');
      }
      const free = nearestFreeTile(clamp(source.x, width), clamp(source.y, height), occupiedTiles(targetObjects, undefined, source.type), width, height);
      if (!free) throw new Error('No free tile on the target map.');
      const { x, y } = free;
      const nextId = targetObjects.reduce((max: number, obj: MapObject) => Math.max(max, Number(obj.id) || 0), 0) + 1;
      const cloned = { ...cloneObject(source, nextId, x, y), presetId: await ensurePresetId(currentProjectPath, presetPathForObject(currentProjectPath, source), source.presetId) };
      const previousData = { ...mapData, objects: targetObjects };
      mapData.objects = [...targetObjects, cloned];
      const saved = await window.electronAPI.saveMapProject(currentProjectPath, mapData as unknown as Parameters<typeof window.electronAPI.saveMapProject>[1]);
      if (saved === false) {
        // Put the pre-clone object list back if the write reported failure.
        await window.electronAPI.saveMapProject(currentProjectPath, previousData as unknown as Parameters<typeof window.electronAPI.saveMapProject>[1]);
        throw new Error('Target map could not be saved.');
      }
      invalidateNpcInstances(currentProjectPath);
      toast({ title: 'Cloned to map', description: `${source.name || source.type} → ${label} (${x}, ${y}).` });
    } catch (error) {
      toast({
        title: 'Clone failed',
        description: error instanceof Error ? error.message : String(error),
        variant: 'destructive',
      });
    }
  }, [editor, currentProjectPath, currentMapName, openMapNames]);

  const edit = useCallback((objectId: number) => onEdit(objectId), [onEdit]);

  return { edit, cloneHere, cloneToMap, deleteInstance };
}
