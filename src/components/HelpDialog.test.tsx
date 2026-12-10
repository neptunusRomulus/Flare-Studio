// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import HelpDialog from './HelpDialog';

describe('HelpDialog sprite sheet article', () => {
  it('opens the article directly from a deep link and goes back', () => {
    render(<HelpDialog open onClose={vi.fn()} topic="spritesheets" />);
    expect(screen.getByText('Rows — 8 directions, fixed order')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Back to Help'));
    expect(screen.getByPlaceholderText('Search help…')).toBeInTheDocument();
    expect(screen.getByText('NPC & enemy sprite sheets')).toBeInTheDocument();
  });

  it('opens the article by clicking its card', () => {
    render(<HelpDialog open onClose={vi.fn()} />);
    fireEvent.click(screen.getByText('NPC & enemy sprite sheets'));
    expect(screen.getByText('Other animations — attack, heal, skills')).toBeInTheDocument();
  });
});
