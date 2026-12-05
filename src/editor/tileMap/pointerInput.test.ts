import { describe, expect, it, vi } from 'vitest';
import type { MapObject } from '@/types';
import { handleEventDrag, handleMouseDown, handleMouseUp, type PointerInputHost } from '@/editor/tileMap/pointerInput';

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

describe('right-click mouseup', () => {
  it('does not run the left-click edit callback after opening a menu', () => {
    const npc = { id: 1, type: 'npc', name: 'Guard', x: 2, y: 2, width: 1, height: 1, properties: {} } as unknown as MapObject;
    const objectRightClickCallback = vi.fn();
    const objectEditCallback = vi.fn();
    const host = {
      isSaveLocked: false,
      clickStartX: 0,
      clickStartY: 0,
      hasMovedSinceClick: false,
      suppressClick: false,
      eventToCanvas: () => ({ x: 40, y: 40 }),
      showMinimap: false,
      lastMiniMapBounds: null,
      spacePressed: false,
      screenToTile: () => ({ x: 2, y: 2 }),
      isHeroAtPosition: () => false,
      getDraggableActorAt: () => npc,
      objectRightClickCallback,
      objectEditCallback,
      isMouseDown: false,
      isMiddlePanning: false,
      isPanning: false,
      isResizingMinimap: false,
      isSelecting: false,
      isDrawingShape: false,
      isDraggingHero: false,
      isDraggingActor: false,
      isDraggingEvent: false,
      getActiveLayer: () => ({ type: 'npc' }),
      getObjectsAtPosition: () => [npc],
      hoverX: 2,
      hoverY: 2,
    } as unknown as PointerInputHost;
    const event = { button: 2, clientX: 40, clientY: 40, preventDefault: vi.fn() } as unknown as MouseEvent;

    handleMouseDown(host, event);
    handleMouseUp(host);

    expect(objectRightClickCallback).toHaveBeenCalledWith(1, 40, 40);
    expect(objectEditCallback).not.toHaveBeenCalled();
  });
});
