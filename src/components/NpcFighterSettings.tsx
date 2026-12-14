import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare, Plus, Swords, Trash2, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';
import { askConfirm, recentAnchorOrTop } from '@/components/ui/inline-confirm';
import type { DialogueTree, MapObject } from '@/types';
import { projectRoot } from '@/editor/projectFiles';
import {
  defaultFighterStats,
  fighterNpcStatsProp,
  fighterPresetPath,
  fighterWarnings,
  readFighterPreset,
  statsFromNpcSection,
  writeFighterPreset,
  type FighterStat,
} from '@/editor/fighterPreset';
import { makeFighterEnemy, slugify } from '@/editor/fighterEnemy';
import { propagateFighterToInstances } from '@/editor/fighterInstances';
import { ensurePartyTopics, partyTopicsEnabled, removePartyTopics } from '@/editor/partyJoin';

type Props = {
  editingObject: MapObject;
  projectPath: string | null;
  getEditingObjectProperty: (key: string, fallback?: string) => string;
  updateEditingObjectProperty: (key: string, value: string | null) => void;
  dialogueTrees: DialogueTree[];
  setDialogueTrees: (trees: DialogueTree[]) => void;
  onEditDialogue: () => void;
};

/** Fighter settings for one NPC preset: stats, party joining, enemy promotion. */
const NpcFighterSettings = ({
  editingObject,
  projectPath,
  getEditingObjectProperty,
  updateEditingObjectProperty,
  dialogueTrees,
  setDialogueTrees,
  onEditDialogue,
}: Props) => {
  const { toast } = useToast();
  const presetId = String(editingObject.properties?.presetId ?? editingObject.presetId ?? '') || editingObject.name || 'npc';
  const fighterId = useMemo(() => `fighter-${slugify(presetId)}`, [presetId]);
  const npcFile = getEditingObjectProperty('npcFile', '') || `npcs/${slugify(editingObject.name || 'npc')}.txt`;
  const [stats, setStats] = useState<FighterStat[]>(() => statsFromNpcSection(editingObject.properties?.npc_stats));
  const [animationsText, setAnimationsText] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const joined = partyTopicsEnabled(dialogueTrees);
  const [joining, setJoining] = useState(joined);

  useEffect(() => {
    setStats(statsFromNpcSection(editingObject.properties?.npc_stats));
    setJoining(partyTopicsEnabled(dialogueTrees));
  }, [editingObject.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let cancelled = false;
    const path = getEditingObjectProperty('animations', '');
    const api = window.electronAPI;
    if (!projectPath || !path || !api?.readFile) { setAnimationsText(null); return; }
    const full = path.includes('/') ? path : `animations/npcs/${path}`;
    void api.readFile(`${projectRoot(projectPath)}/${full}`).then((text) => {
      if (!cancelled) setAnimationsText(text ?? null);
    }).catch(() => { if (!cancelled) setAnimationsText(null); });
    return () => { cancelled = true; };
  }, [editingObject.id, projectPath, getEditingObjectProperty]);

  const persist = (next: FighterStat[]) => {
    setStats(next);
    updateEditingObjectProperty('npc_stats', fighterNpcStatsProp(next));
    updateEditingObjectProperty('fighter_preset_id', fighterId);
    if (projectPath) void propagateFighterToInstances(projectPath, npcFile, { fighterId, canJoinParty: joining }).catch(() => undefined);
    if (!projectPath) return;
    void readFighterPreset(projectPath, fighterId).then((existing) => {
      void writeFighterPreset(projectPath, {
        version: 1,
        id: fighterId,
        npcPresetId: presetId,
        npcPath: npcFile,
        canJoinParty: joining,
        stats: next,
        enemyPresetId: existing?.enemyPresetId,
        updatedAt: new Date().toISOString(),
      });
    });
  };

  const setStat = (index: number, key: 'key' | 'value', value: string) => {
    persist(stats.map((entry, i) => (i === index ? { ...entry, [key]: value } : entry)));
  };

  const toggleJoin = (next: boolean) => {
    setJoining(next);
    updateEditingObjectProperty('fighter_join_party', next ? 'true' : 'false');
    setDialogueTrees(next
      ? ensurePartyTopics(dialogueTrees, () => `party-${Math.random().toString(36).slice(2, 10)}`)
      : removePartyTopics(dialogueTrees));
    if (projectPath) void propagateFighterToInstances(projectPath, npcFile, { fighterId, canJoinParty: next }).catch(() => undefined);
    if (next && dialogueTrees.length === 0) {
      toast({ title: 'Join My Party topic added', description: 'Edit its line in the Dialogue tab.' });
    }
  };

  const makeEnemy = async () => {
    const ok = await askConfirm(
      'Promote this NPC to an enemy? Every placement on every map becomes an enemy placement. Original maps are backed up, but the NPC behavior on those maps changes.',
      recentAnchorOrTop(),
    );
    if (!ok || !projectPath || busy) return;
    setBusy(true);
    try {
      const result = await makeFighterEnemy({
        projectPath,
        npcName: editingObject.name || 'Fighter',
        npcFile,
        stats,
        enemyPresetId: getEditingObjectProperty('fighter_enemy_id', '') || undefined,
      });
      updateEditingObjectProperty('fighter_enemy_id', result.enemyId);
      if (projectPath) void propagateFighterToInstances(projectPath, npcFile, { fighterId, canJoinParty: joining, enemyPresetId: result.enemyId }).catch(() => undefined);
      toast({
        title: 'NPC is now an enemy',
        description: `${result.converted} placement(s) on ${result.maps} map(s) converted.${result.skippedJson ? ' JSON maps were skipped.' : ''}`,
      });
    } catch (error) {
      toast({ title: 'Could not convert', description: error instanceof Error ? error.message : 'Unknown error', variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  const warnings = fighterWarnings(stats, animationsText);

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-4">
      <div className="flex items-center justify-between gap-3 rounded-md border border-border/70 p-3">
        <div className="flex items-start gap-3">
          <Users className="w-4 h-4 mt-0.5 text-muted-foreground" />
          <div>
            <div className="text-sm font-medium">Can Join Party</div>
            <div className="text-xs text-muted-foreground">Adds a Join My Party topic that makes this NPC a companion.</div>
          </div>
        </div>
        <Switch checked={joining} onCheckedChange={toggleJoin} aria-label="Can Join Party" />
      </div>

      <div className="rounded-md border border-border/70">
        <div className="flex items-center justify-between border-b border-border/70 px-3 py-2">
          <div className="flex items-center gap-2 text-sm font-medium"><Swords className="w-4 h-4" /> Fighter stats</div>
          <Button variant="ghost" size="sm" className="h-7 px-2" onClick={() => persist([...stats, { key: 'stat', value: 'hp,10' }])}>
            <Plus className="w-3.5 h-3.5 mr-1" /> Add
          </Button>
        </div>
        <div className="p-2 space-y-1.5">
          {stats.map((entry, index) => (
            <div key={`${index}-${entry.key}`} className="flex gap-1.5">
              <Input aria-label={`Stat key ${index + 1}`} className="h-8 w-40 font-mono text-xs" value={entry.key}
                onChange={(event) => setStat(index, 'key', event.target.value)} />
              <Input aria-label={`Stat value ${index + 1}`} className="h-8 flex-1 font-mono text-xs" value={entry.value}
                onChange={(event) => setStat(index, 'value', event.target.value)} />
              <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0" aria-label={`Remove stat ${index + 1}`}
                onClick={() => persist(stats.filter((_, i) => i !== index))}>
                <Trash2 className="w-3.5 h-3.5" />
              </Button>
            </div>
          ))}
          {stats.length === 0 && (
            <div className="flex items-center justify-between gap-2 p-2 text-xs text-muted-foreground">
              Nothing yet.
              <Button variant="outline" size="sm" className="h-7" onClick={() => persist(defaultFighterStats())}>Use defaults</Button>
            </div>
          )}
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-700 dark:text-amber-300">
          {warnings.join(' · ')}. Add it in Appearance or Dialogue before using this NPC in a fight.
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" onClick={onEditDialogue}>
          <MessageSquare className="w-3.5 h-3.5 mr-1.5" /> Edit dialogue
        </Button>
        <Button variant="outline" size="sm" onClick={() => void makeEnemy()} disabled={busy}>
          <Swords className="w-3.5 h-3.5 mr-1.5" /> Make it enemy
        </Button>
      </div>

      <p className="text-xs text-muted-foreground">
        Fighter stats are copied into the NPC's stats section on save; appearance and animations stay independent.
      </p>
    </div>
  );
};

export default NpcFighterSettings;
