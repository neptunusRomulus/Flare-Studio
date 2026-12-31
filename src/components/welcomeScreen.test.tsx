// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import WelcomeScreen from '@/components/WelcomeScreen';

function renderWelcome() {
  return render(
    <WelcomeScreen
      onCreateNewMap={vi.fn()}
      onOpenMap={vi.fn()}
      isDarkMode={false}
    />,
  );
}

describe('welcome screen zen mode', () => {
  beforeEach(() => {
    // Node's global localStorage is undefined without --localstorage-file; the screen reads it on mount.
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, String(value)); },
      removeItem: (key: string) => { store.delete(key); },
      clear: () => store.clear(),
    });
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('has no title bar: the content starts at the top and the window controls stay visible', () => {
    renderWelcome();
    const bar = screen.getByTestId('window-control-bar');
    expect(bar.getAttribute('data-state')).toBe('open');
    // Only the compact pill is interactive (and draggable); the strip lets clicks through.
    expect(document.querySelectorAll('.drag-region')).toHaveLength(1);
    expect(bar.classList.contains('pointer-events-none')).toBe(true);
    const pill = screen.getByTestId('window-control-pill');
    expect(pill.classList.contains('drag-region')).toBe(true);
    expect(pill.classList.contains('pointer-events-auto')).toBe(true);
    expect(pill.querySelector('[aria-label="Minimize"]')).not.toBeNull();
    expect(pill.querySelector('[aria-label="Maximize"]')).not.toBeNull();
    expect(pill.querySelector('[aria-label="Close"]')).not.toBeNull();
  });

  it('drops the "Flare Studio" title text but keeps the floating rounded-square mark', () => {
    renderWelcome();
    expect(screen.queryByText('Flare Studio')).toBeNull();
    const mark = document.querySelector('.brand-mark');
    expect(mark).not.toBeNull();
    expect(mark?.classList.contains('h-7')).toBe(true);
    expect(mark?.classList.contains('w-7')).toBe(true);
    expect(mark?.closest('.rounded-full')).toBeNull();
    expect(mark?.getAttribute('class')).toContain('rounded-[18.75%]');
    const wrap = mark?.closest('.floats-below-window-bar');
    expect(wrap?.className).toContain('top-2');
    expect(wrap?.className).toContain('left-2');
  });

  it('shows no app menu button when there is no project open', () => {
    renderWelcome();
    expect(screen.queryByRole('button', { name: 'Menu' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Minimize' })).toBeInTheDocument();
    expect(screen.getByText('Recent Projects')).toBeInTheDocument();
  });

  it('keeps zen mode on the create-project form', async () => {
    const { default: userEvent } = await import('@testing-library/user-event');
    const user = userEvent.setup();
    renderWelcome();

    await user.click(screen.getByRole('button', { name: 'Create New Project' }));

    expect(screen.getByText('Create a New Flare Project')).toBeInTheDocument();
    expect(document.querySelectorAll('.drag-region')).toHaveLength(1);
    expect(screen.getByTestId('window-control-bar')).toBeInTheDocument();
    expect(document.querySelector('.brand-mark')).not.toBeNull();
    expect(screen.queryByText('Flare Studio')).toBeNull();
  });
});
