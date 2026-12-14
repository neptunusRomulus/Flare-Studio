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

function enemy(properties: Record<string, string>): MapObject {
  return { id: 14, name: 'Goblin', type: 'enemy', x: 2, y: 3, width: 1, height: 1, level: 1, properties };
}

describe('EditEnemyWindow advanced stats', () => {
  it('hydrates the six engine keys, edits them, and writes them to the enemy file', async () => {
    const onSave = vi.fn();
    render(<EditEnemyWindow open inline enemy={enemy({
      levelup_restore_hp: 'false', levelup_restore_mp: 'true',
      stat_points_per_level: '2', power_points_per_level: '3', max_points_per_stat: '5', sfx_step: 'stone',
    })} onSave={onSave} />);

    await waitFor(() => expect(screen.getByLabelText('Stat points per level')).toHaveValue(2));
    expect(screen.getByLabelText('Power points per level')).toHaveValue(3);
    expect(screen.getByLabelText('Max points per stat')).toHaveValue(5);
    expect(screen.getByLabelText('Step sound')).toHaveValue('stone');
    expect(screen.getByRole('checkbox', { name: 'Restore HP on level up' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('checkbox', { name: 'Restore MP on level up' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.change(screen.getByLabelText('Stat points per level'), { target: { value: '4' } });
    fireEvent.change(screen.getByLabelText('Power points per level'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Max points per stat'), { target: { value: '8' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Restore HP on level up' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'Restore MP on level up' }));
    fireEvent.change(screen.getByLabelText('Step sound'), { target: { value: 'sand' } });
    fireEvent.click(screen.getByTitle('Save'));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const saved = onSave.mock.calls[0][0] as MapObject;
    expect(saved.properties).toMatchObject({
      stat_points_per_level: '4', power_points_per_level: '6', max_points_per_stat: '8',
      levelup_restore_hp: 'true', levelup_restore_mp: 'false', sfx_step: 'sand',
    });
    const file = enemyFileTextFromObject(saved).text;
    for (const line of [
      'stat_points_per_level=4', 'power_points_per_level=6', 'max_points_per_stat=8',
      'levelup_restore_hp=true', 'levelup_restore_mp=false', 'sfx_step=sand',
    ]) expect(file).toContain(line);
  });

  it('shows engine defaults for absent booleans and clears keys when their fields are emptied', async () => {
    const onSave = vi.fn();
    render(<EditEnemyWindow open inline enemy={enemy({
      mp: '5', levelup_restore_hp: 'false', max_points_per_stat: '5', stat_points_per_level: '2', sfx_step: 'stone',
    })} onSave={onSave} />);

    await waitFor(() => expect(screen.getByLabelText('Max points per stat')).toHaveValue(5));
    expect(screen.getByRole('checkbox', { name: 'Restore MP on level up' })).toHaveAttribute('aria-checked', 'true');

    fireEvent.change(screen.getByLabelText('Max points per stat'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Stat points per level'), { target: { value: '' } });
    fireEvent.change(screen.getByLabelText('Step sound'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Restore MP on level up' }));
    fireEvent.click(screen.getByTitle('Save'));

    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const saved = onSave.mock.calls[0][0] as MapObject;
    expect(saved.properties).not.toHaveProperty('max_points_per_stat');
    expect(saved.properties).not.toHaveProperty('stat_points_per_level');
    expect(saved.properties).not.toHaveProperty('sfx_step');
    expect(saved.properties.levelup_restore_mp).toBe('false');
    expect(saved.properties.levelup_restore_hp).toBe('false');
  });
});
