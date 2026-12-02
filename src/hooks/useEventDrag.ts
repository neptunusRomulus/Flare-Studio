import { useCallback } from 'react';
import type { Dispatch, SetStateAction } from 'react';
import type { TileMapEditor } from '@/editor/TileMapEditor';

type UseEventDragOptions = {
  editor: TileMapEditor | null;
  setDraggingEventId: Dispatch<SetStateAction<string | null>>;
};

/**
 * Placing a script on the map copies an instance, so both ends of the drag use "copy".
 * Chromium refuses a drop whose dropEffect is not allowed by effectAllowed.
 */
export const EVENT_DRAG_EFFECT = 'copy';

export function beginEventDrag(dataTransfer: DataTransfer, scriptPath: string): void {
  dataTransfer.setData('event-script', scriptPath);
  dataTransfer.effectAllowed = EVENT_DRAG_EFFECT;
}

export function acceptEventDrop(dataTransfer: DataTransfer): void {
  dataTransfer.dropEffect = EVENT_DRAG_EFFECT;
}

export default function useEventDrag({ editor, setDraggingEventId }: UseEventDragOptions) {
  const handleEventDragStart = useCallback((e: React.DragEvent, scriptPath: string) => {
    beginEventDrag(e.dataTransfer, scriptPath);
    setDraggingEventId(scriptPath);
  }, [setDraggingEventId]);

  const handleEventDragEnd = useCallback(() => {
    if (editor) {
      const ed = editor as unknown as { clearEventDragHover?: () => void };
      if (typeof ed.clearEventDragHover === 'function') {
        try { ed.clearEventDragHover(); } catch { /* ignore */ }
      }
    }
    setDraggingEventId(null);
  }, [editor, setDraggingEventId]);

  return { handleEventDragStart, handleEventDragEnd };
}
