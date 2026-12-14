// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import EditEnemyWindow from './EditEnemyWindow';
import { enemyFileTextFromObject } from '@/utils/enemyFileWrite';

vi.mock('@/context/SaveHealthContext', () => ({ useRegisterDirty: () => {} }));
vi.mock('@/hooks/useProjectReferences', () => ({ useProjectReferences: () => [] }));
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock('@/hooks/useItems', () => ({ default: () => ({ itemsList: [], refreshItemsList: vi.fn() }) }));

afterEach(cleanup);

function placedEnemy(): MapObject {
  return {
    id: 21,
    name: 'Goblin',
    type: 'enemy',
    x: 2,
    y: 3,
    width: 1,
    height: 1,
    level: 7,
    number: 5,
    category: 'goblins',
    properties: { loot: '1,fixed', map_level: '2,3', number: '5', category: 'goblins' },
  };
}

describe('EditEnemyWindow placement fields', () => {
  it('does not show or overwrite placement level and spawn number', async () => {
    const onSave = vi.fn();
    render(<EditEnemyWindow open inline enemy={placedEnemy()} onSave={onSave} />);

    await waitFor(() => expect(screen.getByTitle('Save')).toBeInTheDocument());
    expect(screen.queryByText('Level', { exact: true })).not.toBeInTheDocument();
    expect(screen.queryByText('Spawn number', { exact: true })).not.toBeInTheDocument();

    fireEvent.click(screen.getByTitle('Save'));
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));

    const saved = onSave.mock.calls[0][0] as MapObject;
    expect(saved.level).toBe(7);
    expect(saved.number).toBe(5);
    expect(saved.properties.map_level).toBe('2,3');
    expect(saved.properties.number).toBe('5');

    const file = enemyFileTextFromObject(saved, 'name=Goblin\nlevel=9\nloot=2,50\n').text;
    expect(file).toContain('level=9');
    expect(file).not.toContain('level=7');
    expect(file).not.toContain('map_level=');
    expect(file).not.toContain('number=');
  });
});
