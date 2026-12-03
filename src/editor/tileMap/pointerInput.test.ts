import { describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import { handleEventDrag, type PointerInputHost } from '@/editor/tileMap/pointerInput';

function harness(properties: Record<string, string>) {
  const event = {
    id: 7,
    type: 'event',
    name: 'Chest',
    x: 10,
    y: 20,
    width: 3,
    height: 2,
    properties,
  } as unknown as MapObject;
  const updateMapObject = vi.fn();
  const host = {
    isDraggingEvent: true,
    draggingEventObjectId: 7,
    mapWidth: 100,
    mapHeight: 100,
    objects: [event],
    updateMapObject,
  } as unknown as PointerInputHost;
  return { host, updateMapObject };
}

describe('handleEventDrag', () => {
  it('moves a custom hotspot by the same offset as the event', () => {
    const { host, updateMapObject } = harness({ location: '10,20,3,2', hotspot: '11,21,1,1' });

    handleEventDrag(host, 15, 25);

    expect(updateMapObject).toHaveBeenCalledWith(
      7,
      { x: 15, y: 25, properties: { location: '15,25,3,2', hotspot: '16,26,1,1' } },
      { recordHistory: false },
    );
  });

  it('keeps hotspot=location tied to the moved area', () => {
    const { host, updateMapObject } = harness({ location: '10,20,3,2', hotspot: 'location' });

    handleEventDrag(host, 15, 25);

    expect(updateMapObject).toHaveBeenCalledWith(
      7,
      { x: 15, y: 25, properties: { location: '15,25,3,2', hotspot: 'location' } },
      { recordHistory: false },
    );
  });
});
