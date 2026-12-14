// @vitest-environment jsdom
import React, { useEffect, useState } from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DialogueTree, MapObject } from '@/types';
import NpcFighterSettings from './NpcFighterSettings';
import { npcFileContent, npcFileUpdate } from '@/utils/npcFileUpdate';

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));

afterEach(() => {
  cleanup();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
});

describe('NpcFighterSettings', () => {
  it('edits npc_stats, writes the NPC [stats] section, and keeps the sidecar link-only', async () => {
    const files = new Map<string, string>();
    (window as unknown as { electronAPI: unknown }).electronAPI = {
      readFile: vi.fn(async () => null),
      writeFile: vi.fn(async (path: string, content: string) => { files.set(path, content); return true; }),
      createFolderIfNotExists: vi.fn(async () => true),
    };
    const latest: { current: MapObject } = { current: {
      id: 4, name: 'Guard', type: 'npc', x: 0, y: 0, width: 1, height: 1,
      properties: {
        presetId: 'guard-preset',
        npcFile: 'npcs/guard.txt',
        fighter_enemy_id: 'guard_enemy',
        npc_stats: JSON.stringify([[{ key: 'level', value: '1' }, { key: 'stat', value: 'hp,10' }]]),
      },
    } };
    const trees: DialogueTree[] = [];

    function Harness() {
      const [obj, setObj] = useState(latest.current);
      useEffect(() => { latest.current = obj; }, [obj]);
      const get = (key: string, fallback = '') => {
        const value = obj.properties?.[key];
        return typeof value === 'string' ? value : fallback;
      };
      const update = (key: string, value: string | null) => {
        setObj((prev) => {
          const properties = { ...(prev.properties || {}) };
          if (value === null) delete properties[key];
          else properties[key] = value;
          return { ...prev, properties };
        });
      };
      return (
        <NpcFighterSettings
          editingObject={obj}
          projectPath="/project"
          getEditingObjectProperty={get}
          updateEditingObjectProperty={update}
          dialogueTrees={trees}
          setDialogueTrees={() => {}}
          onEditDialogue={() => {}}
        />
      );
    }

    render(<Harness />);
    fireEvent.change(screen.getByLabelText('Stat value 2'), { target: { value: 'hp,20' } });

    await waitFor(() => expect(files.size).toBe(1));
    const sidecarPath = [...files.keys()][0];
    expect(sidecarPath).toBe('/project/npcs/fighter-presets/fighter-guard-preset.json');
    const sidecar = JSON.parse(files.get(sidecarPath) || '{}') as Record<string, unknown>;
    expect(sidecar).toMatchObject({ id: 'fighter-guard-preset', npcPresetId: 'guard-preset', npcPath: 'npcs/guard.txt', enemyPresetId: 'guard_enemy' });
    expect(sidecar.stats).toBeUndefined();
    expect(sidecar.canJoinParty).toBeUndefined();

    await waitFor(() => {
      expect(JSON.parse(String(latest.current.properties?.npc_stats || '[]'))).toEqual([[{ key: 'level', value: '1' }, { key: 'stat', value: 'hp,20' }]]);
    });
    expect(latest.current.properties?.fighter_preset_id).toBe('fighter-guard-preset');
    expect(latest.current.properties?.fighter_join_party).toBeUndefined();
    const engineNpc = npcFileContent(null, npcFileUpdate('Guard', latest.current.properties || {}, {}));
    expect(engineNpc).toContain('[stats]\nlevel=1\nstat=hp,20\n');
  });
});
