// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import useVendorDialogs from './useVendorDialogs';
import type { MapObject } from '@/types';

describe('useVendorDialogs', () => {
  it('keeps an explicit empty status stock so clearing it reaches the NPC file', () => {
    const editingObject = {
      properties: {
        vendor: 'true',
        status_stock_entries: JSON.stringify([{ id: 's1', requirement: 'trader_unlocked', items: { 1: 1 } }]),
      },
    } as unknown as MapObject;
    const setShowVendorUnlockDialog = vi.fn();
    let saved: MapObject | null = null;

    const { result } = renderHook(() => useVendorDialogs({
      editingObject,
      setEditingObject: (updater) => {
        const next = typeof updater === 'function' ? updater(editingObject) : updater;
        saved = next;
      },
      vendorStockSelection: {},
      setVendorStockSelection: vi.fn(),
      vendorUnlockEntries: [],
      setVendorUnlockEntries: vi.fn(),
      vendorRandomSelection: {},
      setVendorRandomSelection: vi.fn(),
      vendorRandomCount: { min: 1, max: 1 },
      setVendorRandomCount: vi.fn(),
      setShowVendorStockDialog: vi.fn(),
      setShowVendorUnlockDialog,
      setShowVendorRandomDialog: vi.fn(),
    }));

    act(() => result.current.handleSaveVendorUnlock());

    expect((saved as unknown as { properties: Record<string, string> }).properties.status_stock_entries).toBe('[]');
    expect(setShowVendorUnlockDialog).toHaveBeenCalledWith(false);
  });
});
