// @vitest-environment jsdom
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import MapInstanceContextMenu from './MapInstanceContextMenu';

const npc = { id: 7, name: 'Guard', type: 'npc' as const, x: 2, y: 3, width: 1, height: 1, properties: {} };

function setup(overrides: Partial<React.ComponentProps<typeof MapInstanceContextMenu>> = {}) {
  const props = {
    open: true,
    x: 100,
    y: 100,
    object: npc,
    maps: ['Cave.json', 'Forest.txt'],
    currentMapName: 'Cave',
    onClose: vi.fn(),
    onEdit: vi.fn(),
    onCloneHere: vi.fn(),
    onCloneToMap: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  };
  render(<MapInstanceContextMenu {...props} />);
  return props;
}

describe('MapInstanceContextMenu', () => {
  it('edits and clones on the current map', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('menuitem', { name: /edit instance/i }));
    expect(props.onEdit).toHaveBeenCalledWith(7);
    expect(props.onClose).toHaveBeenCalled();

    fireEvent.mouseEnter(screen.getByRole('menuitem', { name: /clone to/i }));
    fireEvent.click(screen.getByRole('menuitem', { name: /^forest$/i }));
    expect(props.onCloneToMap).toHaveBeenCalledWith(7, 'Forest.txt');
  });

  it('offers clone-on-map and remove placement', () => {
    const props = setup();
    fireEvent.click(screen.getByRole('menuitem', { name: /clone on this map/i }));
    expect(props.onCloneHere).toHaveBeenCalledWith(7);
    fireEvent.click(screen.getByRole('menuitem', { name: /remove placement/i }));
    expect(props.onDelete).toHaveBeenCalledWith(7);
  });
});
