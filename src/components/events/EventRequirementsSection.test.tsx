// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import EventRequirementsSection from './EventRequirementsSection';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';
import { clearProjectReferenceCache } from '@/editor/projectReferences';

const eventData = {
  requirements: {
    status: ['old_status'],
    minLevel: 0,
    itemRequirements: [{ id: 'req-1', type: 'requires_item' as const, itemId: '', itemQuantity: 1 }],
    currency: 0,
  },
} as never;

beforeEach(() => {
  clearProjectReferenceCache();
  document.body.innerHTML = `<datalist id="${STORY_FLAG_LIST_ID}"><option value="quest_started">Started</option></datalist>`;
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    readDir: async () => [],
    readFile: async () => '',
  };
});

afterEach(() => cleanup());

describe('EventRequirementsSection', () => {
  const props = {
    eventData,
    setEventData: vi.fn(),
    expandedSections: { eventInfo: true, positioning: true, requirements: true },
    toggleSection: vi.fn(),
    inventoryItems: [{ id: 7, name: 'Sword' }],
    projectPath: '/project',
    addStatusRequirement: vi.fn(),
    updateStatusRequirement: vi.fn(),
    removeStatusRequirement: vi.fn(),
    addItemRequirement: vi.fn(),
    updateItemRequirement: vi.fn(),
    removeItemRequirement: vi.fn(),
  };

  it('picks a status requirement', async () => {
    render(<EventRequirementsSection {...props} />);
    fireEvent.click(await screen.findByLabelText('Choose status 1'));
    fireEvent.click(await screen.findByText('quest_started'));
    expect(props.updateStatusRequirement).toHaveBeenCalledWith(0, 'quest_started');
  });

  it('picks an item requirement from the project list', async () => {
    render(<EventRequirementsSection {...props} />);
    fireEvent.click(await screen.findByLabelText('Choose item req-1'));
    fireEvent.click(await screen.findByText('7 Sword'));
    expect(props.updateItemRequirement).toHaveBeenCalledWith('req-1', { itemId: '7' });
  });
});
