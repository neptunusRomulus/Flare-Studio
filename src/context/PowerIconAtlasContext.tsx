import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { notifyPowerFilePatches } from '@/components/powers/usePowerProjectFiles';
import { useAppContext } from '@/context/AppContext';
import { useRegisterDirty } from '@/context/SaveHealthContext';
import { loadEngineFileWithFallback, resolveExistingPath } from '@/editor/engineFileFallback';
import {
  ICONS_PNG,
  STUDIO_ICON_MAP_PATH,
  STUDIO_ICONS_DIR,
  appendIconSetLines,
  applyIconAssignmentsToFiles,
  applyPackedAssignments,
  atlasMetrics,
  cropIconCell,
  isLibraryOwnerKey,
  libraryAtlasFirstId,
  libraryAtlasRel,
  libraryPageForIndex,
  markPending,
  mapsEqual,
  nextLibraryIconIndex,
  normalizeIconCell,
  ownerKey,
  packIconAtlas,
  packIconAtlasPage,
  parseIconSize,
  parseStudioIconMap,
  parseStudioStart,
  resolveIconWorkflow,
  resolveProjectIconAtlas,
  serializeStudioIconMap,
  shouldSkipProjectAtlasBuild,
  type IconWorkflow,
  type StudioIconMap,
} from '@/editor/iconAtlas';
import { loadProjectTextMap, writeProjectFiles } from '@/editor/projectFiles';
import { joinPath } from '@/editor/powers/powerFiles';
import { parseIconsFile, RESOLUTIONS_PATH } from '@/editor/uiEngine';
import { getStoredFlarePath } from '@/flare/flarePathStore';
import { projectStartFor } from '@/flare/projectTemplate';
import { askChoice } from '@/components/ui/inline-confirm';
import { toast } from '@/hooks/use-toast';

export type PowerIconKind = 'power' | 'effect';

export type IconLibraryEntry = {
  index: number;
  name: string;
  source: string;
  imported: boolean;
  pending: boolean;
};

type AtlasImage = {
  rel: string;
  firstId: number;
  dataUrl: string;
  width: number;
  height: number;
  pixels: Uint8ClampedArray;
};

type PowerIconAtlasValue = {
  iconSize: number;
  warning: string | null;
  workflow: IconWorkflow;
  canImport: boolean;
  previewFor: (kind: PowerIconKind, id: string, iconValue?: string | null) => string | null;
  previewIcon: (iconValue?: string | number | null) => string | null;
  importFor: (kind: PowerIconKind, id: string, currentIcon?: string | null) => Promise<void>;
  libraryEntries: IconLibraryEntry[];
  importLibraryIcons: () => Promise<IconLibraryEntry[]>;
};

const EMPTY: PowerIconAtlasValue = {
  iconSize: 32,
  warning: null,
  workflow: 'author',
  canImport: true,
  previewFor: () => null,
  previewIcon: () => null,
  importFor: async () => {},
  libraryEntries: [],
  importLibraryIcons: async () => [],
};

const PowerIconAtlasContext = createContext<PowerIconAtlasValue>(EMPTY);

function api() {
  return typeof window !== 'undefined' ? window.electronAPI : undefined;
}

async function pixelsFromDataURL(dataUrl: string): Promise<{ width: number; height: number; pixels: Uint8ClampedArray } | null> {
  const image = new Image();
  image.src = dataUrl;
  try {
    await image.decode();
  } catch {
    return null;
  }
  const canvas = document.createElement('canvas');
  canvas.width = image.naturalWidth;
  canvas.height = image.naturalHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
  return { width: data.width, height: data.height, pixels: new Uint8ClampedArray(data.data) };
}

function dataURLFromPixels(width: number, height: number, pixels: Uint8ClampedArray): string {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  const data = ctx.createImageData(width, height);
  data.data.set(pixels);
  ctx.putImageData(data, 0, 0);
  return canvas.toDataURL('image/png');
}

function iconNumber(value: string | number | null | undefined): number | null {
  if (value == null || value === '') return null;
  const num = Number(value);
  return Number.isInteger(num) && num >= 0 ? num : null;
}

