/**
 * Copy the fighter link onto every saved instance of an NPC preset. Instances
 * are identified by the studio-instances meta already stored in each map; maps
 * without that line are left untouched (Studio adds it the next time it saves).
 */
import { projectRoot } from './projectFiles';
import { readStudioInstanceMeta, writeStudioInstanceMeta } from './studioInstanceIds';

function basename(value: string): string {
  return String(value || '').replace(/\\/g, '/').split('/').pop()?.toLowerCase() || '';
}

export type FighterInstancePatch = {
  fighterId: string;
  canJoinParty: boolean;
  enemyPresetId?: string;
};

export async function propagateFighterToInstances(
  projectPath: string,
  npcFile: string,
  patch: FighterInstancePatch,
): Promise<number> {
  const api = window.electronAPI;
  if (!api?.listMaps || !api.readMapFile || !api.writeFile) return 0;
  const root = projectRoot(projectPath);
  const wanted = basename(npcFile);
  const maps = await api.listMaps(projectPath).catch(() => [] as string[]);
  let updated = 0;
  for (const file of maps) {
    if (file.toLowerCase().endsWith('.json')) continue;
    const text = await api.readMapFile(projectPath, file).catch(() => null);
    if (!text) continue;
    const entries = readStudioInstanceMeta(text);
    if (!entries.length) continue;
    let changed = false;
    const next = entries.map((entry) => {
      if (basename(entry.preset) !== wanted) return entry;
      changed = true;
      updated += 1;
      return {
        ...entry,
        fighterId: patch.fighterId,
        canJoinParty: patch.canJoinParty,
        ...(patch.enemyPresetId ? { enemyPresetId: patch.enemyPresetId } : {}),
      };
    });
    if (!changed) continue;
    await api.writeFile(`${root}/${file}`, writeStudioInstanceMeta(text, next));
  }
  return updated;
}
