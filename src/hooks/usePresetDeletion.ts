import { useCallback } from 'react';
import { askConfirm } from '@/components/ui/inline-confirm';
import { toast } from '@/hooks/use-toast';
import { invalidateNpcInstances } from '@/hooks/useNpcInstances';
import {
  findPresetPlacements,
  findPresetReferences,
  type PresetKind,
  type PresetLiveMap,
} from '@/editor/presetUsage';
import {
  presetIdentityKey,
  presetMatchesObject,
  removePresetFromMapJson,
  removePresetFromMapText,
} from '@/editor/presetDeletion';
import { removePresetId } from '@/editor/presetRegistry';
import type { MapSessionDraft } from '@/editor/projectSession';
import type { MapObject } from '@/types';

type EditorLike = {
  getMapObjects?: () => MapObject[];
  removeMapObject?: (objectId: number) => void;
};

type DeletePresetArgs = {
  kind: PresetKind;
  /** Project-relative canonical preset path (`npcs/x.txt`, `enemies/x.txt`, `scripts/x.txt`). */
  file: string;
  name: string;
  /** Actual file to delete when the canonical path differs in case or spelling. */
  absolutePath?: string;
};

type Options = {
  editor: EditorLike | null;
  projectPath: string | null;
  currentMapName: string;
  mapDrafts: MapSessionDraft[];
  setMapDraft: (mapName: string, snapshot: Record<string, unknown>) => void;
  syncMapObjects?: () => void;
};

function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

function quoteList(values: string[]): string {
  if (values.length === 0) return '';
  if (values.length === 1) return values[0];
  if (values.length === 2) return `${values[0]} and ${values[1]}`;
  return `${values.slice(0, 2).join(', ')} and ${values.length - 2} more`;
}

function kindLabel(kind: PresetKind): string {
  if (kind === 'npc') return 'NPC';
  if (kind === 'enemy') return 'Enemy';
  return 'Event action';
}

function objectsOf(snapshot: Record<string, unknown>): Record<string, unknown>[] {
  return Array.isArray(snapshot.objects)
    ? (snapshot.objects as Record<string, unknown>[])
    : [];
}

function normalizeBasePath(projectPath: string): string {
  return projectPath.replace(/\\/g, '/').replace(/\/$/, '');
}

/**
 * Deletes a preset everywhere: every placement on disk, every placement in an
 * open/remembered map, and the preset file itself. Map instances are removed
 * first; the preset file is only deleted once no instance is left behind.
 */
export function usePresetDeletion({
  editor,
  projectPath,
  currentMapName,
  mapDrafts,
  setMapDraft,
  syncMapObjects,
}: Options) {
  return useCallback(
    async ({ kind, file, name, absolutePath }: DeletePresetArgs): Promise<boolean> => {
      if (!projectPath) return false;
      const identity = presetIdentityKey(kind, file);
      if (!identity) return false;
      const root = normalizeBasePath(projectPath);
      const editorObjects = typeof editor?.getMapObjects === 'function' ? editor.getMapObjects() : [];
      const liveObjects = (editorObjects ?? []) as unknown as Record<string, unknown>[];

      const otherDrafts = mapDrafts.filter((draft) => draft.mapName !== currentMapName);
      const liveMaps: PresetLiveMap[] = [
        { name: currentMapName || 'current', objects: liveObjects },
        ...otherDrafts.map((draft) => ({
          name: draft.mapName,
          objects: objectsOf(draft.snapshot),
        })),
      ];

      const placements = await findPresetPlacements(projectPath, kind, identity, liveMaps);
      const placed = placements.filter((placement) => placement.x >= 0 && placement.y >= 0);
      const maps = unique(placed.map((placement) => placement.mapTitle));
      const references = await findPresetReferences(projectPath, kind, identity);

      const usage = placed.length
        ? `It is used in ${placed.length} instance${placed.length === 1 ? '' : 's'}${
            maps.length ? ` across ${quoteList(maps)}` : ''
          }.`
        : 'It has no map instances.';
      const referenceNote = references.length
        ? ` ${references.length} other file${references.length === 1 ? '' : 's'} still reference${references.length === 1 ? 's' : ''} it.`
        : '';
      const confirmed = await askConfirm(
        `Delete ${kindLabel(kind)} preset "${name}"? ${usage}${referenceNote} Deleting removes the preset and all of its instances.`,
      );
      if (!confirmed) return false;

      // 1. Remove placements from maps that are not open in the editor.
      const diskFiles = unique(
        placements
          .map((placement) => placement.mapFile)
          .filter((mapFile) => mapFile && !mapFile.startsWith('live:')),
      );
      for (const mapFile of diskFiles) {
        const isJson = /\.json$/i.test(mapFile);
        let source: string | null = null;
        if (isJson) {
          source = (await window.electronAPI.readFile(`${root}/${mapFile}`)) ?? null;
        } else {
          const base = mapFile.includes('/') ? mapFile.slice(mapFile.lastIndexOf('/') + 1) : mapFile;
          source = (await window.electronAPI.readMapFile(projectPath, base)) ?? null;
        }
        if (source == null) continue;
        const result = isJson
          ? removePresetFromMapJson(source, kind, identity)
          : removePresetFromMapText(source, kind, identity);
        if (!result.removed) continue;
        const ok = await window.electronAPI.writeFile(`${root}/${mapFile}`, result.text);
        if (!ok) {
          toast({
            title: 'Could not remove every instance',
            description: `Failed to update ${mapFile}. The preset was not deleted.`,
            variant: 'destructive',
          });
          return false;
        }
      }

      // 2. Delete the preset file itself.
      const presetFile = absolutePath ?? `${root}/${identity}`;
      const deleted = (await window.electronAPI.deleteProjectFile(presetFile)) as
        | { success?: boolean; missing?: boolean }
        | null
        | undefined;
      if (deleted && deleted.success === false && !deleted.missing) {
        toast({
          title: 'Could not delete the preset',
          description: `Failed to delete ${identity}. The preset and its instances were kept.`,
          variant: 'destructive',
        });
        return false;
      }
      await removePresetId(projectPath, file);

      // 3. Remove placements from the live editor and remembered maps.
      const draftMaps = unique(
        mapDrafts
          .filter((draft) => objectsOf(draft.snapshot).some((object) => presetMatchesObject(kind, object, identity)))
          .map((draft) => draft.mapName),
      );
      for (const object of liveObjects) {
        if (presetMatchesObject(kind, object, identity)) {
          editor?.removeMapObject?.(Number(object.id));
        }
      }
      for (const draft of mapDrafts) {
        const objects = objectsOf(draft.snapshot);
        const kept = objects.filter((object) => !presetMatchesObject(kind, object, identity));
        if (kept.length === objects.length) continue;
        setMapDraft(draft.mapName, { ...draft.snapshot, objects: kept });
      }

      // Live placements are counted in `placed`; drafts may hold extra ones.
      const removedInstances = placed.length;
      const touchedMaps = unique([...maps, ...draftMaps]);
      invalidateNpcInstances(projectPath);
      syncMapObjects?.();
      toast({
        title: `${kindLabel(kind)} preset deleted`,
        description: removedInstances
          ? `Removed ${removedInstances} instance${removedInstances === 1 ? '' : 's'}${
              touchedMaps.length ? ` from ${quoteList(touchedMaps)}` : ''
            }.`
          : 'The preset was deleted; it had no instances.',
      });
      return true;
    },
    [currentMapName, editor, mapDrafts, projectPath, setMapDraft, syncMapObjects],
  );
}
