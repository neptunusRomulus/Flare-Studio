import { useCallback, useEffect, useRef, useState } from 'react';
import type { DialogueTree, MapObject } from '@/types';
import { EMPTY_ACTOR_ROLES } from '@/editor/actorRoles';
import type { ActorDialogState, EnemyRoleKey } from '@/editor/actorRoles';
import { validateAndSanitizeObject } from '@/editor/objectValidation';
import { propertyText } from '@/editor/propertyText';
import { askConfirm } from '@/components/ui/inline-confirm';
import { resolveDefaultNpcAppearance } from '@/flare/npcAppearance';
import { hydrateEnemyObject, enemyFilePath } from '@/utils/enemyFileHydrate';
import { writeEnemyDefinition } from '@/utils/enemyFileWrite';
import { hydrateNpcObject, npcFilePath } from '@/utils/npcFileHydrate';
import { writeNpcDefinitionsForObjects, sanitizeNpcFileName } from '@/flare/manualSaveExport';
import { findPresetPlacements, findPresetReferences, presetImpactMessage, type PresetLiveMap } from '@/editor/presetUsage';
import { projectRoot, writeProjectFiles } from '@/editor/projectFiles';
import { uniquePresetName, renameDefinitionName } from '@/utils/actorUnique';
import { newStudioInstanceId } from '@/editor/studioInstanceIds';
import { ensurePresetId, presetPathForObject, removePresetId } from '@/editor/presetRegistry';
import { toast } from '@/hooks/use-toast';

/**
 * Load an image from an absolute file path via Electron and return its pixel dimensions.
 */
