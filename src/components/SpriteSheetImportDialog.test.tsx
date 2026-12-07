// @vitest-environment jsdom
import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import SpriteSheetImportDialog, { type SpriteSheetDraft } from './SpriteSheetImportDialog';

const draft: SpriteSheetDraft = {
  kind: 'enemy',
  sourcePath: '/tmp/goblin.png',
  dataUrl: 'data:image/png;base64,AAAA',
  width: 128,
  height: 256,
  fileName: 'goblin.png',
  projectPath: '/proj',
};

describe('SpriteSheetImportDialog', () => {
  it('proposes the grid from the image and confirms it', () => {
    const onConfirm = vi.fn();
    render(<SpriteSheetImportDialog draft={draft} onCancel={vi.fn()} onConfirm={onConfirm} />);
    expect(screen.getByLabelText('Frame W')).toHaveValue(32);
    expect(screen.getByLabelText('Frame H')).toHaveValue(32);
    expect(screen.getByLabelText('Frames')).toHaveValue(4);
    expect(screen.getByLabelText('Rows')).toHaveValue(8);
    fireEvent.click(screen.getByRole('button', { name: /^Import$/i }));
    expect(onConfirm).toHaveBeenCalledWith(expect.objectContaining({
      image: 'images/enemies/goblin.png',
      frameWidth: 32,
      frameHeight: 32,
      columns: 4,
      rows: 8,
    }));
  });

  it('blocks a grid larger than the image', () => {
    const onConfirm = vi.fn();
    render(<SpriteSheetImportDialog draft={draft} onCancel={vi.fn()} onConfirm={onConfirm} />);
    fireEvent.change(screen.getByLabelText('Frame W'), { target: { value: '64' } });
    fireEvent.change(screen.getByLabelText('Frames'), { target: { value: '4' } });
    fireEvent.click(screen.getByRole('button', { name: /^Import$/i }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(screen.getByText(/Grid is 256px wide/)).toBeInTheDocument();
  });

  it('adds the walk section when the user checks it', () => {
    const onConfirm = vi.fn();
    render(<SpriteSheetImportDialog draft={draft} onCancel={vi.fn()} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('checkbox', { name: 'walk' }));
    fireEvent.click(screen.getByRole('button', { name: /^Import$/i }));
    const spec = onConfirm.mock.calls[0][0];
    expect(spec.sections.map((s: { name: string }) => s.name)).toEqual(['stance', 'walk']);
  });
});

describe('SpriteSheetImportDialog playback', () => {
  it('toggles Play and previews the chosen direction row', () => {
    render(<SpriteSheetImportDialog draft={draft} onCancel={vi.fn()} onConfirm={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Play/ }));
    expect(screen.getByRole('button', { name: /Pause/ })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Row'), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: /Pause/ }));
    expect(screen.getByRole('button', { name: /Play/ })).toBeInTheDocument();
  });
});