async function detectProjectAtlas(projectPath: string, iconsTxt: string | null | undefined) {
  const electron = api();
  const rels = new Set<string>([ICONS_PNG]);
  for (const set of parseIconsFile(iconsTxt || '').sets) {
    const rel = set.file.replace(/\\/g, '/').replace(/^\/+/, '');
    if (rel) rels.add(rel);
  }
  const hasFile: Record<string, boolean> = {};
  await Promise.all([...rels].map(async (rel) => {
    hasFile[rel] = !!(electron?.fileExists && await electron.fileExists(joinPath(projectPath, rel)));
  }));
  return resolveProjectIconAtlas({ projectHasFile: (rel) => !!hasFile[rel], iconsTxt });
}

function ownerSourceCount(map: StudioIconMap): number {
  return Object.keys(map.sources).filter((key) => !isLibraryOwnerKey(key)).length;
}

function librarySourceCount(map: StudioIconMap): number {
  return Object.keys(map.sources).filter((key) => isLibraryOwnerKey(key)).length;
}

function overrideWarning(opts: {
  workflow: IconWorkflow;
  projectHasAtlas: boolean;
  map: StudioIconMap;
  requiredModProvidesIcons: boolean;
}) {
  const skip = shouldSkipProjectAtlasBuild({
    workflow: opts.workflow,
    projectHasAtlas: opts.projectHasAtlas,
    importedSourceCount: ownerSourceCount(opts.map),
    requiredModProvidesIcons: opts.requiredModProvidesIcons,
    overrideConfirmed: opts.map.modOverrideConfirmed,
  });
  if (!skip.skip) return null;
  return ownerSourceCount(opts.map) > 0 ? skip.reason : null;
}

async function confirmChoice(title: string, detail: string, confirmId: string, confirmLabel: string): Promise<boolean> {
  const answer = await askChoice({
    title,
    detail,
    options: [
      { id: 'cancel', label: 'Cancel' },
      { id: confirmId, label: confirmLabel, primary: true },
    ],
    cancelId: 'cancel',
  });
  return answer === confirmId;
}