const loadImageDimensions = (filePath: string): Promise<{ width: number; height: number } | null> => {
  const api = (window as any)?.electronAPI;
  if (!api || typeof api.readFileAsDataURL !== 'function') return Promise.resolve(null);
  return api.readFileAsDataURL(filePath).then((dataUrl: string | null) => {
    if (!dataUrl) return null;
    return new Promise<{ width: number; height: number } | null>((resolve) => {
      const img = new window.Image();
      img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }).catch(() => null);
};

/**
 * Compute default animation properties from sprite sheet dimensions.
 * Only populates keys that are not already present in `existing`.
 */
export function computeAnimDefaults(
  imgW: number,
  imgH: number,
  existing: Record<string, string>
): Record<string, string> {
  let frameH = imgH;
  let frameW = imgW;

  // Flare NPC/Enemy standard: 8 directions (rows)
  // Most Flare sprites are powers of 2 (64, 128, etc) or multiples of 32.
  // If height is divisible by 8 and >= 64, it's very likely an 8-direction sheet.
  if (imgH >= 64 && imgH % 8 === 0) {
    const fh = imgH / 8;
    // If width is also a multiple of this candidate frame height, assume square frames
    if (imgW % fh === 0) {
      frameH = fh;
      frameW = fh;
    }
  } else if (imgH > 0 && imgW >= imgH && imgW % imgH === 0) {
    // Single row animation with square frames
    frameW = imgH;
    frameH = imgH;
  }

  const frameCount = Math.max(1, Math.floor(imgW / frameW));
  const offsetX = Math.floor(frameW / 2);
  const offsetY = Math.floor(frameH * 0.9); // Common default for NPC feet position

  const defaults: Record<string, string> = {
    anim_image_width: String(imgW),
    anim_image_height: String(imgH),
    anim_render_width: String(frameW),
    anim_render_height: String(frameH),
    anim_render_offset_x: String(offsetX),
    anim_render_offset_y: String(offsetY),
    anim_frames: String(frameCount),
    anim_duration: frameCount > 1 ? `${frameCount * 100}ms` : '1000ms',
    anim_type: 'looped',
    anim_blend_mode: 'normal',
    anim_alpha_mod: '255',
    anim_color_mod: '255,255,255',
  };

  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(defaults)) {
    // Always overwrite image dimensions (they reflect the actual file)
    if (key === 'anim_image_width' || key === 'anim_image_height') {
      result[key] = value;
    } else if (!existing[key]) {
      result[key] = value;
    }
  }
  return result;
}

type UseObjectEditingOptions = {
  // Optional editor instance to perform editor-backed operations when available
  editor?: {
    addMapObject?: (type: string, x: number, y: number, w: number, h: number) => MapObject;
    updateMapObject?: (id: number, obj: Partial<MapObject>) => void;
    getMapObjects?: () => MapObject[];
    triggerAutoSave?: (b?: boolean) => void;
  } | null;
  // Optional callbacks
  syncMapObjects?: () => void;
  createTabFor?: (name: string, projectPath: string | null, config: Record<string, unknown>) => { id: string };
  switchToTab?: (id: string) => Promise<void>;
  currentProjectPath?: string | null;
  handleEditObject?: (id: number) => void;
  liveMaps?: PresetLiveMap[];
};

const useObjectEditing = (opts?: UseObjectEditingOptions) => {
  const { editor = null, syncMapObjects, createTabFor, switchToTab, currentProjectPath, liveMaps = [] } = opts || {};

  const [showObjectDialog, setShowObjectDialog] = useState(false);
  const [objectDialogMode, setObjectDialogMode] = useState<'instance' | 'preset'>('instance');
  const [presetDeleteReason, setPresetDeleteReason] = useState('');
  const [showEnemyEditor, setShowEnemyEditor] = useState(false);
  const [editingObject, setEditingObject] = useState<MapObject | null>(null);
  const objectBaselineRef = useRef('');
  useEffect(() => {
    if (showObjectDialog && editingObject) objectBaselineRef.current = JSON.stringify(editingObject);
  }, [showObjectDialog]);
  const [objectValidationErrors, setObjectValidationErrors] = useState<string[]>([]);
  const [mapObjects, setMapObjects] = useState<MapObject[]>([]);
  const [showDeleteNpcConfirm, setShowDeleteNpcConfirm] = useState(false);
  const [showDeleteEnemyConfirm, setShowDeleteEnemyConfirm] = useState(false);
  const [actorDialogState, setActorDialogState] = useState<ActorDialogState | null>(null);
  const [actorDialogError, setActorDialogError] = useState<string | null>(null);
  const [showDialogueTreeDialog, setShowDialogueTreeDialog] = useState(false);
  const [showVendorSettingsDialog, setShowVendorSettingsDialog] = useState(false);
  const [showQuestSettingsDialog, setShowQuestSettingsDialog] = useState(false);
  const [dialogueTrees, setDialogueTrees] = useState<DialogueTree[]>([]);
  const [activeDialogueTab, setActiveDialogueTab] = useState(0);
  const [dialogueTabToDelete, setDialogueTabToDelete] = useState<number | null>(null);

  const handleOpenActorDialog = useCallback((type: 'npc' | 'enemy') => {
    setActorDialogState({
      type,
      name: '',
      tilesetPath: '',
      tilesetSourcePath: '',
      portraitPath: '',
      portraitSourcePath: '',
      locationX: 0,
      locationY: 0,
      ...EMPTY_ACTOR_ROLES,
      ...(type === 'npc'
        ? { isTalker: true }
        : { isMelee: true })
    });
    setActorDialogError(null);
  }, []);

  const handleCloseActorDialog = useCallback(() => {
    setActorDialogState(null);
    setActorDialogError(null);
  }, []);

  const handleActorFieldChange = useCallback((field: 'name' | 'tilesetPath' | 'tilesetSourcePath' | 'portraitPath' | 'portraitSourcePath' | 'locationX' | 'locationY', value: string) => {
    setActorDialogState((prev) => {
      if (!prev) return prev;
      if (field === 'locationX' || field === 'locationY') {
        return { ...prev, [field]: parseInt(value, 10) || 0 };
      }
      return { ...prev, [field]: value };
    });
    setActorDialogError(null);
  }, []);

  const handleActorRoleToggle = useCallback((role: keyof ActorDialogState) => {
    setActorDialogState((prev) => (prev ? { ...prev, [role]: !prev[role] } : prev));
  }, []);

  const handleActorTilesetBrowse = useCallback(async () => {
    if (typeof window === 'undefined' || !window.electronAPI?.selectTilesetFile) return;
    try {
      const selected = await window.electronAPI.selectTilesetFile();
      if (selected) {
        // Store the original absolute path so we can copy the image on save
        handleActorFieldChange('tilesetSourcePath', selected);
        handleActorFieldChange('tilesetPath', selected);
      }
    } catch (err) {
      console.error('Failed to select tileset file for actor:', err);
    }
  }, [handleActorFieldChange]);

  const handleActorPortraitBrowse = useCallback(async () => {
    if (typeof window === 'undefined' || !window.electronAPI?.selectTilesetFile) return;
    try {
      const selected = await window.electronAPI.selectTilesetFile();
      if (!selected) return;
      // Store the original absolute path so we can copy the file on save
      handleActorFieldChange('portraitSourcePath', selected);
      if (window.electronAPI.readFileAsDataURL) {
        try {
          const dataUrl = await window.electronAPI.readFileAsDataURL(selected);
          handleActorFieldChange('portraitPath', dataUrl || selected);
        } catch {
          handleActorFieldChange('portraitPath', selected);
        }
      } else {
        handleActorFieldChange('portraitPath', selected);
      }
    } catch (err) {
      console.error('Failed to select portrait file for actor:', err);
    }
  }, [handleActorFieldChange]);

  /** Persist the definition file for a freshly created NPC/enemy shell. */
  const writeNewActorPreset = useCallback(async (object: MapObject | null) => {
    if (!object || !currentProjectPath) return;
    try {
      if (object.type === 'npc') await writeNpcDefinitionsForObjects([object], currentProjectPath);
      else if (object.type === 'enemy') await writeEnemyDefinition(currentProjectPath, object);
      const id = await ensurePresetId(currentProjectPath, presetPathForObject(currentProjectPath, object), object.presetId);
      if (id && object.presetId !== id) {
        object.presetId = id;
        editor?.updateMapObject?.(object.id, { presetId: id });
      }
    } catch (err) {
      console.warn('Failed to create actor preset', err);
    }
  }, [currentProjectPath]);

  const handleActorSubmit = useCallback(async (editAfter = false) => {
    if (!actorDialogState) return;
    if (!actorDialogState.name?.trim()) {
      setActorDialogError('Name is required.');
      return;
    }

    const name = actorDialogState.name.trim();
    let tilesetPath = actorDialogState.tilesetPath?.trim() || '';
    const tilesetSourcePath = actorDialogState.tilesetSourcePath?.trim() || '';
    const portraitPath = actorDialogState.portraitPath?.trim() || '';
    const portraitSourcePath = actorDialogState.portraitSourcePath?.trim() || '';
    let defaultAppearance: Record<string, string> = {};
    if (actorDialogState.type === 'npc' && !tilesetPath) {
      defaultAppearance = await resolveDefaultNpcAppearance();
      tilesetPath = defaultAppearance.tilesetPath || '';
    }

    const roleProperties: Record<string, string> = {};
    if (actorDialogState.type === 'npc') {
      if (actorDialogState.isTalker) roleProperties.talker = 'true';
      if (actorDialogState.isVendor) roleProperties.vendor = 'true';
      if (actorDialogState.isQuestGiver) roleProperties.questGiver = 'true';
    } else {
      // enemy roles
      const roleKeys: EnemyRoleKey[] = ['isMelee','isRanged','isCaster','isSummoner','isBoss','isPassive','isStationary'];
      for (const k of roleKeys) {
        if (actorDialogState[k]) roleProperties[k.replace(/^is/, '').toLowerCase()] = 'true';
      }
    }

    // Add creates the definition only (unplaced, -1,-1); placing it on the map creates the instance position
    const actorX = -1;
    const actorY = -1;
    const appearanceProps = {
      ...defaultAppearance,
      ...(tilesetPath ? { tilesetPath } : {}),
      ...(tilesetSourcePath ? { tilesetSourcePath } : {}),
      ...(portraitPath ? { portraitPath } : {}),
      ...(portraitSourcePath ? { portraitSourcePath } : {}),
    };

    const presetRel = `${actorDialogState.type === 'npc' ? 'npcs' : 'enemies'}/${sanitizeNpcFileName(name)}.txt`;
    const presetProperty: Record<string, string> = actorDialogState.type === 'npc' ? { npcFilename: presetRel } : { enemyFilename: presetRel };

    let newObject: MapObject | null = null;
    try {
      if (editor && typeof editor.addMapObject === 'function') {
        newObject = editor.addMapObject(actorDialogState.type as 'npc' | 'enemy', actorX, actorY, 1, 1);
        if (newObject && typeof editor.updateMapObject === 'function') {
          editor.updateMapObject(newObject.id, {
            name,
            x: actorX,
            y: actorY,
            type: actorDialogState.type,
            category: actorDialogState.type === 'npc' ? 'npc' : '',
            wander_radius: 0,
            properties: {
              ...(newObject.properties || {}),
              ...roleProperties,
              ...appearanceProps,
              ...presetProperty,
            }
          });
        }
      } else {
        // Local fallback: append to local mapObjects list
        const id = Date.now();
        newObject = {
          id,
          name,
          type: actorDialogState.type,
          x: actorX,
          y: actorY,
          width: 1,
          height: 1,
          properties: {
            ...roleProperties,
            ...appearanceProps,
            ...presetProperty,
          }
        } as MapObject;
        setMapObjects(prev => [...prev, newObject as MapObject]);
      }
    } catch (err) {
      console.error('Failed to create actor object:', err);
      newObject = null;
    }

    if (newObject && editor && typeof editor.getMapObjects === 'function') {
      const created = editor.getMapObjects().find((o) => o.id === newObject!.id) || newObject;
      await writeNewActorPreset(created);
    }

    // Run any provided sync callback
    console.log('[DEBUG-ActorSubmit] Created actor:', newObject?.id, newObject?.name, 'Calling syncMapObjects');
    console.log('[DEBUG-ActorSubmit] syncMapObjects type:', typeof syncMapObjects);
    if (typeof syncMapObjects === 'function') {
      console.log('[DEBUG-ActorSubmit] About to call syncMapObjects...');
      syncMapObjects();
      console.log('[DEBUG-ActorSubmit] syncMapObjects call completed');
    } else {
      console.log('[DEBUG-ActorSubmit] syncMapObjects is not a function!');
    }
    console.log('[DEBUG-ActorSubmit] syncMapObjects completed');

    handleCloseActorDialog();
    if (editAfter && newObject) {
      const objects = editor && typeof editor.getMapObjects === 'function' ? editor.getMapObjects() : [...mapObjects, newObject!];
      const obj = objects?.find(o => o.id === newObject!.id) || newObject;
      setObjectDialogMode('instance');
      setEditingObject(obj);
      setShowEnemyEditor(false);
      setShowObjectDialog(true);
      if (obj.type !== 'npc') {
        setShowDeleteNpcConfirm(false);
        setShowDeleteEnemyConfirm(false);
      }
      if (obj.type === 'npc') {
        try {
          const stored = propertyText(obj.properties?.dialogueTrees);
          setDialogueTrees(stored ? JSON.parse(stored) : []);
        } catch {
          setDialogueTrees([]);
        }
        setActiveDialogueTab(0);
        setDialogueTabToDelete(null);
      }
    }

    try {
      if (editor && typeof editor.triggerAutoSave === 'function') editor.triggerAutoSave(true);
    } catch (e) {
      console.warn('triggerAutoSave failed', e);
    }
  }, [actorDialogState, editor, syncMapObjects, createTabFor, switchToTab, mapObjects, handleCloseActorDialog, writeNewActorPreset]);

  /**
   * Creates an NPC from just a name (sidebar "+ NPC" shell): no roles, unplaced, with the
   * default appearance so it is visible in-game once placed. Returns the new object id.
   */
  const handleCreateActorShell = useCallback(async (name: string, type: 'npc' | 'enemy' = 'npc'): Promise<number | null> => {
    const trimmed = String(name || '').trim();
    if (!trimmed || !editor || typeof editor.addMapObject !== 'function') return null;

    const appearance: Record<string, string> = type === 'npc' ? await resolveDefaultNpcAppearance() : {};
    const presetRel = `${type === 'npc' ? 'npcs' : 'enemies'}/${sanitizeNpcFileName(trimmed)}.txt`;
    const presetProperty: Record<string, string> = type === 'npc' ? { npcFilename: presetRel } : { enemyFilename: presetRel };
    let newObject: MapObject | null = null;
    try {
      newObject = editor.addMapObject(type, -1, -1, 1, 1);
      if (newObject && typeof editor.updateMapObject === 'function') {
        editor.updateMapObject(newObject.id, {
          name: trimmed,
          x: -1,
          y: -1,
          type,
          category: type === 'npc' ? 'npc' : '',
          wander_radius: 0,
          properties: { ...(newObject.properties || {}), ...appearance, ...presetProperty },
        });
      }
    } catch (err) {
      console.error('Failed to create actor shell:', err);
      newObject = null;
    }
    if (!newObject) return null;

    if (editor && typeof editor.getMapObjects === 'function') {
      const created = editor.getMapObjects().find((o) => o.id === newObject!.id) || newObject;
      await writeNewActorPreset(created);
    }

    if (typeof syncMapObjects === 'function') syncMapObjects();
    try {
      if (typeof editor.triggerAutoSave === 'function') editor.triggerAutoSave(true);
    } catch (e) {
      console.warn('triggerAutoSave failed', e);
    }
    return newObject.id;
  }, [editor, syncMapObjects, writeNewActorPreset]);

  /** Map click: edit this placement only; the preset definition is not loaded into the object. */
  const handleEditObject = useCallback((objectId: number) => {
    const objects = editor && typeof editor.getMapObjects === 'function' ? editor.getMapObjects() : mapObjects;
    const obj = objects?.find(o => o.id === objectId) || null;
    if (!obj) return;

    setObjectDialogMode('instance');
    setEditingObject(obj);
    setShowEnemyEditor(false);
    setShowObjectDialog(true);
    if (obj.type === 'npc') {
      try {
        const stored = propertyText(obj.properties?.dialogueTrees);
        setDialogueTrees(stored ? JSON.parse(stored) : []);
      } catch {
        setDialogueTrees([]);
      }
      setActiveDialogueTab(0);
      setDialogueTabToDelete(null);
    }
  }, [editor, mapObjects]);

  /** Sidebar click: edit the shared NPC preset definition. */
  const handleEditObjectPreset = useCallback(async (objectId: number) => {
    const objects = editor && typeof editor.getMapObjects === 'function' ? editor.getMapObjects() : mapObjects;
    let obj = objects?.find(o => o.id === objectId) || null;
    if (!obj) return;

    if (obj.type === 'npc' && currentProjectPath) {
      const placementFacing =
        propertyText(obj.properties?.direction)
        || propertyText(obj.properties?.map_direction)
        || propertyText(obj.properties?.spawn_direction);
      try {
        const api = window.electronAPI;
        const filePath = npcFilePath(currentProjectPath, obj);
        const text = api?.readFile ? await api.readFile(filePath) : '';
        if (text) obj = hydrateNpcObject(obj, text);
        // Hydration replaces direction with the definition's stance direction.
        // Stash the placement's map facing so preset save can restore it.
        if (placementFacing) {
          obj = { ...obj, properties: { ...(obj.properties || {}), map_direction: placementFacing } };
        }
      } catch (err) {
        console.warn('Could not load NPC file into the editor', err);
      }
    }

    setObjectDialogMode('preset');
    setEditingObject(obj);
    setShowEnemyEditor(false);
    setShowObjectDialog(true);
    if (obj.type === 'npc') {
      try {
        const stored = propertyText(obj.properties?.dialogueTrees);
        setDialogueTrees(stored ? JSON.parse(stored) : []);
      } catch {
        setDialogueTrees([]);
      }
      setActiveDialogueTab(0);
      setDialogueTabToDelete(null);
    }
  }, [editor, mapObjects, currentProjectPath]);

  const handleEditEnemyTemplate = useCallback(async (objectId: number) => {
    const objects = editor && typeof editor.getMapObjects === 'function' ? editor.getMapObjects() : mapObjects;
    let obj = objects?.find(o => o.id === objectId) || null;
    if (!obj || obj.type !== 'enemy') return;

    if (currentProjectPath) {
      try {
        const api = window.electronAPI;
        const filePath = enemyFilePath(currentProjectPath, obj);
        const text = api?.readFile ? await api.readFile(filePath) : '';
        if (text) obj = hydrateEnemyObject(obj, text);
      } catch (err) {
        console.warn('Could not load enemy file into the editor', err);
      }
    }

    setEditingObject(obj);
    setObjectDialogMode('instance');
    setShowObjectDialog(false);
    setShowEnemyEditor(true);
  }, [editor, mapObjects, currentProjectPath]);

  const handleUpdateObject = useCallback((updatedObject: MapObject, opts?: { keepOpen?: boolean }) => {
    try {
      if (editor && typeof editor.updateMapObject === 'function') {
        editor.updateMapObject(updatedObject.id, updatedObject);
      } else {
        setMapObjects(prev => prev.map(o => o.id === updatedObject.id ? updatedObject : o));
      }
    } catch (err) {
      console.error('Failed to update object:', err);
    }
    if (opts?.keepOpen) {
      setEditingObject(updatedObject);
      objectBaselineRef.current = JSON.stringify(updatedObject);
    } else {
      setEditingObject(null);
      setShowObjectDialog(false);
    }
    setObjectValidationErrors([]);
    if (typeof syncMapObjects === 'function') syncMapObjects();
    try {
      if (editor && typeof editor.triggerAutoSave === 'function') editor.triggerAutoSave(true);
    } catch (e) {
      console.warn('triggerAutoSave failed', e);
    }
  }, [editor, syncMapObjects]);

  /** Detach this placement from its shared preset by copying the definition under a new name. */
  const handleMakeUnique = useCallback(async (objectId: number) => {
    const objects = editor && typeof editor.getMapObjects === 'function' ? editor.getMapObjects() : mapObjects;
    const obj = objects?.find(o => o.id === objectId) || null;
    if (!obj || (obj.type !== 'npc' && obj.type !== 'enemy') || !currentProjectPath) return;

    const api = window.electronAPI;
    if (!api?.readFile || !api?.writeFile) return;
    const oldPath = obj.type === 'npc' ? npcFilePath(currentProjectPath, obj) : enemyFilePath(currentProjectPath, obj);
    const text = await api.readFile(oldPath);
    if (!text) return;

    // Presets are project-wide, so reserve a free file stem against every preset
    // on disk, not just the names visible on this map.
    const folder = obj.type === 'npc' ? 'npcs' : 'enemies';
    const root = projectRoot(currentProjectPath);
    const existingStems = new Set<string>();
    try {
      const entries = api.readDir ? await api.readDir(`${root}/${folder}`) : [];
      for (const entry of entries || []) {
        if (!entry.isDirectory) existingStems.add(entry.name.replace(/\.txt$/i, '').toLowerCase());
      }
    } catch {
      /* directory may not exist yet; the write path below creates it */
    }

    const baseName = uniquePresetName(obj.name || obj.type, objects.map(o => o.name || ''));
    let newName = baseName;
    let rel = `${folder}/${sanitizeNpcFileName(newName)}.txt`;
    let suffix = 2;
    while (existingStems.has(sanitizeNpcFileName(newName).toLowerCase())) {
      newName = `${baseName} ${suffix}`;
      rel = `${folder}/${sanitizeNpcFileName(newName)}.txt`;
      suffix += 1;
      if (suffix > 100) return;
    }
    // readDir may be unavailable (tests/older bridges): never overwrite a file we can see.
    for (let probe = 0; probe < 100; probe += 1) {
      if (!api.readFile) break;
      let exists = false;
      try {
        const existing = await api.readFile(`${root}/${rel}`);
        exists = existing != null && existing !== '';
      } catch {
        exists = false;
      }
      if (!exists) break;
      newName = `${baseName} ${suffix}`;
      rel = `${folder}/${sanitizeNpcFileName(newName)}.txt`;
      suffix += 1;
      if (suffix > 100) return;
    }

    const wrote = await writeProjectFiles(currentProjectPath, [{ path: rel, content: renameDefinitionName(text, newName) }]);
    if (!wrote) return;
    const presetId = await ensurePresetId(currentProjectPath, rel, newStudioInstanceId());

    const updated: MapObject = {
      ...obj,
      name: newName,
      presetId,
      properties: {
        ...(obj.properties || {}),
        ...(obj.type === 'npc' ? { npcFilename: rel } : { enemyFilename: rel }),
      },
    };
    setEditingObject(updated);
    handleUpdateObject(updated, { keepOpen: true });
  }, [editor, mapObjects, currentProjectPath, handleUpdateObject]);

  const handleDeletePreset = useCallback(async (target?: MapObject) => {
    const object = target || editingObject;
    if (!object || !currentProjectPath || objectDialogMode !== 'preset') return;
    if (object.type !== 'npc' && object.type !== 'enemy') return;

    const presetPath = presetPathForObject(currentProjectPath, object);
    const usageIdentity = object.type === 'npc' ? presetPath : (object.category || object.name || '');
    const placements = await findPresetPlacements(currentProjectPath, object.type, usageIdentity, liveMaps);
    const references = await findPresetReferences(currentProjectPath, object.type, usageIdentity);
    if (placements.length > 1 || references.length > 0) {
      const maps = Array.from(new Set(placements.map((placement) => placement.mapTitle).filter(Boolean)));
      toast({
        title: 'Preset is still used',
        description: references.length > 0
          ? `Referenced by ${references.map((ref) => ref.file).slice(0, 3).join(', ')}. Remove those references first.`
          : `${placements.length} placements across ${maps.length} map${maps.length === 1 ? '' : 's'}. Remove them first.`,
        variant: 'destructive',
      });
      return;
    }

    const accepted = await askConfirm(`Delete preset "${object.name || presetPath}"? This also removes its last placement.`);
    if (!accepted) return;
    const recheck = await findPresetPlacements(currentProjectPath, object.type, usageIdentity, liveMaps);
    if (recheck.length > 1 || (await findPresetReferences(currentProjectPath, object.type, usageIdentity)).length > 0) {
      toast({ title: 'Preset changed', description: 'Another placement or reference appeared. Delete was cancelled.', variant: 'destructive' });
      return;
    }

    const api = window.electronAPI;
    if (!api?.deleteProjectFile) {
      toast({ title: 'Delete failed', description: 'File deletion is unavailable.', variant: 'destructive' });
      return;
    }
    const fullPath = object.type === 'npc' ? npcFilePath(currentProjectPath, object) : enemyFilePath(currentProjectPath, object);
    const deleteResult = await api.deleteProjectFile(fullPath);
    const deleted = typeof deleteResult === 'boolean'
      ? deleteResult
      : Boolean((deleteResult as { success?: boolean } | null)?.success);
    if (!deleted) {
      toast({ title: 'Delete failed', description: 'The preset file could not be removed.', variant: 'destructive' });
      return;
    }
    await removePresetId(currentProjectPath, presetPath);
    (editor as { removeMapObject?: (id: number) => void } | null)?.removeMapObject?.(object.id);
    setEditingObject(null);
    setShowObjectDialog(false);
    setShowEnemyEditor(false);
    syncMapObjects?.();
    toast({ title: 'Preset deleted', description: 'Its last placement was removed too.' });
  }, [editingObject, currentProjectPath, objectDialogMode, editor, syncMapObjects, liveMaps]);

  const handleObjectDialogClose = useCallback(async () => {
    if (editingObject && objectBaselineRef.current && JSON.stringify(editingObject) !== objectBaselineRef.current) {
      if (!(await askConfirm('Discard changes?'))) return;
    }
    setShowObjectDialog(false);
    setEditingObject(null);
    setObjectDialogMode('instance');
    setObjectValidationErrors([]);
    setShowDeleteNpcConfirm(false);
    setShowDeleteEnemyConfirm(false);
    // Reset dialogue tree state so it doesn't leak to the next NPC
    setDialogueTrees([]);
    setActiveDialogueTab(0);
    setDialogueTabToDelete(null);
    setShowDialogueTreeDialog(false);
    setShowVendorSettingsDialog(false);
    setShowQuestSettingsDialog(false);
  }, [editingObject]);

  const handleOpenVendorSettingsDialog = useCallback(() => {
    setShowVendorSettingsDialog(true);
  }, []);

  const handleCloseVendorSettingsDialog = useCallback(() => {
    setShowVendorSettingsDialog(false);
  }, []);

  const handleOpenQuestSettingsDialog = useCallback(() => {
    setShowQuestSettingsDialog(true);
  }, []);

  const handleCloseQuestSettingsDialog = useCallback(() => {
    setShowQuestSettingsDialog(false);
  }, []);

  useEffect(() => {
    const object = editingObject;
    const presetOpen = (showObjectDialog && objectDialogMode === 'preset') || showEnemyEditor;
    if (!presetOpen || !object || !currentProjectPath || (object.type !== 'npc' && object.type !== 'enemy')) {
      setPresetDeleteReason('');
      return;
    }
    let cancelled = false;
    const timer = setTimeout(async () => {
      const presetPath = presetPathForObject(currentProjectPath, object);
      const kind = object.type === 'npc' ? 'npc' as const : 'enemy' as const;
      const identity = kind === 'npc' ? presetPath : (object.category || object.name || '');
      const [placements, references] = await Promise.all([
        findPresetPlacements(currentProjectPath, kind, identity, liveMaps),
        findPresetReferences(currentProjectPath, kind, identity),
      ]);
      if (cancelled) return;
      if (placements.length > 1) {
        const maps = Array.from(new Set(placements.map((placement) => placement.mapTitle).filter(Boolean)));
        setPresetDeleteReason(`Used by ${placements.length} placements on ${maps.join(', ') || `${maps.length} maps`}.`);
      } else if (references.length > 0) {
        setPresetDeleteReason(`Referenced by ${references.map((ref) => ref.file).slice(0, 2).join(', ')}.`);
      } else {
        setPresetDeleteReason('');
      }
    }, 80);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [showObjectDialog, objectDialogMode, showEnemyEditor, editingObject?.id, currentProjectPath, liveMaps]);

  const handleObjectDialogSave = useCallback(async (opts?: { keepOpen?: boolean }) => {
    if (!editingObject) return;
    const { errors, sanitized } = validateAndSanitizeObject(editingObject);
    if (errors.length > 0) {
      setObjectValidationErrors(errors);
      return;
    }
    setObjectValidationErrors([]);

    const updated = { ...editingObject, properties: sanitized };
    if (objectDialogMode === 'preset' && updated.type === 'npc' && currentProjectPath) {
      const placements = await findPresetPlacements(currentProjectPath, 'npc', npcFilePath(currentProjectPath, updated), liveMaps);
      if (placements.length > 0) {
        const ok = await askConfirm(`${presetImpactMessage(placements)} Continue?`);
        if (!ok) return;
      }
    }
    if (objectDialogMode === 'preset' && updated.type === 'npc' && currentProjectPath) {
      // A preset's direction is its stance animation; keep the placement's map
      // facing in `direction`. The definition still receives the edited value below.
      const placementFacing = propertyText(editingObject.properties?.map_direction);
      const placementProperties = { ...sanitized };
      delete placementProperties.direction;
      delete placementProperties.map_direction;
      delete placementProperties.spawn_direction;
      if (placementFacing) placementProperties.direction = placementFacing;
      handleUpdateObject({ ...updated, properties: placementProperties }, opts);
      if (opts?.keepOpen) setEditingObject(updated);
    } else {
      handleUpdateObject(updated, opts);
    }
    if (objectDialogMode === 'preset' && updated.type === 'npc' && currentProjectPath) {
      try {
        await writeNpcDefinitionsForObjects([updated], currentProjectPath);
      } catch (err) {
        console.warn('Failed to write NPC file on preset save', err);
      }
    }
  }, [editingObject, objectDialogMode, handleUpdateObject, currentProjectPath, liveMaps, setEditingObject]);

  const updateEditingObjectProperty = useCallback((key: string, value: string | null) => {
    setEditingObject((prev) => {
      if (!prev) return prev;
      const properties = { ...(prev.properties || {}) };
      if (value === null) delete properties[key];
      else properties[key] = value;
      return { ...prev, properties };
    });
  }, []);

  const updateEditingObjectBoolean = useCallback((key: string, checked: boolean) => {
    setEditingObject((prev) => {
      if (!prev) return prev;
      const properties = { ...(prev.properties || {}) };
      properties[key] = checked ? 'true' : 'false';
      return { ...prev, properties };
    });
  }, []);

  const getEditingObjectProperty = useCallback((key: string, fallback = '') => {
    if (!editingObject || !editingObject.properties) return fallback;
    return propertyText(editingObject.properties[key], fallback);
  }, [editingObject]);

  const handleEditingTilesetBrowse = useCallback(async () => {
    if (typeof window === 'undefined' || !window.electronAPI?.selectTilesetFile) return;
    try {
      const selected = await window.electronAPI.selectTilesetFile();
      if (selected) {
        // Store the original absolute path so we can copy the image on save
        updateEditingObjectProperty('tilesetSourcePath', selected);
        updateEditingObjectProperty('tilesetPath', selected);

        // Auto-detect sprite dimensions and populate animation defaults
        const dims = await loadImageDimensions(selected);
        if (dims) {
          const existing: Record<string, string> = {};
          for (const key of [
            'anim_render_width', 'anim_render_height',
            'anim_render_offset_x', 'anim_render_offset_y',
            'anim_frames', 'anim_duration', 'anim_type',
            'anim_blend_mode', 'anim_alpha_mod', 'anim_color_mod',
          ]) {
            const v = getEditingObjectProperty(key, '');
            if (v) existing[key] = v;
          }
          const defaults = computeAnimDefaults(dims.width, dims.height, existing);
          for (const [key, value] of Object.entries(defaults)) {
            updateEditingObjectProperty(key, value);
          }
        }
      }
    } catch (err) {
      console.error('Failed to select tileset for editing object:', err);
    }
  }, [updateEditingObjectProperty, getEditingObjectProperty]);

  const handleEditingPortraitBrowse = useCallback(async () => {
    if (typeof window === 'undefined' || !window.electronAPI?.selectTilesetFile) return;
    try {
      const selected = await window.electronAPI.selectTilesetFile();
      if (!selected) return;
      // Store the original absolute path so we can copy the file on save
      updateEditingObjectProperty('portraitSourcePath', selected);
      if (window.electronAPI.readFileAsDataURL) {
        try {
          const dataUrl = await window.electronAPI.readFileAsDataURL(selected);
          updateEditingObjectProperty('portraitPath', dataUrl || selected);
        } catch {
          updateEditingObjectProperty('portraitPath', selected);
        }
      } else {
        updateEditingObjectProperty('portraitPath', selected);
      }
    } catch (err) {
      console.error('Failed to select portrait for editing object:', err);
    }
  }, [updateEditingObjectProperty]);

  const handleAutoDetectAnim = useCallback(async () => {
    const tilesetPath = getEditingObjectProperty?.('tilesetPath', '');
    console.log('[AutoDetectAnim] tilesetPath:', tilesetPath);
    if (!tilesetPath) {
      console.warn('[AutoDetectAnim] No tilesetPath set, aborting.');
      return;
    }

    try {
      const dims = await loadImageDimensions(tilesetPath);
      console.log('[AutoDetectAnim] Image dimensions:', dims);
      if (dims) {
        // Reset everything to defaults for the new dimensions
        const defaults = computeAnimDefaults(dims.width, dims.height, {});
        console.log('[AutoDetectAnim] Computed defaults:', defaults);
        for (const [key, value] of Object.entries(defaults)) {
          console.log(`[AutoDetectAnim] Updating property ${key} =`, value);
          updateEditingObjectProperty(key, value);
        }
      } else {
        console.warn('[AutoDetectAnim] Could not load image dimensions.');
      }
    } catch (error) {
      console.error('Failed to auto-detect animation properties:', error);
    }
  }, [getEditingObjectProperty, updateEditingObjectProperty]);

  return {
    showObjectDialog,
    setShowObjectDialog,
    objectDialogMode,
    setObjectDialogMode,
    showEnemyEditor,
    setShowEnemyEditor,
    editingObject,
    setEditingObject,
    objectValidationErrors,
    setObjectValidationErrors,
    mapObjects,
    setMapObjects,
    showDeleteNpcConfirm,
    setShowDeleteNpcConfirm,
    showDeleteEnemyConfirm,
    setShowDeleteEnemyConfirm,
    actorDialogState,
    setActorDialogState,
    actorDialogError,
    setActorDialogError,
    handleOpenActorDialog,
    handleCloseActorDialog,
    handleActorFieldChange,
    handleActorRoleToggle,
    handleActorTilesetBrowse,
    handleActorPortraitBrowse,
    handleActorSubmit,
    handleCreateActorShell,
    handleEditObject,
    handleEditObjectPreset,
    handleEditEnemyTemplate,
    handleMakeUnique,
    handleDeletePreset,
    presetDeleteReason,
    handleUpdateObject,
    handleObjectDialogClose,
    handleObjectDialogSave,
    updateEditingObjectProperty,
    updateEditingObjectBoolean,
    getEditingObjectProperty,
    handleEditingTilesetBrowse,
    handleEditingPortraitBrowse,
    handleAutoDetectAnim,
    showDialogueTreeDialog,
    setShowDialogueTreeDialog,
    showVendorSettingsDialog,
    handleOpenVendorSettingsDialog,
    handleCloseVendorSettingsDialog,
    showQuestSettingsDialog,
    handleOpenQuestSettingsDialog,
    handleCloseQuestSettingsDialog,
    dialogueTrees,
    setDialogueTrees,
    activeDialogueTab,
    setActiveDialogueTab,
    dialogueTabToDelete,
    setDialogueTabToDelete
  };
};

export default useObjectEditing;
