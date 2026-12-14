/**
 * "Make it enemy": promote an NPC fighter to a real Flare enemy and convert
 * every placement of that NPC on every map. Original map files are backed up
 * first (Studio's .flare-studio/backups convention) because this is destructive.
 */
import { fighterEnemyText, type FighterStat } from './fighterPreset';
import { projectRoot, writeProjectFiles } from './projectFiles';

function basename(value: string): string {
  return String(value || '').replace(/\\/g, '/').split('/').pop() || '';
}

export function slugify(value: string): string {
  return String(value || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'fighter';
}

/** Rewrite `npc=<file>,...` placements into `enemy=<enemyFile>,...`. */
export function convertNpcPlacementsInText(text: string, npcFile: string, enemyFile: string): { text: string; converted: number } {
  const wanted = basename(npcFile).toLowerCase().replace(/\.txt$/, '');
  let converted = 0;
  const lines = String(text).split('\n').map((line) => {
    const match = line.match(/^(\s*)npc=([^,]+),(.*)$/);
    if (!match || basename(match[2]).toLowerCase().replace(/\.txt$/, '') !== wanted) return line;
    converted += 1;
    return `${match[1]}enemy=${enemyFile},${match[3]}`;
  });
  return { text: lines.join('\n'), converted };
}

export type MakeEnemyResult = {
  enemyId: string;
  converted: number;
  maps: number;
  skippedJson: number;
};

export async function makeFighterEnemy(input: {
  projectPath: string;
  npcName: string;
  npcFile: string;
  stats: FighterStat[];
  enemyPresetId?: string;
}): Promise<MakeEnemyResult> {
  const api = window.electronAPI;
  if (!api?.listMaps || !api.readMapFile || !api.writeFile) throw new Error('Map access is unavailable');
  const root = projectRoot(input.projectPath);
  const enemyId = input.enemyPresetId || slugify(input.npcName);
  const enemyFile = `enemies/${enemyId}.txt`;
  await writeProjectFiles(input.projectPath, [{ path: enemyFile, content: fighterEnemyText(input.npcName, input.stats) }]);

  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const maps = await api.listMaps(input.projectPath).catch(() => [] as string[]);
  let converted = 0;
  let touched = 0;
  let skippedJson = 0;
  for (const file of maps) {
    if (file.toLowerCase().endsWith('.json')) { skippedJson += 1; continue; }
    const text = await api.readMapFile(input.projectPath, file).catch(() => null);
    if (!text) continue;
    const next = convertNpcPlacementsInText(text, input.npcFile, enemyId);
    if (next.converted === 0) continue;
    const backup = `${root}/.flare-studio/backups/${stamp}/${file}`;
    await api.writeFile(backup, text).catch(() => undefined);
    await api.writeFile(`${root}/${file}`, next.text);
    converted += next.converted;
    touched += 1;
  }
  return { enemyId, converted, maps: touched, skippedJson };
}
