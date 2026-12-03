// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import EventExtraPropertiesSection from './EventExtraPropertiesSection';
import { clearProjectReferenceCache } from '@/editor/projectReferences';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';
import type { EventExtraRow } from '@/editor/eventExtraProperties';

beforeEach(() => {
  clearProjectReferenceCache();
  document.body.innerHTML = `<datalist id="${STORY_FLAG_LIST_ID}"><option value="quest_started">Started</option></datalist>`;
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    readDir: async () => [],
    readFile: async () => '',
  };
});

afterEach(() => cleanup());

describe('EventExtraPropertiesSection', () => {
  it('appends a picked status to the condition value', async () => {
    const rows: EventExtraRow[] = [{ id: 'extra-1', key: 'requires_not_status', value: 'old_status' }];
    const onRowsChange = vi.fn();
    render(<EventExtraPropertiesSection rows={rows} onRowsChange={onRowsChange} projectPath="/project" />);

    fireEvent.click(await screen.findByLabelText('Choose Only if status is off'));
    fireEvent.click(await screen.findByText('quest_started'));

    const updater = onRowsChange.mock.calls.find((call) => typeof call[0] === 'function')?.[0] as (current: EventExtraRow[]) => EventExtraRow[];
    expect(updater(rows)[0].value).toBe('old_status, quest_started');
  });
});
