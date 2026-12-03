// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import VendorDialogs from './VendorDialogs';
import AppContext from '@/context/AppContext';
import { clearProjectReferenceCache } from '@/editor/projectReferences';
import { STORY_FLAG_LIST_ID } from '@/editor/powers/storyFlags';

beforeEach(() => {
  clearProjectReferenceCache();
  document.body.innerHTML = `<datalist id="${STORY_FLAG_LIST_ID}"><option value="trader_unlocked">Unlocked</option></datalist>`;
});
afterEach(cleanup);

describe('VendorDialogs status picker', () => {
  it('writes a chosen unlock requirement', async () => {
    const update = vi.fn();
    render(
      <AppContext.Provider value={{ currentProjectPath: '/p' }}>
        <VendorDialogs
          showVendorUnlockDialog
          setShowVendorUnlockDialog={() => {}}
          vendorUnlockEntries={[{ id: 'e1', requirement: '', items: {} }]}
          handleUpdateVendorUnlockRequirement={update}
          handleRemoveVendorUnlockRequirement={() => {}}
          handleToggleVendorUnlockItem={() => {}}
          handleVendorUnlockQtyChange={() => {}}
          handleAddVendorUnlockRequirement={() => {}}
          handleSaveVendorUnlock={() => {}}
        />
      </AppContext.Provider>,
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Choose requirement status' }));
    fireEvent.click(await screen.findByRole('button', { name: /trader_unlocked/ }));
    expect(update).toHaveBeenCalledWith('e1', 'trader_unlocked');
  });
});
