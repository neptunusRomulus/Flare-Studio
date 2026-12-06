// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import DirectionPicker from './DirectionPicker';

afterEach(cleanup);

describe('DirectionPicker', () => {
  it('writes Flare direction numbers', () => {
    const onChange = vi.fn();
    render(<DirectionPicker value="" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'N' }));
    expect(onChange).toHaveBeenLastCalledWith('3');

    fireEvent.click(screen.getByRole('button', { name: 'SW' }));
    expect(onChange).toHaveBeenLastCalledWith('0');

    fireEvent.click(screen.getByRole('button', { name: 'SE' }));
    expect(onChange).toHaveBeenLastCalledWith('6');
  });

  it('selects a direction written as a compass name', () => {
    render(<DirectionPicker value="NE" onChange={() => undefined} />);
    expect(screen.getByRole('button', { name: 'NE' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('clears the direction when the selected button is clicked', () => {
    const onChange = vi.fn();
    render(<DirectionPicker value="3" onChange={onChange} />);

    fireEvent.click(screen.getByRole('button', { name: 'N' }));
    expect(onChange).toHaveBeenLastCalledWith(null);
  });
});
