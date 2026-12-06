/**
 * Project-wide preset identities. A preset's ID lives in a small Studio-only
 * file so renaming or moving npcs/*.txt / enemies/*.txt keeps the same id.
 */
import { projectRoot, writeProjectFiles } from './projectFiles';
import { newStudioInstanceId } from './studioInstanceIds';
import type { MapObject } from '@/types';

const REGISTRY_PATH = '.flare-studio/presets.json';

type PresetRegistry = {
  version: 1;
  presets: Record<string, string>;
};

const cache = new Map<string, PresetRegistry>();
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
let writeChain: Promise<unknown> = Promise.resolve();

function queued<T>(work: () => Promise<T>): Promise<T> {
  const next = writeChain.then(work, work);
  writeChain = next.catch(() => undefined);
  return next;
}

function rootOf(projectPath: string): string {
  return projectRoot(projectPath).replace(/\\/g, '/');
}

/** Project-relative, forward-slash preset path. */
export function canonicalPresetPath(projectPath: string, raw: string): string {
  let path = String(raw || '').trim().replace(/\\/g, '/');
  const root = rootOf(projectPath);
  if (path.startsWith(`${root}/`)) path = path.slice(root.length + 1);
  path = path.replace(/^\.\//, '').replace(/^\/+/, '');
  return path;
}

function sanitizeRegistry(value: unknown): PresetRegistry | null {
  if (!value || typeof value !== 'object') return null;
  const presets = (value as { presets?: unknown }).presets;
  if (!presets || typeof presets !== 'object' || Array.isArray(presets)) return null;
  const clean: Record<string, string> = {};
  for (const [path, id] of Object.entries(presets as Record<string, unknown>)) {
    if (typeof id === 'string' && UUID.test(id)) clean[path] = id;
  }
  return { version: 1, presets: clean };
}

async function load(projectPath: string, fresh = false): Promise<PresetRegistry> {
  const key = rootOf(projectPath);
  const cached = cache.get(key);
  if (cached && !fresh) return cached;
  let registry: PresetRegistry = { version: 1, presets: {} };
  try {
    const text = await window.electronAPI?.readFile?.(`${key}/${REGISTRY_PATH}`);
    if (text) {
      const parsed = sanitizeRegistry(JSON.parse(text));
      if (parsed) registry = parsed;
      else await window.electronAPI?.writeFile?.(`${key}/${REGISTRY_PATH}.corrupt`, text);
    }
  } catch {
    /* missing/corrupt: start clean, keeping a backup when possible */
  }
  cache.set(key, registry);
  return registry;
}

async function save(projectPath: string, registry: PresetRegistry): Promise<boolean> {
  const key = rootOf(projectPath);
  const ok = await writeProjectFiles(projectPath, [
    { path: REGISTRY_PATH, content: `${JSON.stringify(registry, null, 2)}\n` },
  ]);
  if (ok) cache.set(key, registry);
  else cache.delete(key);
  return ok;
}

/** Look up a preset id, registering `preferredId` or a fresh one when absent. */
export async function ensurePresetId(
  projectPath: string,
  rawPath: string,
  preferredId?: string,
): Promise<string> {
  const path = canonicalPresetPath(projectPath, rawPath);
  if (!path) return preferredId || newStudioInstanceId();
  return queued(async () => {
    const registry = await load(projectPath, true);
    const existing = registry.presets[path];
    if (existing) return existing;
    const id = preferredId && UUID.test(preferredId) ? preferredId : newStudioInstanceId();
    registry.presets[path] = id;
    await save(projectPath, registry);
    return id;
  });
}

/** Preserve the id when a preset file is renamed/moved. No-op when unregistered. */
export async function movePresetId(
  projectPath: string,
  from: string,
  to: string,
): Promise<void> {
  const source = canonicalPresetPath(projectPath, from);
  const target = canonicalPresetPath(projectPath, to);
  if (!source || !target || source === target) return;
  await queued(async () => {
    const registry = await load(projectPath, true);
    const id = registry.presets[source];
    if (!id) return;
    delete registry.presets[source];
    registry.presets[target] = id;
    await save(projectPath, registry);
  });
}

/** Remove a deleted preset; placements must be checked by the caller. */
export async function removePresetId(projectPath: string, rawPath: string): Promise<void> {
  const path = canonicalPresetPath(projectPath, rawPath);
  await queued(async () => {
    const registry = await load(projectPath, true);
    if (!(path in registry.presets)) return;
    delete registry.presets[path];
    await save(projectPath, registry);
  });
}

/** The map key used when a preset is referenced from an NPC/enemy placement. */
export function presetPathForObject(projectPath: string, object: MapObject): string {
  const props = (object.properties || {}) as Record<string, unknown>;
  if (object.type === 'npc') {
    const raw = props.npcFilename || props.filename;
    return canonicalPresetPath(projectPath, typeof raw === 'string' ? raw : `npcs/${object.name || 'npc'}.txt`);
  }
  const raw = props.enemyFilename || props.sourcePath;
  return canonicalPresetPath(projectPath, typeof raw === 'string' ? raw : `enemies/${object.category || object.name || 'enemy'}.txt`);
}

/**
 * Align every NPC/enemy placement on this map with the registry. Existing object
 * ids seed the registry; thereafter the registry wins, so two maps agree.
 */
export async function syncPresetIds(projectPath: string, objects: MapObject[]): Promise<boolean> {
  let changed = false;
  for (const object of objects) {
    if (object.type !== 'npc' && object.type !== 'enemy') continue;
    const path = presetPathForObject(projectPath, object);
    if (!path) continue;
    const id = await ensurePresetId(projectPath, path, object.presetId);
    if (object.presetId !== id) {
      object.presetId = id;
      changed = true;
    }
  }
  return changed;
}
