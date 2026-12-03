// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import QuestStepCards from './QuestStepCards';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';
import { clearProjectReferenceCache } from '@/editor/projectReferences';
import type { QuestStep } from '@/editor/questSteps';

const step = (): QuestStep => ({
  id: 's1',
  quest_text: 'Find the key.',
  requires_status: 'old_status',
  requires_not_status: '',
  requires_level: '',
  requires_not_level: '',
  requires_currency: '',
  requires_not_currency: '',
  requires_item: '',
  requires_not_item: '',
  requires_class: '',
  requires_not_class: '',
  show_status: '',
});

beforeEach(() => {
  clearProjectReferenceCache();
  document.body.innerHTML = `<datalist id="${STORY_FLAG_LIST_ID}"><option value="quest_started">Started</option></datalist>`;
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    readDir: async () => [],
    readFile: async () => '',
  };
});

afterEach(() => cleanup());

describe('QuestStepCards', () => {
  it('picks a status for a condition chip', async () => {
    const onChange = vi.fn();
    render(<QuestStepCards steps={[step()]} onChange={onChange} ctx={{ questId: 'q1' }} projectPath="/project" />);

    fireEvent.click(await screen.findByText(/old status/i));
    fireEvent.click(await screen.findByLabelText('Choose requires status'));
    fireEvent.click(await screen.findByText('quest_started'));

    expect(onChange.mock.calls[0][0][0].requires_status).toBe('quest_started');
  });
});
