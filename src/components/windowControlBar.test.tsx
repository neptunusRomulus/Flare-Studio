// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import WindowControlBar from '@/components/WindowControlBar';

const noop = () => {};

function bar() {
  return screen.getByTestId('window-control-bar');
}

describe('zen window control bar', () => {
  afterEach(() => { cleanup(); });

  it('is always visible without hovering or mouse events', () => {
    render(<WindowControlBar onMinimize={noop} onMaximize={noop} onClose={noop} />);
    expect(bar().getAttribute('data-state')).toBe('open');
    expect(bar().hasAttribute('inert')).toBe(false);
    expect(bar().className).not.toContain('-translate-y-full');
    expect(bar().className).not.toContain('opacity-0');
  });

  it('shows a compact top-left pill and lets clicks reach the elements underneath', () => {
    render(<WindowControlBar onMinimize={noop} onMaximize={noop} onClose={noop} />);
    expect(bar().className).toContain('pointer-events-none');
    expect(bar().className).toContain('justify-start');
    // The strip itself has no solid full-width background; only the pill does.
    expect(bar().className).not.toContain('bg-white/90');
    expect(bar().className).not.toContain('border-b');
    const pill = screen.getByTestId('window-control-pill');
    expect(pill.className).toContain('rounded-full');
    expect(pill.className).toContain('pointer-events-auto');
    expect(pill.className).toContain('drag-region');
    expect(pill.className).toContain('bg-white/90');
    expect(pill.querySelector('.no-drag, button')).not.toBeNull();
  });

  it('overlays the top edge without shifting floating chrome down', () => {
    render(<WindowControlBar onMinimize={noop} onMaximize={noop} onClose={noop} />);
    expect(document.documentElement.style.getPropertyValue('--window-controls-offset')).toBe('');
  });

  it('wires the existing minimize / maximize / close IPC handlers', () => {
    const onMinimize = vi.fn();
    const onMaximize = vi.fn();
    const onClose = vi.fn();
    render(<WindowControlBar onMinimize={onMinimize} onMaximize={onMaximize} onClose={onClose} />);

    screen.getByRole('button', { name: 'Minimize' }).click();
    screen.getByRole('button', { name: 'Maximize' }).click();
    screen.getByRole('button', { name: 'Close' }).click();

    expect(onMinimize).toHaveBeenCalledTimes(1);
    expect(onMaximize).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
