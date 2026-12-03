// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import NpcPropertyList from './NpcPropertyList';
import type { MapObject } from '@/types';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';

afterEach(() => {
  cleanup();
  delete (window as unknown as { electronAPI?: unknown }).electronAPI;
  document.getElementById(STORY_FLAG_LIST_ID)?.remove();
});

  it('offers the app-wide status list and writes the chosen status', async () => {
    const statuses = document.createElement('datalist');
    statuses.id = STORY_FLAG_LIST_ID;
    const option = document.createElement('option');
    option.value = 'quest_started';
    option.label = 'quest_started: set by event';
    statuses.append(option);
    document.body.append(statuses);
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      listItems: async () => ({ success: true, items: [] }),
      readFile: async () => '',
      readDir: async () => [],
    };
    const applyPatch = vi.fn();
    const get = (key: string, fallback = '') => (key === 'requires_status' ? 'old_status' : fallback);
    render(
      <NpcPropertyList
        editingObject={{ properties: { requires_status: 'old_status' } } as unknown as MapObject}
        get={get}
        setProp={() => {}}
        applyPatch={applyPatch}
        projectPath="/project"
      />,
    );

    fireEvent.click(await screen.findByLabelText('Choose status'));
    fireEvent.click(screen.getByText('quest_started'));
    expect(applyPatch).toHaveBeenCalledWith({ requires_status: 'quest_started' });
  });

describe('NpcPropertyList project pickers', () => {
  it('offers project items without loot groups and writes the chosen id', async () => {
    (window as unknown as { electronAPI?: unknown }).electronAPI = {
      listItems: async () => ({
        success: true,
        items: [
          { id: 42, name: 'Potion', category: 'Consumable' },
          { id: 9, name: 'Drop table', role: 'loot_groups' },
        ],
      }),
      readFile: async () => '',
      readDir: async () => [],
    };
    const applyPatch = vi.fn();
    const get = (key: string, fallback = '') => (key === 'requires_item' ? '1' : fallback);
    render(
      <NpcPropertyList
        editingObject={{ properties: { requires_item: '1' } } as unknown as MapObject}
        get={get}
        setProp={() => {}}
        applyPatch={applyPatch}
        projectPath="/project"
      />,
    );

    fireEvent.click(await screen.findByLabelText('Choose item'));
    expect(screen.queryByText('Drop table')).toBeNull();
    fireEvent.click(screen.getByText('Potion'));
    expect(applyPatch).toHaveBeenCalledWith({ requires_item: '42' });
  });
});
