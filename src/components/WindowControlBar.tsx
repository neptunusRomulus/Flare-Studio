import React from 'react';
import WindowControls from '@/components/WindowControls';

type Props = {
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
};

/** Height of the top strip (`h-9`). */
export const WINDOW_BAR_HEIGHT_PX = 36;

/**
 * Zen mode window chrome: minimize / maximize / close live in a compact floating pill
 * at the top-left, always visible. Only the pill accepts pointer events (and is a drag
 * handle) so the rest of the top strip never blocks the map tabs, brand mark, Play or
 * zoom controls underneath. The bar overlays the top edge only; it never pushes
 * floating canvas chrome down.
 */
const WindowControlBar: React.FC<Props> = ({ onMinimize, onMaximize, onClose }) => (
  <div className="pointer-events-none fixed inset-x-0 top-0 z-40 h-0">
    <div
      data-testid="window-control-bar"
      data-state="open"
      className="pointer-events-none absolute inset-x-0 top-0 flex h-9 select-none items-center justify-start px-2"
    >
      <div
        data-testid="window-control-pill"
        className="drag-region pointer-events-auto flex items-center rounded-full border border-border bg-white/90 px-1 shadow-lg dark:bg-neutral-900/90"
      >
        <WindowControls onMinimize={onMinimize} onMaximize={onMaximize} onClose={onClose} />
      </div>
    </div>
  </div>
);

export default WindowControlBar;
