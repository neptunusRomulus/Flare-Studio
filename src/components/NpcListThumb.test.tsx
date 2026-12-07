// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';
import type { MapObject } from '@/types';
import { NpcListThumb } from './SidebarActorEntries';

function actor(overrides: Partial<MapObject> = {}): MapObject {
  return {
    id: 1,
    type: 'npc',
    name: 'Guard',
    x: 0,
    y: 0,
    properties: {},
    ...overrides,
  } as MapObject;
}

afterEach(cleanup);

describe('NpcListThumb', () => {
  it('shows the portrait when one is set', async () => {
    const { container, findByRole } = render(
      <NpcListThumb actor={actor({ properties: { portraitPath: 'data:image/png;base64,abc' } })} />,
    );
    const img = await findByRole('img');
    expect(img.getAttribute('src')).toBe('data:image/png;base64,abc');
    expect(container.querySelector('svg.lucide-user')).toBeNull();
  });

  it('shows a general NPC icon when there is no portrait', async () => {
    const { container } = render(
      <NpcListThumb actor={actor({ properties: { tilesetPath: 'animations/npcs/guard.txt' } })} />,
    );
    await waitFor(() => expect(container.querySelector('svg.lucide-user')).not.toBeNull());
    expect(container.querySelector('img')).toBeNull();
  });

  it('uses the skull icon for enemies without a portrait', async () => {
    const { container } = render(<NpcListThumb actor={actor({ type: 'enemy' })} />);
    await waitFor(() => expect(container.querySelector('svg.lucide-skull')).not.toBeNull());
  });
});
