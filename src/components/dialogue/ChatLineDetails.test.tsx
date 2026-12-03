// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import ChatLineDetails from './ChatLineDetails';
import { clearProjectReferenceCache } from '@/editor/projectReferences';

beforeEach(() => {
  clearProjectReferenceCache();
  (window as unknown as { electronAPI: unknown }).electronAPI = {
    readDir: async (dir: string) => dir.endsWith('/soundfx') ? [{ name: 'hello.ogg', isDirectory: false }] : [],
  };
});
afterEach(cleanup);

describe('ChatLineDetails voice picker', () => {
  it('writes the chosen sound to the line', async () => {
    const onPatch = vi.fn();
    render(<ChatLineDetails line={{ id: 'line-1', speaker: 'npc', text: 'Hi' }} npc={false} projectPath="/p" onPatch={onPatch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Voice and portrait' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Choose voice sound' }));
    fireEvent.click(await screen.findByRole('button', { name: /hello/ }));
    expect(onPatch).toHaveBeenCalledWith({ voice: 'soundfx/hello.ogg' });
  });
});
