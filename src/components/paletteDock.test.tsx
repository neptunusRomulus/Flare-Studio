// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PaletteDock from './PaletteDock';
import type { TileLayer } from '@/types';

const layers = [
  { id: 1, name: 'Ground', type: 'background', visible: true, transparency: 0 },
  { id: 2, name: 'Object', type: 'object', visible: true, transparency: 0 },
  { id: 3, name: 'Collision', type: 'collision', visible: true, transparency: 0 },
  { id: 4, name: 'NPC', type: 'npc', visible: true, transparency: 0 },
  { id: 5, name: 'Enemy', type: 'enemy', visible: true, transparency: 0 },
  { id: 6, name: 'Event', type: 'event', visible: true, transparency: 0 },
] as unknown as TileLayer[];

function renderDock(overrides: Record<string, unknown> = {}) {
  const onSelectLayer = vi.fn();
  const utils = render(
    <PaletteDock
      open
      content={<div>List content</div>}
      footer={<div>Footer content</div>}
      mapLayers={layers}
      activeLayer={layers[0]}
      onSelectLayer={onSelectLayer}
      editor={null}
      tabTick={0}
      setTabTick={() => {}}
      brushTool="none"
      isCollisionLayer={false}
      handleToggleBrushTool={() => {}}
      toast={vi.fn() as never}
      handleOpenActorDialog={() => {}}
      {...overrides}
    >
      {(overlay) => <div data-testid="canvas">{overlay}</div>}
    </PaletteDock>,
  );
  return { ...utils, onSelectLayer };
}

const card = () => screen.getByLabelText('Sidebar list');

describe('hybrid sidebar: rail + floating card', () => {
  afterEach(cleanup);

  it('shows only the rail targets and the floating list card', async () => {
    renderDock();
    expect(screen.getByLabelText('Sidebar')).toBeInTheDocument();
    // Ground, Object and Collision are one merged Map icon; other groups keep leaf targets.
    expect(screen.getByRole('radio', { name: 'Map' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Ground' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Object' })).not.toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Collision' })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Enemy' })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: 'Entities' })).not.toBeInTheDocument();
    const list = await screen.findByLabelText('Sidebar list');
    expect(list).toHaveTextContent('List content');
    expect(list).toHaveTextContent('Footer content');
  });

  it('closes the card when the active rail icon is clicked again, keeping the rail', async () => {
    const user = userEvent.setup();
    const { onSelectLayer } = renderDock();
    await screen.findByLabelText('Sidebar list');

    await user.click(screen.getByRole('radio', { name: 'Map' }));
    expect(onSelectLayer).not.toHaveBeenCalled();
    await waitFor(() => expect(card().getAttribute('aria-hidden')).toBe('true'));
    expect(card().style.pointerEvents).toBe('none');
    // Rail stays: the canvas only loses the list.
    expect(screen.getByLabelText('Sidebar')).toBeInTheDocument();
  });

  it('selects another target and reopens a closed card', async () => {
    const user = userEvent.setup();
    const { onSelectLayer } = renderDock();
    await screen.findByLabelText('Sidebar list');

    await user.click(screen.getByRole('radio', { name: 'Map' }));
    await waitFor(() => expect(card().getAttribute('aria-hidden')).toBe('true'));

    await user.click(screen.getByRole('radio', { name: 'Enemy' }));
    expect(onSelectLayer).toHaveBeenCalledWith(5);
    await waitFor(() => expect(card().getAttribute('aria-hidden')).toBe('false'));
  });

  it('Map opens Ground even when Object was active, and never switches to Object/Collision', async () => {
    const user = userEvent.setup();
    const { onSelectLayer } = renderDock({ activeLayer: layers[1] });
    await screen.findByLabelText('Sidebar list');
    expect(screen.getByRole('radio', { name: 'Map' })).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByRole('radio', { name: 'Map' }));
    expect(onSelectLayer).toHaveBeenCalledWith(1);
    await waitFor(() => expect(card().getAttribute('aria-hidden')).toBe('false'));
  });

  it('Map visibility gestures target the active map layer and fall back to Ground', async () => {
    const onToggleVisibility = vi.fn();
    const onTransparencyChange = vi.fn();
    const visibility = { onToggleVisibility, onTransparencyChange };
    const { unmount } = renderDock({ activeLayer: layers[1], layerVisibility: visibility });

    const objectMap = screen.getByRole('radio', { name: 'Map' });
    fireEvent.pointerDown(objectMap, { ctrlKey: true });
    fireEvent.wheel(objectMap, { deltaY: 100 });
    expect(onToggleVisibility).toHaveBeenCalledWith(2);
    expect(onTransparencyChange).toHaveBeenCalledWith(2, 0.1);
    unmount();

    onToggleVisibility.mockClear();
    renderDock({ activeLayer: layers[3], layerVisibility: visibility });
    const npcMap = screen.getByRole('radio', { name: 'Map' });
    fireEvent.pointerDown(npcMap, { ctrlKey: true });
    expect(onToggleVisibility).toHaveBeenCalledWith(1);
  });

  it('closes the card on Escape', async () => {
    const user = userEvent.setup();
    renderDock();
    await screen.findByLabelText('Sidebar list');

    await user.keyboard('{Escape}');
    await waitFor(() => expect(card().getAttribute('aria-hidden')).toBe('true'));
  });

  it('hides the whole rail when there is nothing to edit', () => {
    renderDock({ open: false });
    expect(screen.queryByLabelText('Sidebar')).not.toBeInTheDocument();
  });
});
