// @vitest-environment jsdom
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import EnemySpawnConditionsSection from './EnemySpawnConditionsSection';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';
import { clearProjectReferenceCache } from '@/editor/projectReferences';

beforeAll(() => {
  if (!HTMLElement.prototype.hasPointerCapture) HTMLElement.prototype.hasPointerCapture = () => false;
  if (!HTMLElement.prototype.releasePointerCapture) HTMLElement.prototype.releasePointerCapture = () => {};
  if (!HTMLElement.prototype.setPointerCapture) HTMLElement.prototype.setPointerCapture = () => {};
});

beforeEach(() => {
  clearProjectReferenceCache();
  const statuses = document.createElement('datalist');
  statuses.id = STORY_FLAG_LIST_ID;
  const option = document.createElement('option');
  option.value = 'quest_started';
  option.label = 'quest_started: set by event';
  statuses.append(option);
  document.body.append(statuses);
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    readDir: async () => [],
    readFile: async () => '',
    listItems: async () => ({ success: true, items: [] }),
  };
});

afterEach(() => {
  cleanup();
  document.getElementById(STORY_FLAG_LIST_ID)?.remove();
});

describe('EnemySpawnConditionsSection', () => {
  it('shows the common map placement conditions', () => {
    const html = renderToStaticMarkup(<EnemySpawnConditionsSection values={{}} onChange={() => {}} />);
    expect(html).toContain('Spawn conditions');
    expect(html).toContain('Only affects this placement on the map.');
    for (const label of ['Needs status', 'Needs status off', 'Minimum level', 'Maximum level']) {
      expect(html).toContain(`aria-label="${label}"`);
    }
  });

  it('picks a project status for requires_status', async () => {
    const onChange = vi.fn();
    render(
      <EnemySpawnConditionsSection
        values={{ requires_status: 'old_status' }}
        projectPath="/project"
        onChange={onChange}
      />,
    );

    fireEvent.click(await screen.findByLabelText('Choose Needs status'));
    fireEvent.click(await screen.findByText('quest_started'));
    expect(onChange).toHaveBeenCalledWith('requires_status', 'quest_started');
  });

  it('offers every engine spawn-level mode', async () => {
    const onChange = vi.fn();
    render(
      <EnemySpawnConditionsSection values={{}} projectPath="/project" onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const trigger = screen.getByLabelText('Spawn level');
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
    fireEvent.click(trigger);

    for (const label of ["Enemy's level", 'Fixed level', 'Source level ×', 'Source stat ×', 'Hero level ×', 'Hero stat ×']) {
      expect(await screen.findByRole('option', { name: label })).toBeTruthy();
    }
    fireEvent.click(screen.getByRole('option', { name: 'Source stat ×' }));
    expect(onChange).toHaveBeenCalledWith('spawn_level', 'source_stat,1,physical');
  });

  it('clears spawn_level when switching back to the enemy level', async () => {
    const onChange = vi.fn();
    render(
      <EnemySpawnConditionsSection values={{ spawn_level: 'fixed,5' }} projectPath="/project" onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    const trigger = screen.getByLabelText('Spawn level');
    fireEvent.pointerDown(trigger, { button: 0, ctrlKey: false, pointerType: 'mouse' });
    fireEvent.click(trigger);
    fireEvent.click(await screen.findByRole('option', { name: "Enemy's level" }));
    expect(onChange).toHaveBeenLastCalledWith('spawn_level', null);
  });

  it('edits the multiplier and primary stat for stat-scaled spawn levels', () => {
    const onChange = vi.fn();
    render(
      <EnemySpawnConditionsSection
        values={{ spawn_level: 'hero_stat,3,mental' }}
        projectPath="/project"
        onChange={onChange}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));

    expect(screen.getByLabelText('Spawn level amount')).toHaveValue('3');
    expect(screen.getByLabelText('Spawn level stat')).toHaveValue('mental');
    fireEvent.change(screen.getByLabelText('Spawn level amount'), { target: { value: '4' } });
    expect(onChange).toHaveBeenLastCalledWith('spawn_level', 'hero_stat,4,mental');
    fireEvent.change(screen.getByLabelText('Spawn level stat'), { target: { value: 'offense' } });
    expect(onChange).toHaveBeenLastCalledWith('spawn_level', 'hero_stat,3,offense');
  });

  it('offers the project primary stats for stat-scaled spawn levels', async () => {
    (window as unknown as { electronAPI: { readFile: (file: string) => Promise<string | null> } }).electronAPI.readFile = async (file: string) => (
      file.endsWith('/engine/primary_stats.txt') ? '[stat]\nid=spirit\nname=Spirit\n' : ''
    );
    const onChange = vi.fn();
    render(
      <EnemySpawnConditionsSection values={{ spawn_level: 'hero_stat,1,' }} projectPath="/project" onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(await screen.findByLabelText('Choose Spawn level stat'));
    fireEvent.click(await screen.findByText('Spirit'));
    expect(onChange).toHaveBeenLastCalledWith('spawn_level', 'hero_stat,1,spirit');
  });

  it('uses the default primary stats when the project has none', async () => {
    const onChange = vi.fn();
    render(
      <EnemySpawnConditionsSection values={{ spawn_level: 'hero_stat,1,' }} projectPath="/project" onChange={onChange} />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    fireEvent.click(await screen.findByLabelText('Choose Spawn level stat'));
    fireEvent.click(await screen.findByText('Physical'));
    expect(onChange).toHaveBeenLastCalledWith('spawn_level', 'hero_stat,1,physical');
  });
});