export function PowerIconAtlasProvider({ children }: { children: ReactNode }) {
  const ctx = useAppContext();
  const projectPath = typeof ctx.currentProjectPath === 'string' ? ctx.currentProjectPath : null;
  const [map, setMap] = useState<StudioIconMap>(parseStudioIconMap(null));
  const [iconSize, setIconSize] = useState(32);
  const [warning, setWarning] = useState<string | null>(null);
  const [workflow, setWorkflow] = useState<IconWorkflow>('author');
  const [requiredModProvidesIcons, setRequiredModProvidesIcons] = useState(false);
  const [projectHasAtlas, setProjectHasAtlas] = useState(false);
  const [sourcePreviews, setSourcePreviews] = useState<Record<string, string>>({});
  const [atlases, setAtlases] = useState<AtlasImage[]>([]);
  const [diskMap, setDiskMap] = useState<StudioIconMap>(parseStudioIconMap(null));
  const mapRef = useRef(map);
  const workflowRef = useRef<IconWorkflow>('author');
  const requiredModRef = useRef(false);
  const hasAtlasRef = useRef(false);
  const iconSizeRef = useRef(iconSize);
  const atlasesRef = useRef(atlases);
  const diskMapRef = useRef(diskMap);
  mapRef.current = map;
  workflowRef.current = workflow;
  requiredModRef.current = requiredModProvidesIcons;
  hasAtlasRef.current = projectHasAtlas;
  iconSizeRef.current = iconSize;
  atlasesRef.current = atlases;
  diskMapRef.current = diskMap;

  const skip = shouldSkipProjectAtlasBuild({
    workflow,
    projectHasAtlas,
    importedSourceCount: ownerSourceCount(map),
    requiredModProvidesIcons,
    overrideConfirmed: map.modOverrideConfirmed,
  });
  const dirty = !mapsEqual(map, diskMap)
    || (map.pending.length > 0 && (!skip.skip || librarySourceCount(map) > 0));

  const persistMap = useCallback(async (next: StudioIconMap) => {
    if (!projectPath) return false;
    const ok = await api()?.writeFile?.(joinPath(projectPath, STUDIO_ICON_MAP_PATH), serializeStudioIconMap(next));
    if (ok) setDiskMap(next);
    return !!ok;
  }, [projectPath]);

  const refresh = useCallback(async () => {
    if (!projectPath || !api()?.readFile) {
      setMap(parseStudioIconMap(null));
      setDiskMap(parseStudioIconMap(null));
      setWarning(null);
      setWorkflow('author');
      setRequiredModProvidesIcons(false);
      setProjectHasAtlas(false);
      setSourcePreviews({});
      setAtlases([]);
      return;
    }
    const electron = api()!;
    const flarePath = getStoredFlarePath();
    const fs = { readFile: electron.readFile!, fileExists: electron.fileExists! };
    // Ask main for the project + required-mod roots. Besides giving the canonical
    // read order, this grants read access to required-mod atlases before we load them.
    const listRoots = (electron as {
      listProjectAssetRoots?: (projectPath: string, flarePath?: string | null) => Promise<string[]>;
    }).listProjectAssetRoots?.bind(electron);
    const assetRoots = listRoots
      ? await listRoots(projectPath, flarePath).catch(() => [projectPath])
      : [];
    const resolveAsset = async (relative: string) => {
      const cleaned = relative.replace(/\\/g, '/').replace(/^\/+/, '');
      if (!cleaned) return null;
      if (assetRoots.length) {
        for (const root of assetRoots) {
          const candidate = joinPath(root, cleaned);
          if (await fs.fileExists(candidate)) return candidate;
        }
        return null;
      }
      return resolveExistingPath({
        projectPath,
        relative: cleaned,
        flarePath,
        fileExists: fs.fileExists,
        readFile: fs.readFile,
      });
    };
    const [mapText, resolutions, projectIconsTxt, projectJson] = await Promise.all([
      electron.readFile(joinPath(projectPath, STUDIO_ICON_MAP_PATH)),
      loadEngineFileWithFallback({ projectPath, relative: RESOLUTIONS_PATH, flarePath, fs }),
      electron.readFile(joinPath(projectPath, 'engine/icons.txt')),
      electron.readFile(joinPath(projectPath, 'project.json')),
    ]);
    const nextMap = parseStudioIconMap(mapText);
    const size = parseIconSize(resolutions.text);
    const packTarget = await detectProjectAtlas(projectPath, projectIconsTxt);

    const displayRel = packTarget.exists ? packTarget.rel : ICONS_PNG;
    const resolvedIcons = await loadEngineFileWithFallback({
      projectPath,
      relative: 'engine/icons.txt',
      flarePath,
      fs,
    });
    const listed = parseIconsFile(resolvedIcons.text).sets.find((set) => set.file.replace(/\\/g, '/') === displayRel);
    const firstId = packTarget.exists
      ? packTarget.firstId
      : (Number.isInteger(Number(listed?.firstId)) && Number(listed?.firstId) >= 0 ? Number(listed?.firstId) : 0);
    const abs = packTarget.exists ? joinPath(projectPath, packTarget.rel) : await resolveAsset(displayRel);
    const targetFirstId = packTarget.exists ? packTarget.firstId : firstId;
    const iconSetEntries = parseIconsFile(resolvedIcons.text).sets
      .map((set) => ({
        rel: set.file.replace(/\\/g, '/').replace(/^\/+/, ''),
        firstId: Number(set.firstId),
      }))
      .filter((set) => set.rel && Number.isInteger(set.firstId) && set.firstId >= 0);
    if (packTarget.exists && !iconSetEntries.some((set) => set.rel === displayRel && set.firstId === targetFirstId)) {
      iconSetEntries.push({ rel: displayRel, firstId: targetFirstId });
    }
    const effectiveSets = iconSetEntries.length
      ? iconSetEntries
      : [{ rel: displayRel, firstId: targetFirstId }];
    const decodedFiles = new Map<string, { dataUrl: string; width: number; height: number; pixels: Uint8ClampedArray } | null>();
    const nextAtlases: AtlasImage[] = [];
    for (const set of effectiveSets) {
      const setAbs = await resolveAsset(set.rel);
      if (!setAbs) continue;
      if (!decodedFiles.has(setAbs)) {
        const dataUrl = electron.readFileAsDataURL ? await electron.readFileAsDataURL(setAbs) : null;
        const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
        decodedFiles.set(setAbs, dataUrl && decoded ? { dataUrl, ...decoded } : null);
      }
      const loaded = decodedFiles.get(setAbs);
      if (!loaded) continue;
      nextAtlases.push({
        rel: set.rel,
        firstId: set.firstId,
        dataUrl: loaded.dataUrl,
        width: loaded.width,
        height: loaded.height,
        pixels: loaded.pixels,
      });
    }

    const previews: Record<string, string> = {};
    for (const rel of [...new Set(Object.values(nextMap.sources))]) {
      const dataUrl = electron.readFileAsDataURL ? await electron.readFileAsDataURL(joinPath(projectPath, rel)) : null;
      const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
      if (!decoded) continue;
      const normalized = normalizeIconCell(decoded.pixels, decoded.width, decoded.height, size);
      previews[rel] = dataURLFromPixels(size, size, normalized);
    }

    const requiredMod = !packTarget.exists && !!abs;
    const studioStart = parseStudioStart(projectJson) ?? projectStartFor(projectPath);
    const resolved = resolveIconWorkflow({
      studioStart,
      projectHasAtlas: packTarget.exists,
      requiredModProvidesIcons: requiredMod,
    });
    setMap(nextMap);
    setDiskMap(nextMap);
    setIconSize(size);
    setWorkflow(resolved.workflow);
    setRequiredModProvidesIcons(requiredMod);
    setProjectHasAtlas(packTarget.exists);
    setWarning(overrideWarning({
      workflow: resolved.workflow,
      projectHasAtlas: packTarget.exists,
      map: nextMap,
      requiredModProvidesIcons: requiredMod,
    }));
    setSourcePreviews(previews);
    setAtlases(nextAtlases);
  }, [projectPath]);

  useEffect(() => { void refresh(); }, [refresh]);

  const previewCacheRef = useRef<{ atlases: AtlasImage[]; size: number; values: Map<number, string | null> }>({
    atlases: [],
    size: 0,
    values: new Map(),
  });
  const previewIndex = useCallback((index: number | null) => {
    if (index == null) return null;
    const currentAtlases = atlasesRef.current;
    const size = iconSizeRef.current;
    if (previewCacheRef.current.atlases !== currentAtlases || previewCacheRef.current.size !== size) {
      previewCacheRef.current = { atlases: currentAtlases, size, values: new Map() };
    }
    const cache = previewCacheRef.current.values;
    if (cache.has(index)) return cache.get(index) ?? null;
    let result: string | null = null;
    for (let i = currentAtlases.length - 1; i >= 0; i -= 1) {
      const currentAtlas = currentAtlases[i];
      const cropped = cropIconCell(currentAtlas.pixels, currentAtlas.width, currentAtlas.height, size, index, currentAtlas.firstId);
      if (cropped) {
        result = dataURLFromPixels(size, size, cropped);
        break;
      }
    }
    cache.set(index, result);
    return result;
  }, []);

  const previewFor = useCallback((kind: PowerIconKind, id: string, iconValue?: string | null) => {
    const key = ownerKey(kind, id);
    const current = mapRef.current;
    const source = current.sources[key];
    if (source && sourcePreviews[source]) return sourcePreviews[source];
    const index = current.indexes[key] ?? iconNumber(iconValue);
    return previewIndex(index);
  }, [sourcePreviews, previewIndex]);

  const previewIcon = useCallback((iconValue?: string | number | null) => {
    const index = iconNumber(iconValue);
    if (index == null) return null;
    const current = mapRef.current;
    for (const [key, assigned] of Object.entries(current.indexes)) {
      if (assigned !== index) continue;
      const source = current.sources[key];
      if (source && sourcePreviews[source]) return sourcePreviews[source];
    }
    return previewIndex(index);
  }, [previewIndex, sourcePreviews]);

  const importFor = useCallback(async (kind: PowerIconKind, id: string, currentIcon?: string | null) => {
    if (!projectPath) {
      toast({ title: 'No project', description: 'Open a project before importing icons.', variant: 'destructive' });
      return;
    }
    if (workflowRef.current === 'inherit') {
      await confirmChoice(
        "Can't replace a mod icon",
        "This project uses icons from a required mod. Creating a project icons.png would replace that atlas and change those icons everywhere they are used. Import is available in Start from scratch projects.",
        'ok',
        'OK',
      );
      return;
    }
    const key = ownerKey(kind, id);
    const current = mapRef.current;
    const existingIndex = current.indexes[key] ?? (currentIcon != null && currentIcon !== '' && Number.isInteger(Number(currentIcon)) ? Number(currentIcon) : null);
    if (current.sources[key] || existingIndex != null) {
      const ok = await confirmChoice(
        'Replace this icon?',
        existingIndex != null
          ? `This already uses icon ${existingIndex}. Replacing it changes that icon everywhere it is used.`
          : 'This already has an icon. Replacing it changes that icon everywhere it is used.',
        'replace',
        'Replace',
      );
      if (!ok) return;
    }
    if (!hasAtlasRef.current && requiredModRef.current && !current.modOverrideConfirmed) {
      const ok = await confirmChoice(
        'Create a project icon atlas?',
        "A new images/icons/icons.png will replace the required mod's atlas in the game. Existing mod icons will not be copied.",
        'create',
        'Create',
      );
      if (!ok) return;
      current.modOverrideConfirmed = true;
    }
    const electron = api();
    if (!electron?.importIconFiles) {
      toast({ title: 'Restart required', description: 'Icon import needs a full Electron restart (npm run electron-dev).', variant: 'destructive' });
      return;
    }
    const result = await electron.importIconFiles({
      projectPath,
      destDir: STUDIO_ICONS_DIR,
      title: 'Import power icon',
    });
    if (!result.success) {
      if (result.cancelled) return;
      toast({ title: 'Import failed', description: result.error || 'Could not import the icon.', variant: 'destructive' });
      return;
    }
    const files = result.files || [];
    const first = files[0];
    if (!first) return;
    const next = markPending(mapRef.current, key, first.rel);
    setMap(next);
    const dataUrl = electron.readFileAsDataURL ? await electron.readFileAsDataURL(joinPath(projectPath, first.rel)) : null;
    const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
    if (decoded) {
      const size = iconSizeRef.current;
      const normalized = normalizeIconCell(decoded.pixels, decoded.width, decoded.height, size);
      setSourcePreviews((prev) => ({ ...prev, [first.rel]: dataURLFromPixels(size, size, normalized) }));
    }
    await persistMap(next);
    const message = overrideWarning({
      workflow: workflowRef.current,
      projectHasAtlas: hasAtlasRef.current,
      map: next,
      requiredModProvidesIcons: requiredModRef.current,
    });
    setWarning(message);
    const extras = files.slice(1);
    toast({
      title: 'Icon imported',
      description: extras.length
        ? `${first.name} attached. ${extras.length} more file(s) were copied to ${STUDIO_ICONS_DIR}/. Import from another power to attach them.`
        : `${first.name} will be packed into the icon atlas on save.`,
    });
    if (message) toast({ title: 'Atlas not built', description: message, variant: 'destructive' });
  }, [persistMap, projectPath]);

  const libraryEntries = useMemo<IconLibraryEntry[]>(() => {
    const entries = new Map<number, IconLibraryEntry>();
    const libraryKeys = new Map<number, string>();
    for (const [key, index] of Object.entries(map.indexes)) {
      if (isLibraryOwnerKey(key)) libraryKeys.set(index, key);
    }
    for (const atlas of atlases) {
      const metrics = atlasMetrics(atlas.width, atlas.height, iconSize);
      const fileName = atlas.rel.split('/').pop() || atlas.rel;
      for (let rel = 0; rel < metrics.cellCount; rel += 1) {
        const index = atlas.firstId + rel;
        if (libraryKeys.has(index)) continue;
        entries.set(index, {
          index,
          name: `${fileName} #${rel}`,
          source: atlas.rel,
          imported: false,
          pending: false,
        });
      }
    }
    for (const [index, key] of libraryKeys) {
      const id = key.slice('library:'.length);
      entries.set(index, {
        index,
        name: id.replace(/_/g, ' '),
        source: map.sources[key] || '',
        imported: true,
        pending: map.pending.includes(key),
      });
    }
    return [...entries.values()].sort((a, b) => a.index - b.index);
  }, [atlases, iconSize, map]);

  const importLibraryIcons = useCallback(async (): Promise<IconLibraryEntry[]> => {
    if (!projectPath) {
      toast({ title: 'No project', description: 'Open a project before importing icons.', variant: 'destructive' });
      return [];
    }
    const electron = api();
    if (!electron?.importIconFiles) {
      toast({ title: 'Restart required', description: 'Icon import needs a full Electron restart (npm run electron-dev).', variant: 'destructive' });
      return [];
    }
    const result = await electron.importIconFiles({
      projectPath,
      destDir: STUDIO_ICONS_DIR,
      title: 'Import library icons',
    });
    if (!result.success) {
      if (!result.cancelled) toast({ title: 'Import failed', description: result.error || 'Could not import the icons.', variant: 'destructive' });
      return [];
    }
    const files = result.files || [];
    if (!files.length) return [];
    const size = iconSizeRef.current;
    const occupied = new Set<number>(Object.values(mapRef.current.indexes));
    for (const atlas of atlasesRef.current) {
      const metrics = atlasMetrics(atlas.width, atlas.height, size);
      for (let rel = 0; rel < metrics.cellCount; rel += 1) occupied.add(atlas.firstId + rel);
    }
    let nextMap = mapRef.current;
    const previews: Record<string, string> = {};
    const added: IconLibraryEntry[] = [];
    for (const file of files) {
      const raw = String(file.name || file.rel || 'icon').replace(/\.png$/i, '');
      const baseId = raw.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^_+|_+$/g, '') || 'icon';
      let id = baseId;
      let suffix = 2;
      while (nextMap.sources[ownerKey('library', id)]) {
        id = `${baseId}_${suffix}`;
        suffix += 1;
      }
      const key = ownerKey('library', id);
      const index = nextLibraryIconIndex(nextMap, occupied);
      occupied.add(index);
      nextMap = {
        ...nextMap,
        sources: { ...nextMap.sources, [key]: file.rel },
        indexes: { ...nextMap.indexes, [key]: index },
        pending: [...new Set([...nextMap.pending, key])],
      };
      const dataUrl = electron.readFileAsDataURL ? await electron.readFileAsDataURL(joinPath(projectPath, file.rel)) : null;
      const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
      if (decoded) {
        const normalized = normalizeIconCell(decoded.pixels, decoded.width, decoded.height, size);
        previews[file.rel] = dataURLFromPixels(size, size, normalized);
      }
      added.push({ index, name: id.replace(/_/g, ' '), source: file.rel, imported: true, pending: true });
    }
    if (!added.length) return [];
    mapRef.current = nextMap;
    setMap(nextMap);
    setSourcePreviews((prev) => ({ ...prev, ...previews }));
    await persistMap(nextMap);
    toast({
      title: added.length === 1 ? 'Icon imported' : 'Icons imported',
      description: `${added.length === 1 ? added[0].name : `${added.length} icons`} added to the project icon library and will be packed into a generated atlas on save.`,
    });
    return added;
  }, [persistMap, projectPath]);

  const save = useCallback(async () => {
    if (!projectPath) return;
    const current = mapRef.current;
    const ownerPendingKeys = current.pending.filter((key) => current.sources[key] && !isLibraryOwnerKey(key));
    const libraryPendingKeys = current.pending.filter((key) => current.sources[key] && isLibraryOwnerKey(key));
    const message = overrideWarning({
      workflow: workflowRef.current,
      projectHasAtlas: hasAtlasRef.current,
      map: current,
      requiredModProvidesIcons: requiredModRef.current,
    });
    if (message && ownerPendingKeys.length > 0) {
      setWarning(message);
      if (!libraryPendingKeys.length) {
        await persistMap(current);
        return;
      }
    } else if (!message) {
      setWarning(null);
    }
    if (current.pending.length === 0) {
      if (!mapsEqual(current, diskMapRef.current)) await persistMap(current);
      return;
    }
    const electron = api();
    if (!electron?.writeFileFromDataURL || !electron.readFileAsDataURL) {
      toast({ title: 'Restart required', description: 'Packing icons needs a full Electron restart (npm run electron-dev).', variant: 'destructive' });
      return;
    }
    let nextMap = current;

    if (ownerPendingKeys.length > 0 && !message) {
      const iconsTxt = await electron.readFile?.(joinPath(projectPath, 'engine/icons.txt'));
      const packTarget = await detectProjectAtlas(projectPath, iconsTxt);
      let existing: { width: number; height: number; pixels: Uint8ClampedArray } | null = null;
      if (packTarget.exists) {
        const dataUrl = await electron.readFileAsDataURL(joinPath(projectPath, packTarget.rel));
        const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
        if (decoded) existing = decoded;
      }
      const size = iconSizeRef.current;
      const cells: Array<{ pixels: Uint8ClampedArray; index?: number }> = [];
      const packedKeys: string[] = [];
      for (const key of ownerPendingKeys) {
        const rel = current.sources[key];
        const dataUrl = await electron.readFileAsDataURL(joinPath(projectPath, rel));
        const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
        if (!decoded) continue;
        packedKeys.push(key);
        cells.push({
          pixels: normalizeIconCell(decoded.pixels, decoded.width, decoded.height, size),
          index: current.indexes[key],
        });
      }
      if (cells.length) {
        const packed = packIconAtlas({
          iconSize: size,
          firstId: packTarget.firstId,
          existing,
          cells,
        });
        const dataUrl = dataURLFromPixels(packed.width, packed.height, packed.pixels);
        const written = await electron.writeFileFromDataURL(joinPath(projectPath, packTarget.rel), dataUrl);
        if (!written) {
          toast({ title: 'Icon atlas failed', description: `Could not write ${packTarget.rel}.`, variant: 'destructive' });
          return;
        }
        const assignments: Record<string, number> = {};
        packedKeys.forEach((key, index) => { assignments[key] = packed.assignments[index]; });
        const files = await loadProjectTextMap(projectPath);
        const nextFiles = applyIconAssignmentsToFiles(files, assignments);
        const changed = Object.entries(nextFiles).filter(([path, content]) => files[path] !== content);
        if (changed.length) {
          await writeProjectFiles(projectPath, changed.map(([path, content]) => ({ path, content })));
          notifyPowerFilePatches(Object.fromEntries(changed));
        }
        nextMap = applyPackedAssignments(nextMap, assignments);
        hasAtlasRef.current = true;
        setProjectHasAtlas(true);
        setRequiredModProvidesIcons(false);
        const packedAtlas: AtlasImage = {
          rel: packTarget.rel,
          firstId: packed.firstId,
          dataUrl,
          width: packed.width,
          height: packed.height,
          pixels: packed.pixels,
        };
        setAtlases((previous) => [
          ...previous.filter((entry) => !(entry.rel === packTarget.rel && entry.firstId === packed.firstId)),
          packedAtlas,
        ]);
      }
    }

    if (libraryPendingKeys.length > 0) {
      const size = iconSizeRef.current;
      const occupied = new Set<number>(Object.values(nextMap.indexes));
      for (const atlas of atlasesRef.current) {
        const metrics = atlasMetrics(atlas.width, atlas.height, size);
        for (let rel = 0; rel < metrics.cellCount; rel += 1) occupied.add(atlas.firstId + rel);
      }
      const pages = new Map<number, { cells: Array<{ cell: number; pixels: Uint8ClampedArray }>; indexes: Record<string, number> }>();
      for (const key of libraryPendingKeys) {
        let index = nextMap.indexes[key];
        if (index == null || !libraryPageForIndex(index)) {
          index = nextLibraryIconIndex(nextMap, occupied);
          occupied.add(index);
          nextMap = { ...nextMap, indexes: { ...nextMap.indexes, [key]: index } };
        }
        const page = libraryPageForIndex(index);
        if (!page) continue;
        const dataUrl = await electron.readFileAsDataURL(joinPath(projectPath, nextMap.sources[key]));
        const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
        if (!decoded) continue;
        const entry = pages.get(page.page) || { cells: [], indexes: {} };
        entry.cells.push({ cell: page.cell, pixels: normalizeIconCell(decoded.pixels, decoded.width, decoded.height, size) });
        entry.indexes[key] = index;
        pages.set(page.page, entry);
      }
      const iconSetEntries: Array<{ firstId: number; rel: string }> = [];
      for (const [pageNumber, entry] of [...pages.entries()].sort((a, b) => a[0] - b[0])) {
        const pageRel = libraryAtlasRel(pageNumber);
        const firstId = libraryAtlasFirstId(pageNumber);
        let existing: { width: number; height: number; pixels: Uint8ClampedArray } | null = null;
        const pageExists = electron.fileExists ? await electron.fileExists(joinPath(projectPath, pageRel)) : false;
        if (pageExists) {
          const dataUrl = await electron.readFileAsDataURL(joinPath(projectPath, pageRel));
          const decoded = dataUrl ? await pixelsFromDataURL(dataUrl) : null;
          if (!decoded) {
            toast({ title: 'Icon atlas failed', description: `Could not read ${pageRel}. The existing page was left untouched.`, variant: 'destructive' });
            return;
          }
          existing = decoded;
        }
        const packedPage = packIconAtlasPage({ iconSize: size, existing, cells: entry.cells });
        const dataUrl = dataURLFromPixels(packedPage.width, packedPage.height, packedPage.pixels);
        const written = await electron.writeFileFromDataURL(joinPath(projectPath, pageRel), dataUrl);
        if (!written) {
          toast({ title: 'Icon atlas failed', description: `Could not write ${pageRel}.`, variant: 'destructive' });
          return;
        }
        setAtlases((previous) => [
          ...previous.filter((atlas) => !(atlas.rel === pageRel && atlas.firstId === firstId)),
          { rel: pageRel, firstId, dataUrl, width: packedPage.width, height: packedPage.height, pixels: packedPage.pixels },
        ]);
        iconSetEntries.push({ firstId, rel: pageRel });
        nextMap = applyPackedAssignments(nextMap, entry.indexes);
      }
      if (iconSetEntries.length) {
        const files = await loadProjectTextMap(projectPath);
        const currentIconsTxt = files['engine/icons.txt'] ?? '';
        const nextIconsTxt = appendIconSetLines(currentIconsTxt, iconSetEntries);
        if (nextIconsTxt !== currentIconsTxt) {
          const saved = await writeProjectFiles(projectPath, [{ path: 'engine/icons.txt', content: nextIconsTxt }]);
          if (!saved) {
            toast({ title: 'Icon atlas failed', description: 'Could not register the generated atlas in engine/icons.txt.', variant: 'destructive' });
            return;
          }
        }
      }
    }

    await persistMap(nextMap);
    setMap(nextMap);
  }, [persistMap, projectPath]);

  const draftFiles = useMemo(
    () => (dirty ? [{ path: STUDIO_ICON_MAP_PATH, content: serializeStudioIconMap(map) }] : []),
    [dirty, map],
  );
  useRegisterDirty('power-icon-atlas', dirty, save, draftFiles, (incoming) => {
    const file = incoming.find((entry) => entry.path === STUDIO_ICON_MAP_PATH) || incoming[0];
    if (!file) return;
    setMap(parseStudioIconMap(file.content));
  });

  const value = useMemo<PowerIconAtlasValue>(() => ({
    iconSize,
    warning,
    workflow,
    canImport: workflow === 'author',
    previewFor,
    previewIcon,
    importFor,
    libraryEntries,
    importLibraryIcons,
  }), [iconSize, warning, workflow, previewFor, previewIcon, importFor, libraryEntries, importLibraryIcons]);

  return <PowerIconAtlasContext.Provider value={value}>{children}</PowerIconAtlasContext.Provider>;
}

export function usePowerIconAtlas(): PowerIconAtlasValue {
  return useContext(PowerIconAtlasContext);
}
