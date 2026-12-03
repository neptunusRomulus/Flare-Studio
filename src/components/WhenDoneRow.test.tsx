// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import WhenDoneRow from './WhenDoneRow';
import AppContext from '@/context/AppContext';
import { clearProjectReferenceCache } from '@/editor/projectReferences';

beforeEach(() => {
  clearProjectReferenceCache();
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    readDir: async (dir: string) => dir.endsWith('/loot') ? [{ name: 'gold.txt', isDirectory: false }] : [],
  };
});
afterEach(cleanup);

describe('WhenDoneRow project pickers', () => {
  it('picks a loot table for reward_loot', async () => {
    const onRewardsChange = vi.fn();
    render(
      <AppContext.Provider value={{ currentProjectPath: '/p' }}>
        <WhenDoneRow completeStatus="" onCompleteStatusChange={() => {}} rewards={{}} onRewardsChange={onRewardsChange} questId="" />
      </AppContext.Provider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Loot' }));
    const trigger = await screen.findByRole('button', { name: 'Choose loot table' });
    fireEvent.click(trigger);
    const option = await screen.findByRole('button', { name: /gold/ });
    fireEvent.click(option);
    await waitFor(() => expect(onRewardsChange).toHaveBeenCalledWith(expect.objectContaining({ reward_loot: 'loot/gold.txt' })));
  });
});
