import { describe, expect, it, vi } from 'vitest';
import useTilesetSidebar from './useTilesetSidebar';

describe('useTilesetSidebar', () => {
  it('forwards map layer handlers from sidebar dependencies to tileset panel props', () => {
    const handleAddLayer = vi.fn(() => true);
    const handleDeleteLayer = vi.fn(() => true);
    const handleRenameLayer = vi.fn(() => true);
    const handleMoveLayer = vi.fn(() => true);

    const { tileset } = useTilesetSidebar({
      handleAddLayer,
      handleDeleteLayer,
      handleRenameLayer,
      handleMoveLayer,
    });

    expect(tileset.onAddLayer).toBe(handleAddLayer);
    expect(tileset.onDeleteLayer).toBe(handleDeleteLayer);
    expect(tileset.onRenameLayer).toBe(handleRenameLayer);
    expect(tileset.onMoveLayer).toBe(handleMoveLayer);
  });
});
