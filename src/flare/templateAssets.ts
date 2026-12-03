/**
 * Copy the starter art a template project needs beyond tilesets: NPC and enemy
 * animation definitions with their sheets, portraits, and a few sounds.
 *
 * Everything is copied into the project so the project stays self-contained
 * (the pawn sprites prefer project files and fall back to the install).
 */

/** Enemy looks worth the project size; fantasycore's enemy sheets run to 168 MB. */
export const TEMPLATE_ENEMY_LOOKS = ['goblin', 'skeleton'] as const;

/** A small sound kit: level up, door, loot, and two hits. */
export const TEMPLATE_SOUNDS = [
  'soundfx/level_up.ogg',
  'soundfx/door_open.ogg',
  'soundfx/flying_loot.ogg',
  'soundfx/male_hit.ogg',
  'soundfx/female_hit.ogg',
] as const;

type Look = { key: string; animation: string; image: string };

export type TemplateActorListing = {
  ok?: boolean;
  modDir?: string;
  npcLooks?: Look[];
  enemyLooks?: Look[];
  portraits?: Array<{ key: string; path: string }>;
};

/** The slice of the preload API this module needs. */
export type TemplateActorApi = {
  listTemplateActors: (flarePath: string) => Promise<TemplateActorListing>;
  readFile: (path: string) => Promise<string | null>;
  readFileAsDataURL: (path: string) => Promise<string | null>;
  fileExists: (path: string) => Promise<boolean>;
  writeFile: (path: string, content: string) => Promise<boolean>;
  writeFileFromDataURL: (path: string, dataUrl: string) => Promise<boolean>;
};

export type TemplateActorResult = {
  characters: number;
  portraits: number;
  sounds: number;
  failed: number;
  skipped: number;
};

function join(root: string, relative: string): string {
  return `${root.replace(/\\/g, '/').replace(/\/+$/, '')}/${relative.replace(/^\.?\//, '')}`;
}

/** Copy one source file into the project unless the project already has it. */
async function copyFile(
  api: TemplateActorApi,
  source: string,
  target: string,
  kind: 'text' | 'image',
): Promise<'copied' | 'skipped' | 'failed'> {
  try {
    if (await api.fileExists(target)) return 'skipped';
    const payload = kind === 'text' ? await api.readFile(source) : await api.readFileAsDataURL(source);
    if (!payload) return 'failed';
    const written = kind === 'text'
      ? await api.writeFile(target, payload)
      : await api.writeFileFromDataURL(target, payload);
    return written ? 'copied' : 'failed';
  } catch (err) {
    console.warn('[Template] Could not copy', source, err);
    return 'failed';
  }
}

export async function importTemplateActorArt(
  api: TemplateActorApi,
  flarePath: string,
  projectPath: string,
): Promise<TemplateActorResult> {
  const result: TemplateActorResult = { characters: 0, portraits: 0, sounds: 0, failed: 0, skipped: 0 };
  if (!projectPath) return result;

  let listing: TemplateActorListing;
  try {
    listing = await api.listTemplateActors(flarePath);
  } catch (err) {
    console.warn('[Template] Actor listing failed', err);
    return result;
  }
  if (!listing?.ok || !listing.modDir) return result;
  const modDir = listing.modDir;

  const looks: Look[] = [
    ...(listing.npcLooks ?? []),
    ...(listing.enemyLooks ?? []).filter((look) => (TEMPLATE_ENEMY_LOOKS as readonly string[]).includes(look.key)),
  ];
  for (const look of looks) {
    const text = await copyFile(api, join(modDir, look.animation), join(projectPath, look.animation), 'text');
    const image = await copyFile(api, join(modDir, look.image), join(projectPath, look.image), 'image');
    if (image === 'failed' || text === 'failed') result.failed++;
    else if (image === 'copied') result.characters++;
    else result.skipped++;
  }

  for (const portrait of listing.portraits ?? []) {
    const outcome = await copyFile(api, join(modDir, portrait.path), join(projectPath, portrait.path), 'image');
    if (outcome === 'failed') result.failed++;
    else if (outcome === 'copied') result.portraits++;
    else result.skipped++;
  }

  for (const sound of TEMPLATE_SOUNDS) {
    const source = join(modDir, sound);
    let exists = false;
    try { exists = await api.fileExists(source); } catch { /* unreadable install */ }
    if (!exists) { result.skipped++; continue; }
    const outcome = await copyFile(api, source, join(projectPath, sound), 'image');
    if (outcome === 'failed') result.failed++;
    else if (outcome === 'copied') result.sounds++;
    else result.skipped++;
  }

  return result;
}
