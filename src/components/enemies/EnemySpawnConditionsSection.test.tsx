// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import EnemySpawnConditionsSection from './EnemySpawnConditionsSection';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';
import { clearProjectReferenceCache } from '@/editor/projectReferences';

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
});
