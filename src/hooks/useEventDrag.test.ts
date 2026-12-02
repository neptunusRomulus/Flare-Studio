import { describe, expect, it } from 'vitest';
import { acceptEventDrop, beginEventDrag, EVENT_DRAG_EFFECT } from './useEventDrag';

function fakeTransfer() {
  const data = new Map<string, string>();
  return {
    effectAllowed: 'uninitialized',
    dropEffect: 'none',
    setData(type: string, value: string) {
      data.set(type, value);
    },
    getData(type: string) {
      return data.get(type) ?? '';
    },
  };
}

describe('event drag and drop', () => {
  it('lets the map accept the drop with the effect the Events rail allows', () => {
    const transfer = fakeTransfer();
    beginEventDrag(transfer as unknown as DataTransfer, 'scripts/open_gate.txt');

    expect(transfer.getData('event-script')).toBe('scripts/open_gate.txt');
    expect(transfer.effectAllowed).toBe(EVENT_DRAG_EFFECT);

    acceptEventDrop(transfer as unknown as DataTransfer);

    // Chromium refuses a drop whose dropEffect is not allowed by effectAllowed,
    // so the canvas must not ask for "move" while the rail allows only "copy".
    expect(transfer.dropEffect).toBe(EVENT_DRAG_EFFECT);
    expect(transfer.dropEffect).toBe(transfer.effectAllowed);
  });
});
